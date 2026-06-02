use crate::storage::Note;
use crate::settings::SettingsStorage;
use tauri::image::Image;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

const APP_ICON: &[u8] = include_bytes!("../icons/icon.png");

fn app_icon() -> Result<Image<'static>, String> {
    Image::from_bytes(APP_ICON).map_err(|e| e.to_string())
}

/// Show window after frontend is ready (called from frontend)
pub fn show_window(app: &AppHandle, window_label: &str) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(window_label) {
        let _ = window.show();
        let _ = window.set_focus();
    }
    Ok(())
}

pub fn create_note_window(app: &AppHandle, note: &Note) -> Result<(), String> {
    let window_label = format!("note-{}", note.id);

    // Check if window already exists
    if app.get_webview_window(&window_label).is_some() {
        return Ok(());
    }

    let url = WebviewUrl::App(format!("index.html?noteId={}", note.id).into());

    let _window = WebviewWindowBuilder::new(app, &window_label, url)
        .title("InkNote")
        .inner_size(note.width as f64, note.height as f64)
        .position(note.position_x as f64, note.position_y as f64)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .resizable(true)
        .visible(false) // Hidden until frontend is ready
        .skip_taskbar(true) // Don't show in taskbar
        .icon(app_icon()?)
        .map_err(|e| e.to_string())?
        .build()
        .map_err(|e| e.to_string())?;

    // Window will be shown by frontend when ready

    Ok(())
}

pub fn create_notes_list_window(app: &AppHandle) -> Result<(), String> {
    let window_label = "notes-list";

    // If already open, show and focus it
    if let Some(window) = app.get_webview_window(window_label) {
        // If window is hidden, show it first
        if !window.is_visible().unwrap_or(true) {
            // Restore saved position before showing
            if let Some(settings) = app.try_state::<SettingsStorage>() {
                if let Ok((pos_x, pos_y)) = settings.get_notes_list_position() {
                    let _ = window.set_position(tauri::Position::Physical(
                        tauri::PhysicalPosition { x: pos_x, y: pos_y }
                    ));
                }
            }
            let _ = window.show();
        }
        let _ = window.set_focus();
        return Ok(());
    }

    // Get saved position from settings
    let (pos_x, pos_y) = if let Some(settings) = app.try_state::<SettingsStorage>() {
        settings.get_notes_list_position().unwrap_or((50, 50))
    } else {
        (50, 50)
    };

    let url = WebviewUrl::App("index.html?view=list".into());

    let _window = WebviewWindowBuilder::new(app, window_label, url)
        .title("InkNote")
        .inner_size(300.0, 480.0)
        .position(pos_x as f64, pos_y as f64)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .resizable(true)
        .visible(false) // Hidden until frontend is ready
        .skip_taskbar(true) // Don't show in taskbar
        .icon(app_icon()?)
        .map_err(|e| e.to_string())?
        .build()
        .map_err(|e| e.to_string())?;

    // Window will be shown by frontend when ready

    Ok(())
}

/// Toggle notes list window - show if hidden, hide if visible
pub fn toggle_notes_list_window(app: &AppHandle) -> Result<(), String> {
    let window_label = "notes-list";

    if let Some(window) = app.get_webview_window(window_label) {
        // Window exists - toggle visibility
        if window.is_visible().unwrap_or(false) {
            let _ = window.hide();
        } else {
            // Restore saved position BEFORE showing for faster display
            if let Some(settings) = app.try_state::<SettingsStorage>() {
                if let Ok((pos_x, pos_y)) = settings.get_notes_list_position() {
                    let _ = window.set_position(tauri::Position::Physical(
                        tauri::PhysicalPosition { x: pos_x, y: pos_y }
                    ));
                }
            }
            // Show window first, then set focus (non-blocking order)
            let _ = window.show();
            let _ = window.set_focus();
        }
    } else {
        // Window doesn't exist - create it
        create_notes_list_window(app)?;
    }

    Ok(())
}

pub fn spawn_new_note_at_cursor(app: &AppHandle) -> Result<(), String> {
    use crate::storage::NotesStorage;

    // Get cursor position for new note placement
    let (position_x, position_y) = app
        .cursor_position()
        .map(|pos| (pos.x as i32, pos.y as i32))
        .unwrap_or((200, 200));

    let color = "#fff176".to_string();

    let id = uuid::Uuid::new_v4().to_string();

    let storage = app.state::<NotesStorage>();
    let saved_note = storage.create_note_with_auto_order(id, color, position_x, position_y)?;

    create_note_window(app, &saved_note)?;

    Ok(())
}

pub fn restore_all_notes(app: &AppHandle) -> Result<(), String> {
    use crate::storage::NotesStorage;

    let storage = app.state::<NotesStorage>();
    let notes = storage.get_all_notes()?;

    for note in notes {
        if note.is_visible {
            create_note_window(app, &note)?;
        }
    }

    Ok(())
}
