use serde::Serialize;
use serde_json::Value;
use tauri::async_runtime::Mutex;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::sync::{mpsc, oneshot};
use tokio::time::{timeout, Duration};
use tokio_serial::{available_ports, SerialPortBuilderExt, SerialPortType};

const BAUD_RATE: u32 = 115_200;
const REPLY_TIMEOUT: Duration = Duration::from_secs(5);
const LED_ERROR_WINDOW: Duration = Duration::from_millis(80);

#[derive(Serialize)]
pub struct SerialPortInfo {
    pub path: String,
    pub name: String,
}

pub struct SerialState {
    client: Mutex<Option<mpsc::Sender<Action>>>,
}

impl Default for SerialState {
    fn default() -> Self {
        Self {
            client: Mutex::new(None),
        }
    }
}

enum Action {
    Send {
        payload: Value,
        wait_for_reply: bool,
        reply: oneshot::Sender<Result<Value, String>>,
    },
    Ping {
        reply: oneshot::Sender<bool>,
    },
    Disconnect,
}

fn is_ignored_port(path: &str) -> bool {
    let lower = path.to_lowercase();
    lower.contains("bluetooth") || lower.contains("debug-console")
}

fn expects_reply(payload: &Value) -> bool {
    matches!(
        payload.get("cmd").and_then(Value::as_str),
        Some("saveJS" | "getStripConfig" | "setStripConfig" | "ping" | "getPixelCount" | "getCredentials")
    )
}

pub fn list_ports() -> Result<Vec<SerialPortInfo>, String> {
    let ports = available_ports().map_err(|error| format!("Could not list serial ports: {error}"))?;
    Ok(ports
        .into_iter()
        .filter(|port| !is_ignored_port(&port.port_name))
        .map(|port| SerialPortInfo {
            name: match port.port_type {
                SerialPortType::UsbPort(info) => info
                    .product
                    .filter(|product| !product.is_empty())
                    .unwrap_or_else(|| port.port_name.clone()),
                _ => port.port_name.clone(),
            },
            path: port.port_name,
        })
        .collect())
}

pub async fn connect(path: String, state: tauri::State<'_, SerialState>) -> Result<(), String> {
    disconnect_client(&state).await;

    let mut port = tokio_serial::new(&path, BAUD_RATE)
        .open_native_async()
        .map_err(|error| format!("Could not open {path}: {error}"))?;

    #[cfg(unix)]
    {
        port.set_exclusive(false)
            .map_err(|error| format!("Could not unlock {path}: {error}"))?;
    }

    let (reader, writer) = tokio::io::split(port);
    let (sender, receiver) = mpsc::channel(32);
    tauri::async_runtime::spawn(run_connection(path, reader, writer, receiver));
    *state.client.lock().await = Some(sender);
    Ok(())
}

pub async fn disconnect(state: tauri::State<'_, SerialState>) {
    disconnect_client(&state).await;
}

pub async fn send(payload: Value, state: tauri::State<'_, SerialState>) -> Result<(), String> {
    let wait_for_reply = expects_reply(&payload);
    send_payload(payload, wait_for_reply, &state)
        .await
        .map(|_| ())
}

pub async fn request(payload: Value, state: tauri::State<'_, SerialState>) -> Result<Value, String> {
    send_payload(payload, true, &state).await
}

pub async fn ping(state: tauri::State<'_, SerialState>) -> Result<bool, String> {
    let (reply, receiver) = oneshot::channel();
    let sender = get_sender(&state).await?;
    sender
        .send(Action::Ping { reply })
        .await
        .map_err(|_| "Serial connection is closed".to_string())?;

    match timeout(REPLY_TIMEOUT, receiver).await {
        Ok(Ok(result)) => Ok(result),
        Ok(Err(_)) | Err(_) => Ok(false),
    }
}

async fn send_payload(
    payload: Value,
    wait_for_reply: bool,
    state: &tauri::State<'_, SerialState>,
) -> Result<Value, String> {
    let (reply, receiver) = oneshot::channel();
    let sender = get_sender(state).await?;
    sender
        .send(Action::Send {
            payload,
            wait_for_reply,
            reply,
        })
        .await
        .map_err(|_| "Serial connection is closed".to_string())?;

    match timeout(REPLY_TIMEOUT, receiver).await {
        Ok(Ok(result)) => result,
        Ok(Err(_)) => Err("Serial connection is closed".to_string()),
        Err(_) => Err("Serial command timed out after 5000ms".to_string()),
    }
}

async fn get_sender(
    state: &tauri::State<'_, SerialState>,
) -> Result<mpsc::Sender<Action>, String> {
    state
        .client
        .lock()
        .await
        .as_ref()
        .cloned()
        .ok_or_else(|| "Serial is not connected".to_string())
}

async fn disconnect_client(state: &tauri::State<'_, SerialState>) {
    if let Some(sender) = state.client.lock().await.take() {
        let _ = sender.send(Action::Disconnect).await;
    }
}

async fn run_connection<R, W>(
    path: String,
    reader: R,
    mut writer: W,
    mut receiver: mpsc::Receiver<Action>,
) where
    R: tokio::io::AsyncRead + Unpin,
    W: tokio::io::AsyncWrite + Unpin,
{
    let mut reader = BufReader::new(reader);

    while let Some(action) = receiver.recv().await {
        match action {
            Action::Disconnect => return,
            Action::Ping { reply } => {
                if writer.write_all(b"{\"cmd\":\"ping\"}\n").await.is_err() {
                    let _ = reply.send(false);
                    return;
                }
                let ok = matches!(
                    read_json(&mut reader, REPLY_TIMEOUT).await,
                    Ok(value) if value.get("status").and_then(Value::as_str) == Some("ok")
                );
                let _ = reply.send(ok);
            }
            Action::Send {
                payload,
                wait_for_reply,
                reply,
            } => {
                let message = match serde_json::to_string(&payload) {
                    Ok(message) => message,
                    Err(error) => {
                        let _ = reply.send(Err(format!("Could not serialize serial payload: {error}")));
                        continue;
                    }
                };
                if writer
                    .write_all(format!("{message}\n").as_bytes())
                    .await
                    .is_err()
                    || writer.flush().await.is_err()
                {
                    let _ = reply.send(Err(format!("Could not write to {path}")));
                    return;
                }

                if wait_for_reply {
                    let _ = reply.send(read_json(&mut reader, REPLY_TIMEOUT).await);
                } else {
                    let _ = reply.send(read_optional_error(&mut reader, LED_ERROR_WINDOW).await);
                }
            }
        }
    }
}

async fn read_json<R: tokio::io::AsyncBufRead + Unpin>(
    reader: &mut R,
    limit: Duration,
) -> Result<Value, String> {
    let deadline = tokio::time::Instant::now() + limit;
    loop {
        let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
        if remaining.is_zero() {
            return Err("Timed out waiting for a serial reply".to_string());
        }
        let mut line = String::new();
        timeout(remaining, reader.read_line(&mut line))
            .await
            .map_err(|_| "Timed out waiting for a serial reply".to_string())?
            .map_err(|error| format!("Could not read serial reply: {error}"))?;

        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let Ok(value) = serde_json::from_str::<Value>(trimmed) else {
            continue;
        };
        if value.get("status").and_then(Value::as_str) == Some("error") {
            let error = value
                .get("error")
                .and_then(Value::as_str)
                .unwrap_or("Serial command failed");
            return Err(error.to_string());
        }
        if value.get("status").and_then(Value::as_str) == Some("ok") {
            return Ok(value);
        }
    }
}

async fn read_optional_error<R: tokio::io::AsyncBufRead + Unpin>(
    reader: &mut R,
    limit: Duration,
) -> Result<Value, String> {
    let mut line = String::new();
    match timeout(limit, reader.read_line(&mut line)).await {
        Err(_) => Ok(Value::Null),
        Ok(Err(error)) => Err(format!("Could not read serial reply: {error}")),
        Ok(Ok(_)) => {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                return Ok(Value::Null);
            }
            let Ok(value) = serde_json::from_str::<Value>(trimmed) else {
                return Ok(Value::Null);
            };
            if value.get("status").and_then(Value::as_str) == Some("error") {
                let error = value
                    .get("error")
                    .and_then(Value::as_str)
                    .unwrap_or("Serial command failed");
                return Err(error.to_string());
            }
            Ok(Value::Null)
        }
    }
}
