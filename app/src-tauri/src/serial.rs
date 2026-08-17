use serde::Serialize;
use serde_json::Value;
use serialport::{available_ports, SerialPort, SerialPortType};
use std::io::Read;
use std::time::Duration as StdDuration;
use tauri::async_runtime::Mutex;
use tokio::sync::{mpsc, oneshot};
use tokio::time::{timeout, Duration, Instant};

const BAUD_RATE: u32 = 115_200;
const REPLY_TIMEOUT: Duration = Duration::from_secs(5);
const LED_ERROR_WINDOW: Duration = Duration::from_millis(80);
const PING_ATTEMPT_GAP: Duration = Duration::from_secs(2);
const PING_ATTEMPTS: u32 = 12;
const PING_REPLY_TIMEOUT: Duration = Duration::from_secs(26);
const READ_TIMEOUT: StdDuration = StdDuration::from_millis(100);
const REOPEN_WINDOW: Duration = Duration::from_secs(6);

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
    Disconnect {
        done: oneshot::Sender<()>,
    },
}

fn is_cdc_port(path: &str) -> bool {
    path.to_lowercase().contains("usbmodem")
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
    log::info!("Opening serial port {path} at {BAUD_RATE}");
    let port = open_stable(&path).await?;
    let (writer, line_rx) = start_reader(&path, port)?;
    let (sender, receiver) = mpsc::channel(32);
    tauri::async_runtime::spawn(run_connection(path, writer, line_rx, receiver));
    *state.client.lock().await = Some(sender);
    Ok(())
}

async fn open_stable(path: &str) -> Result<Box<dyn SerialPort>, String> {
    if is_cdc_port(path) {
        log::info!("CDC/usbmodem — prime open so the ESP32 can reset, then reopen");
        match try_open(path) {
            Ok(port) => drop(port),
            Err(error) => log::warn!("prime open of {path} failed: {error}"),
        }
        let deadline = Instant::now() + REOPEN_WINDOW;
        let mut last_error = format!("Could not reopen {path} after USB reset");
        while Instant::now() < deadline {
            tokio::time::sleep(Duration::from_millis(250)).await;
            match try_open(path) {
                Ok(mut port) => {
                    configure_handshake(path, port.as_mut());
                    log::info!("Reopened {path} after USB reset");
                    return Ok(port);
                }
                Err(error) => last_error = error,
            }
        }
        return Err(last_error);
    }

    let mut port = try_open(path)?;
    configure_handshake(path, port.as_mut());
    Ok(port)
}

fn try_open(path: &str) -> Result<Box<dyn SerialPort>, String> {
    let builder = serialport::new(path, BAUD_RATE)
        .timeout(READ_TIMEOUT)
        .flow_control(serialport::FlowControl::None)
        .data_bits(serialport::DataBits::Eight)
        .parity(serialport::Parity::None)
        .stop_bits(serialport::StopBits::One);
    #[cfg(unix)]
    let builder = builder.exclusive(false);
    builder
        .open()
        .map_err(|error| format!("Could not open {path}: {error}"))
}

fn configure_handshake(path: &str, port: &mut dyn SerialPort) {
    if is_cdc_port(path) {
        log::info!("CDC/usbmodem port — asserting DTR so USB CDC can transmit");
        let _ = port.write_data_terminal_ready(true);
        let _ = port.write_request_to_send(false);
    } else {
        log::info!("USB-UART port — releasing DTR/RTS to avoid holding the chip in reset");
        let _ = port.write_data_terminal_ready(false);
        let _ = port.write_request_to_send(false);
    }
}

fn start_reader(
    path: &str,
    port: Box<dyn SerialPort>,
) -> Result<(Box<dyn SerialPort>, mpsc::Receiver<Result<String, String>>), String> {
    let reader = port
        .try_clone()
        .map_err(|error| format!("Could not clone {path}: {error}"))?;
    let (line_tx, line_rx) = mpsc::channel(64);
    spawn_reader(path.to_string(), reader, line_tx);
    Ok((port, line_rx))
}

fn spawn_reader(path: String, mut port: Box<dyn SerialPort>, line_tx: mpsc::Sender<Result<String, String>>) {
    std::thread::spawn(move || {
        let mut leftover = String::new();
        let mut buf = [0u8; 1024];
        log::info!("serial reader started on {path}");
        loop {
            match port.read(&mut buf) {
                Ok(0) => {
                    let _ = line_tx.blocking_send(Err("serial port closed (EOF)".to_string()));
                    break;
                }
                Ok(n) => {
                    let chunk = String::from_utf8_lossy(&buf[..n]);
                    log::info!("serial RX {n} bytes: {chunk:?}");
                    leftover.push_str(&chunk);
                    while let Some(index) = leftover.find('\n') {
                        let line = leftover[..index].to_string();
                        leftover = leftover[index + 1..].to_string();
                        if line_tx.blocking_send(Ok(line)).is_err() {
                            return;
                        }
                    }
                }
                Err(error) if error.kind() == std::io::ErrorKind::TimedOut => {
                    if line_tx.is_closed() {
                        break;
                    }
                }
                Err(error) => {
                    let _ = line_tx.blocking_send(Err(error.to_string()));
                    break;
                }
            }
        }
        log::info!("serial reader stopped on {path}");
    });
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

    match timeout(PING_REPLY_TIMEOUT + Duration::from_millis(250), receiver).await {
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
        let (done, done_rx) = oneshot::channel();
        let _ = sender.send(Action::Disconnect { done }).await;
        let _ = timeout(Duration::from_secs(1), done_rx).await;
    }
}

enum Pending {
    Ping {
        reply: oneshot::Sender<bool>,
        next_send: Instant,
        deadline: Instant,
        attempts_left: u32,
    },
    Request {
        reply: oneshot::Sender<Result<Value, String>>,
        deadline: Instant,
        wait_for_reply: bool,
    },
}

async fn run_connection(
    path: String,
    mut writer: Box<dyn SerialPort>,
    mut line_rx: mpsc::Receiver<Result<String, String>>,
    mut receiver: mpsc::Receiver<Action>,
) {
    let mut pending: Option<Pending> = None;

    loop {
        let pending_timeout = match &pending {
            Some(Pending::Ping {
                next_send, deadline, ..
            }) => Some((*next_send).min(*deadline)),
            Some(Pending::Request { deadline, .. }) => Some(*deadline),
            None => None,
        };

        tokio::select! {
            action = receiver.recv() => match action {
                None => {
                    fail_pending(pending.take(), "Serial connection is closed");
                    return;
                }
                Some(Action::Disconnect { done }) => {
                    let _ = done.send(());
                    fail_pending(pending.take(), "Serial connection is closed");
                    return;
                }
                Some(Action::Ping { reply }) => {
                    fail_pending(pending.take(), "Replaced by a new serial command");
                    if !write_ping(writer.as_mut(), &path) {
                        let _ = reply.send(false);
                        return;
                    }
                    let now = Instant::now();
                    pending = Some(Pending::Ping {
                        reply,
                        next_send: now + PING_ATTEMPT_GAP,
                        deadline: now + PING_REPLY_TIMEOUT,
                        attempts_left: PING_ATTEMPTS - 1,
                    });
                }
                Some(Action::Send { payload, wait_for_reply, reply }) => {
                    fail_pending(pending.take(), "Replaced by a new serial command");
                    let message = match serde_json::to_string(&payload) {
                        Ok(message) => message,
                        Err(error) => {
                            let _ = reply.send(Err(format!("Could not serialize serial payload: {error}")));
                            continue;
                        }
                    };
                    if !write_line(writer.as_mut(), &path, &message) {
                        let _ = reply.send(Err(format!("Could not write to {path}")));
                        return;
                    }
                    pending = Some(Pending::Request {
                        reply,
                        deadline: Instant::now()
                            + if wait_for_reply { REPLY_TIMEOUT } else { LED_ERROR_WINDOW },
                        wait_for_reply,
                    });
                }
            },
            line = line_rx.recv() => match line {
                None => {
                    log::warn!("serial RX {path}: reader stopped");
                    fail_pending(pending.take(), "Serial connection is closed");
                    return;
                }
                Some(Err(error)) => {
                    log::warn!("serial RX {path}: {error} — reopening");
                    match reopen(&path).await {
                        Ok((next_writer, next_lines)) => {
                            writer = next_writer;
                            line_rx = next_lines;
                            if matches!(pending, Some(Pending::Ping { .. })) {
                                let _ = write_ping(writer.as_mut(), &path);
                            }
                        }
                        Err(reopen_error) => {
                            log::warn!("serial RX {path}: reopen failed: {reopen_error}");
                            fail_pending(pending.take(), &error);
                            return;
                        }
                    }
                }
                Some(Ok(line)) => handle_line(&line, &mut pending),
            },
            _ = async {
                if let Some(deadline) = pending_timeout {
                    tokio::time::sleep_until(deadline).await;
                } else {
                    std::future::pending::<()>().await;
                }
            } => {
                match pending.take() {
                    Some(Pending::Ping {
                        reply,
                        next_send,
                        deadline,
                        attempts_left,
                    }) => {
                        if Instant::now() >= deadline || attempts_left == 0 {
                            log::info!("serial ping {path}: false (timeout, no JSON reply)");
                            let _ = reply.send(false);
                        } else {
                            if Instant::now() >= next_send && !write_ping(writer.as_mut(), &path) {
                                let _ = reply.send(false);
                                continue;
                            }
                            pending = Some(Pending::Ping {
                                reply,
                                next_send: Instant::now() + PING_ATTEMPT_GAP,
                                deadline,
                                attempts_left: attempts_left.saturating_sub(1),
                            });
                        }
                    }
                    Some(Pending::Request { reply, wait_for_reply, .. }) => {
                        if wait_for_reply {
                            let _ = reply.send(Err("Timed out waiting for a serial reply".to_string()));
                        } else {
                            let _ = reply.send(Ok(Value::Null));
                        }
                    }
                    None => {}
                }
            }
        }
    }
}

async fn reopen(
    path: &str,
) -> Result<(Box<dyn SerialPort>, mpsc::Receiver<Result<String, String>>), String> {
    let deadline = Instant::now() + REOPEN_WINDOW;
    let mut last_error = format!("Could not reopen {path}");
    while Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(250)).await;
        match try_open(path) {
            Ok(mut port) => {
                configure_handshake(path, port.as_mut());
                log::info!("Reopened {path}");
                return start_reader(path, port);
            }
            Err(error) => last_error = error,
        }
    }
    Err(last_error)
}

fn write_ping(port: &mut dyn SerialPort, path: &str) -> bool {
    write_line(port, path, r#"{"cmd":"ping"}"#)
}

fn write_line(port: &mut dyn SerialPort, path: &str, message: &str) -> bool {
    log::info!("serial TX {path}: {message}");
    let mut line = String::with_capacity(message.len() + 1);
    line.push_str(message);
    line.push('\n');
    if port.write_all(line.as_bytes()).is_err() || port.flush().is_err() {
        log::warn!("serial TX {path}: write failed");
        return false;
    }
    true
}

fn handle_line(line: &str, pending: &mut Option<Pending>) {
    let trimmed = line.trim();
    if trimmed.is_empty() {
        return;
    }
    log::info!("serial RX: {trimmed}");
    let Ok(value) = serde_json::from_str::<Value>(trimmed) else {
        log::info!("serial RX skipped non-JSON");
        return;
    };

    match pending.take() {
        Some(Pending::Ping { reply, .. }) => {
            let ok = value.get("status").and_then(Value::as_str) == Some("ok");
            log::info!("serial ping: {ok}");
            let _ = reply.send(ok);
        }
        Some(Pending::Request {
            reply,
            wait_for_reply,
            ..
        }) => {
            if value.get("status").and_then(Value::as_str) == Some("error") {
                let error = value
                    .get("error")
                    .and_then(Value::as_str)
                    .unwrap_or("Serial command failed");
                let _ = reply.send(Err(error.to_string()));
            } else if wait_for_reply {
                let _ = reply.send(Ok(value));
            } else {
                let _ = reply.send(Ok(Value::Null));
            }
        }
        None => {}
    }
}

fn fail_pending(pending: Option<Pending>, error: &str) {
    match pending {
        Some(Pending::Ping { reply, .. }) => {
            let _ = reply.send(false);
        }
        Some(Pending::Request { reply, .. }) => {
            let _ = reply.send(Err(error.to_string()));
        }
        None => {}
    }
}
