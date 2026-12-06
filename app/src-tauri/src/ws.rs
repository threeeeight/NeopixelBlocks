use std::{
    collections::{HashMap, VecDeque},
    sync::atomic::{AtomicU64, Ordering},
    time::Duration,
};

use futures_util::{SinkExt, StreamExt};
use serde_json::Value;
use tauri::async_runtime::Mutex;
use tokio::{
    sync::{mpsc, oneshot},
    time::timeout,
};
use tokio_tungstenite::{connect_async, tungstenite::protocol::Message};

const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);
const COMMAND_TIMEOUT: Duration = Duration::from_secs(5);
const PING_TIMEOUT: Duration = Duration::from_secs(3);
const MAX_IN_FLIGHT_COMMANDS: usize = 10;

pub struct WsState {
    client: Mutex<Option<WsClient>>,
    next_id: AtomicU64,
}

impl Default for WsState {
    fn default() -> Self {
        Self {
            client: Mutex::new(None),
            next_id: AtomicU64::new(1),
        }
    }
}

struct WsClient {
    sender: mpsc::Sender<Action>,
}

enum Action {
    Command {
        id: u64,
        payload: Value,
        reply: oneshot::Sender<Result<(), String>>,
    },
    Request {
        payload: Value,
        reply: oneshot::Sender<Result<Value, String>>,
    },
    CancelCommand {
        id: u64,
    },
    Ping {
        reply: oneshot::Sender<bool>,
    },
    Disconnect,
}

struct PendingCommand {
    reply: oneshot::Sender<Result<(), String>>,
}

struct PendingRequest {
    reply: oneshot::Sender<Result<Value, String>>,
}

pub async fn connect(url: String, state: tauri::State<'_, WsState>) -> Result<(), String> {
    disconnect_client(&state).await;

    let connection = timeout(CONNECT_TIMEOUT, connect_async(&url))
        .await
        .map_err(|_| format!("Timed out connecting to {url}"))?
        .map_err(|error| format!("Could not connect to {url}: {error}"))?;

    let (sender, receiver) = mpsc::channel(64);
    tauri::async_runtime::spawn(run_connection(connection.0, receiver));
    *state.client.lock().await = Some(WsClient { sender });

    Ok(())
}

pub async fn disconnect(state: tauri::State<'_, WsState>) {
    disconnect_client(&state).await;
}

pub async fn send(payload: Value, state: tauri::State<'_, WsState>) -> Result<(), String> {
    let id = state.next_id.fetch_add(1, Ordering::Relaxed);
    let (reply_sender, reply_receiver) = oneshot::channel();
    let sender = get_sender(&state).await?;

    sender
        .send(Action::Command {
            id,
            payload,
            reply: reply_sender,
        })
        .await
        .map_err(|_| "WebSocket connection is closed".to_string())?;

    match timeout(COMMAND_TIMEOUT, reply_receiver).await {
        Ok(Ok(result)) => result,
        Ok(Err(_)) => Err("WebSocket connection is closed".to_string()),
        Err(_) => {
            let _ = sender.send(Action::CancelCommand { id }).await;
            Err(format!("Command {id} timed out after 5000ms"))
        }
    }
}

pub async fn request(payload: Value, state: tauri::State<'_, WsState>) -> Result<Value, String> {
    let (reply_sender, reply_receiver) = oneshot::channel();
    let sender = get_sender(&state).await?;

    sender
        .send(Action::Request {
            payload,
            reply: reply_sender,
        })
        .await
        .map_err(|_| "WebSocket connection is closed".to_string())?;

    match timeout(COMMAND_TIMEOUT, reply_receiver).await {
        Ok(Ok(result)) => result,
        Ok(Err(_)) => Err("WebSocket connection is closed".to_string()),
        Err(_) => Err("Request timed out after 5000ms".to_string()),
    }
}

pub async fn ping(state: tauri::State<'_, WsState>) -> Result<bool, String> {
    let (reply_sender, reply_receiver) = oneshot::channel();
    let sender = get_sender(&state).await?;

    sender
        .send(Action::Ping {
            reply: reply_sender,
        })
        .await
        .map_err(|_| "WebSocket connection is closed".to_string())?;

    match timeout(PING_TIMEOUT, reply_receiver).await {
        Ok(Ok(result)) => Ok(result),
        Ok(Err(_)) | Err(_) => Ok(false),
    }
}

async fn get_sender(state: &tauri::State<'_, WsState>) -> Result<mpsc::Sender<Action>, String> {
    state
        .client
        .lock()
        .await
        .as_ref()
        .map(|client| client.sender.clone())
        .ok_or_else(|| "WebSocket is not connected".to_string())
}

async fn disconnect_client(state: &tauri::State<'_, WsState>) {
    if let Some(client) = state.client.lock().await.take() {
        let _ = client.sender.send(Action::Disconnect).await;
    }
}

async fn run_connection<S>(stream: S, mut receiver: mpsc::Receiver<Action>)
where
    S: futures_util::Stream<Item = Result<Message, tokio_tungstenite::tungstenite::Error>>
        + futures_util::Sink<Message, Error = tokio_tungstenite::tungstenite::Error>
        + Unpin,
{
    let (mut writer, mut reader) = stream.split();
    let mut queued_actions = VecDeque::new();
    let mut pending_commands = HashMap::new();
    let mut pending_requests = VecDeque::new();
    let mut pending_pings = Vec::new();

    loop {
        while pending_commands.len() < MAX_IN_FLIGHT_COMMANDS {
            let Some(action) = queued_actions.pop_front() else {
                break;
            };

            match action {
                Action::Command {
                    id,
                    mut payload,
                    reply,
                } => {
                    let Some(object) = payload.as_object_mut() else {
                        let _ =
                            reply.send(Err("WebSocket commands must be JSON objects".to_string()));
                        continue;
                    };
                    object.insert("id".to_string(), Value::from(id));

                    let message = match serde_json::to_string(&payload) {
                        Ok(message) => message,
                        Err(error) => {
                            let _ =
                                reply.send(Err(format!("Could not serialize command: {error}")));
                            continue;
                        }
                    };

                    pending_commands.insert(id, PendingCommand { reply });
                    if writer.send(Message::Text(message.into())).await.is_err() {
                        fail_pending(
                            &mut pending_commands,
                            &mut pending_requests,
                            &mut queued_actions,
                            &mut pending_pings,
                        );
                        return;
                    }
                }
                Action::Request { payload, reply } => {
                    let Some(_) = payload.as_object() else {
                        let _ =
                            reply.send(Err("WebSocket requests must be JSON objects".to_string()));
                        continue;
                    };
                    let message = match serde_json::to_string(&payload) {
                        Ok(message) => message,
                        Err(error) => {
                            let _ =
                                reply.send(Err(format!("Could not serialize request: {error}")));
                            continue;
                        }
                    };

                    pending_requests.push_back(PendingRequest { reply });
                    if writer.send(Message::Text(message.into())).await.is_err() {
                        fail_pending(
                            &mut pending_commands,
                            &mut pending_requests,
                            &mut queued_actions,
                            &mut pending_pings,
                        );
                        return;
                    }
                }
                Action::Ping { reply } => {
                    if writer.send(Message::Text("ping".into())).await.is_err() {
                        let _ = reply.send(false);
                        fail_pending(
                            &mut pending_commands,
                            &mut pending_requests,
                            &mut queued_actions,
                            &mut pending_pings,
                        );
                        return;
                    }
                    pending_pings.push(reply);
                }
                Action::CancelCommand { id } => {
                    pending_commands.remove(&id);
                }
                Action::Disconnect => {
                    let _ = writer.send(Message::Close(None)).await;
                    fail_pending(
                        &mut pending_commands,
                        &mut pending_requests,
                        &mut queued_actions,
                        &mut pending_pings,
                    );
                    return;
                }
            }
        }

        tokio::select! {
            action = receiver.recv() => match action {
                Some(action) => queued_actions.push_back(action),
                None => {
                    let _ = writer.send(Message::Close(None)).await;
                    fail_pending(
                        &mut pending_commands,
                        &mut pending_requests,
                        &mut queued_actions,
                        &mut pending_pings,
                    );
                    return;
                }
            },
            frame = reader.next() => match frame {
                Some(Ok(Message::Text(text))) => handle_message(
                    &text,
                    &mut pending_commands,
                    &mut pending_requests,
                    &mut pending_pings,
                ),
                Some(Ok(Message::Close(_))) | Some(Err(_)) | None => {
                    fail_pending(
                        &mut pending_commands,
                        &mut pending_requests,
                        &mut queued_actions,
                        &mut pending_pings,
                    );
                    return;
                }
                _ => {}
            },
        }
    }
}

fn handle_message(
    text: &str,
    pending_commands: &mut HashMap<u64, PendingCommand>,
    pending_requests: &mut VecDeque<PendingRequest>,
    pending_pings: &mut Vec<oneshot::Sender<bool>>,
) {
    let Ok(message) = serde_json::from_str::<Value>(text) else {
        return;
    };

    if message.get("status").and_then(Value::as_str) == Some("ok") {
        if message.get("message").and_then(Value::as_str) == Some("pong") {
            for reply in pending_pings.drain(..) {
                let _ = reply.send(true);
            }
        } else if message.get("hostname").is_some() {
            // setCredentials answers with the device's hostname instead of an ack.
            if let Some(request) = pending_requests.pop_front() {
                let _ = request.reply.send(Ok(message));
            }
        } else if let Some(id) = message.get("ack").and_then(Value::as_u64) {
            if let Some(command) = pending_commands.remove(&id) {
                let _ = command.reply.send(Ok(()));
            }
        } else if message.get("pin").is_some() && message.get("pixelCount").is_some() {
            if let Some(request) = pending_requests.pop_front() {
                let _ = request.reply.send(Ok(message));
            }
        }
    } else if message.get("status").and_then(Value::as_str) == Some("error") {
        if let Some(id) = message.get("id").and_then(Value::as_u64) {
            if let Some(command) = pending_commands.remove(&id) {
                let error = message
                    .get("error")
                    .and_then(Value::as_str)
                    .unwrap_or("Unknown error")
                    .to_string();
                let _ = command.reply.send(Err(error));
            }
        } else if let Some(request) = pending_requests.pop_front() {
            let error = message
                .get("error")
                .and_then(Value::as_str)
                .unwrap_or("Unknown error")
                .to_string();
            let _ = request.reply.send(Err(error));
        }
    }
}

fn fail_pending(
    pending_commands: &mut HashMap<u64, PendingCommand>,
    pending_requests: &mut VecDeque<PendingRequest>,
    queued_actions: &mut VecDeque<Action>,
    pending_pings: &mut Vec<oneshot::Sender<bool>>,
) {
    for (_, command) in pending_commands.drain() {
        let _ = command
            .reply
            .send(Err("WebSocket disconnected".to_string()));
    }
    for request in pending_requests.drain(..) {
        let _ = request
            .reply
            .send(Err("WebSocket disconnected".to_string()));
    }
    for action in queued_actions.drain(..) {
        match action {
            Action::Command { reply, .. } => {
                let _ = reply.send(Err("WebSocket disconnected".to_string()));
            }
            Action::Request { reply, .. } => {
                let _ = reply.send(Err("WebSocket disconnected".to_string()));
            }
            Action::Ping { reply } => {
                let _ = reply.send(false);
            }
            _ => {}
        }
    }
    for reply in pending_pings.drain(..) {
        let _ = reply.send(false);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pending_request() -> (VecDeque<PendingRequest>, oneshot::Receiver<Result<Value, String>>) {
        let (reply, receiver) = oneshot::channel();
        let mut requests = VecDeque::new();
        requests.push_back(PendingRequest { reply });
        (requests, receiver)
    }

    #[test]
    fn set_credentials_reply_resolves_the_pending_request() {
        let (mut requests, mut receiver) = pending_request();
        handle_message(
            r#"{"status":"ok","ssid":"Home","hostname":"neopixels-1234"}"#,
            &mut HashMap::new(),
            &mut requests,
            &mut Vec::new(),
        );
        let reply = receiver.try_recv().expect("request resolved").expect("ok reply");
        assert_eq!(reply["hostname"], "neopixels-1234");
        assert!(requests.is_empty());
    }

    #[test]
    fn strip_config_reply_still_resolves_the_pending_request() {
        let (mut requests, mut receiver) = pending_request();
        handle_message(
            r#"{"status":"ok","pin":2,"pixelCount":64,"colorOrder":"GRB"}"#,
            &mut HashMap::new(),
            &mut requests,
            &mut Vec::new(),
        );
        let reply = receiver.try_recv().expect("request resolved").expect("ok reply");
        assert_eq!(reply["pixelCount"], 64);
    }
}
