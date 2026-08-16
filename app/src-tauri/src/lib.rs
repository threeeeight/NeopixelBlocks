mod serial;
mod ws;

use serde_json::Value;

#[tauri::command]
async fn ws_connect(url: String, state: tauri::State<'_, ws::WsState>) -> Result<(), String> {
    ws::connect(url, state).await
}

#[tauri::command]
async fn ws_disconnect(state: tauri::State<'_, ws::WsState>) -> Result<(), String> {
    ws::disconnect(state).await;
    Ok(())
}

#[tauri::command]
async fn ws_send(payload: Value, state: tauri::State<'_, ws::WsState>) -> Result<(), String> {
    ws::send(payload, state).await
}

#[tauri::command]
async fn ws_request(payload: Value, state: tauri::State<'_, ws::WsState>) -> Result<Value, String> {
    ws::request(payload, state).await
}

#[tauri::command]
async fn ws_ping(state: tauri::State<'_, ws::WsState>) -> Result<bool, String> {
    ws::ping(state).await
}

#[tauri::command]
fn serial_list_ports() -> Result<Vec<serial::SerialPortInfo>, String> {
    serial::list_ports()
}

#[tauri::command]
async fn serial_connect(path: String, state: tauri::State<'_, serial::SerialState>) -> Result<(), String> {
    serial::connect(path, state).await
}

#[tauri::command]
async fn serial_disconnect(state: tauri::State<'_, serial::SerialState>) -> Result<(), String> {
    serial::disconnect(state).await;
    Ok(())
}

#[tauri::command]
async fn serial_send(payload: Value, state: tauri::State<'_, serial::SerialState>) -> Result<(), String> {
    serial::send(payload, state).await
}

#[tauri::command]
async fn serial_request(
    payload: Value,
    state: tauri::State<'_, serial::SerialState>,
) -> Result<Value, String> {
    serial::request(payload, state).await
}

#[tauri::command]
async fn serial_ping(state: tauri::State<'_, serial::SerialState>) -> Result<bool, String> {
    serial::ping(state).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(ws::WsState::default())
        .manage(serial::SerialState::default())
        .invoke_handler(tauri::generate_handler![
            ws_connect,
            ws_disconnect,
            ws_send,
            ws_request,
            ws_ping,
            serial_list_ports,
            serial_connect,
            serial_disconnect,
            serial_send,
            serial_request,
            serial_ping
        ])
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
