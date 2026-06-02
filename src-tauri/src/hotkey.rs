use tauri::AppHandle;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::window::toggle_notes_list_window;

pub fn register_global_hotkey(app: &AppHandle) -> Result<(), String> {
    // Shift+Space — toggle notes list window (show/hide)
    let toggle_shortcut = Shortcut::new(Some(Modifiers::SHIFT), Code::Space);
    let app_handle = app.clone();

    app.global_shortcut()
        .on_shortcut(toggle_shortcut, move |_app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                if let Err(e) = toggle_notes_list_window(&app_handle) {
                    eprintln!("Failed to toggle notes list: {}", e);
                }
            }
        })
        .map_err(|e| e.to_string())?;

    Ok(())
}
