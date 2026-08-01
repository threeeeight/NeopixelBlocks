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
async fn ws_request(
    payload: Value,
    state: tauri::State<'_, ws::WsState>,
) -> Result<Value, String> {
    ws::request(payload, state).await
}

#[tauri::command]
async fn ws_ping(state: tauri::State<'_, ws::WsState>) -> Result<bool, String> {
    ws::ping(state).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(ws::WsState::default())
        .invoke_handler(tauri::generate_handler![
            ws_connect,
            ws_disconnect,
            ws_send,
            ws_request,
            ws_ping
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
