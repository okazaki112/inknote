use crate::settings::{AppSettings, AppTheme, SettingsStorage};
use crate::storage::{Note, NotesStorage};
use crate::window::{create_note_window, create_notes_list_window};
use tauri::{AppHandle, Emitter, Manager, State};
use std::fs;
use std::path::PathBuf;

#[tauri::command]
pub async fn create_note(
    app: AppHandle,
    storage: State<'_, NotesStorage>,
    color: String,
    position_x: i32,
    position_y: i32,
) -> Result<Note, String> {
    let id = uuid::Uuid::new_v4().to_string();
    let saved_note = storage.create_note_with_auto_order(id, color, position_x, position_y)?;

    create_note_window(&app, &saved_note)?;

    Ok(saved_note)
}

#[tauri::command]
pub async fn update_note(
    storage: State<'_, NotesStorage>,
    note: Note,
) -> Result<Note, String> {
    let mut updated = note;
    updated.updated_at = chrono::Utc::now().timestamp();
    storage.update_note(updated)
}

#[tauri::command]
pub async fn delete_note(
    app: AppHandle,
    storage: State<'_, NotesStorage>,
    id: String,
) -> Result<(), String> {
    // Close the window if it exists
    if let Some(window) = app.get_webview_window(&format!("note-{}", id)) {
        let _ = window.close();
    }
    storage.delete_note(&id)
}

#[tauri::command]
pub async fn clear_all_notes(
    app: AppHandle,
    storage: State<'_, NotesStorage>,
) -> Result<(), String> {
    // Close all note windows
    let windows: Vec<_> = app.webview_windows().into_iter().collect();
    for (label, window) in windows {
        if label.starts_with("note-") {
            let _ = window.close();
        }
    }
    storage.clear_all()
}

#[tauri::command]
pub async fn clear_note(
    storage: State<'_, NotesStorage>,
    id: String,
) -> Result<Note, String> {
    if let Some(mut note) = storage.get_note(&id)? {
        note.content = String::new();
        note.updated_at = chrono::Utc::now().timestamp();
        storage.update_note(note)
    } else {
        Err("Note not found".to_string())
    }
}

#[tauri::command]
pub async fn open_note(
    app: AppHandle,
    storage: State<'_, NotesStorage>,
    id: String,
) -> Result<(), String> {
    let window_label = format!("note-{}", id);

    // If window already exists, focus it
    if let Some(window) = app.get_webview_window(&window_label) {
        let _ = window.set_focus();
        return Ok(());
    }

    // Otherwise, create the window at cursor position
    if let Some(mut note) = storage.get_note(&id)? {
        // Get cursor position for note placement
        let (position_x, position_y) = app
            .cursor_position()
            .map(|pos| (pos.x as i32, pos.y as i32))
            .unwrap_or((note.position_x, note.position_y));

        // Update note position to cursor position
        note.position_x = position_x;
        note.position_y = position_y;
        note.is_visible = true;
        note.updated_at = chrono::Utc::now().timestamp();
        storage.update_note(note.clone())?;

        create_note_window(&app, &note)?;
    }

    Ok(())
}

#[tauri::command]
pub async fn open_notes_list(app: AppHandle) -> Result<(), String> {
    create_notes_list_window(&app)
}

#[tauri::command]
pub async fn get_all_notes(storage: State<'_, NotesStorage>) -> Result<Vec<Note>, String> {
    storage.get_all_notes()
}

#[tauri::command]
pub async fn get_note(storage: State<'_, NotesStorage>, id: String) -> Result<Option<Note>, String> {
    storage.get_note(&id)
}

#[tauri::command]
pub async fn update_note_position(
    storage: State<'_, NotesStorage>,
    id: String,
    position_x: i32,
    position_y: i32,
) -> Result<(), String> {
    if let Some(mut note) = storage.get_note(&id)? {
        note.position_x = position_x;
        note.position_y = position_y;
        note.updated_at = chrono::Utc::now().timestamp();
        storage.update_note(note)?;
    }
    Ok(())
}

#[tauri::command]
pub async fn update_note_size(
    storage: State<'_, NotesStorage>,
    id: String,
    width: u32,
    height: u32,
) -> Result<(), String> {
    if let Some(mut note) = storage.get_note(&id)? {
        note.width = width;
        note.height = height;
        note.updated_at = chrono::Utc::now().timestamp();
        storage.update_note(note)?;
    }
    Ok(())
}

#[tauri::command]
pub async fn close_note(
    app: AppHandle,
    storage: State<'_, NotesStorage>,
    id: String,
) -> Result<(), String> {
    if let Some(mut note) = storage.get_note(&id)? {
        note.is_visible = false;
        storage.update_note(note)?;
    }

    if let Some(window) = app.get_webview_window(&format!("note-{}", id)) {
        let _ = window.close();
    }
    Ok(())
}

#[tauri::command]
pub async fn toggle_pin_note(
    storage: State<'_, NotesStorage>,
    id: String,
) -> Result<Note, String> {
    if let Some(mut note) = storage.get_note(&id)? {
        note.is_pinned = !note.is_pinned;
        note.updated_at = chrono::Utc::now().timestamp();
        storage.update_note(note)
    } else {
        Err("Note not found".to_string())
    }
}

#[tauri::command]
pub async fn show_all_notes(
    app: AppHandle,
    storage: State<'_, NotesStorage>,
) -> Result<(), String> {
    let notes = storage.get_all_notes()?;
    for note in notes {
        let window_label = format!("note-{}", note.id);
        if app.get_webview_window(&window_label).is_none() {
            create_note_window(&app, &note)?;
        }
        let mut updated = note;
        updated.is_visible = true;
        storage.update_note(updated)?;
    }
    Ok(())
}

#[tauri::command]
pub async fn get_settings(
    settings: State<'_, SettingsStorage>,
) -> Result<AppSettings, String> {
    settings.get_settings()
}

#[tauri::command]
pub async fn set_font_family(
    settings: State<'_, SettingsStorage>,
    font_family: String,
) -> Result<(), String> {
    settings.set_font_family(font_family)
}

#[tauri::command]
pub async fn set_opacity(
    settings: State<'_, SettingsStorage>,
    opacity: u32,
) -> Result<(), String> {
    settings.set_opacity(opacity)
}

#[tauri::command]
pub async fn reorder_notes(
    storage: State<'_, NotesStorage>,
    note_ids: Vec<String>,
) -> Result<(), String> {
    storage.reorder_notes(note_ids)
}

#[tauri::command]
pub async fn set_theme(
    settings: State<'_, SettingsStorage>,
    theme: String,
) -> Result<(), String> {
    let theme = AppTheme::from_str(&theme);
    settings.set_theme(theme)
}

#[tauri::command]
pub async fn set_auto_hide(
    app: AppHandle,
    settings: State<'_, SettingsStorage>,
    enabled: bool,
) -> Result<(), String> {
    settings.set_auto_hide(enabled)?;
    // Emit event to notify frontend
    let _ = app.emit("settings-changed", "auto_hide");
    Ok(())
}

#[tauri::command]
pub async fn set_notes_list_position(
    settings: State<'_, SettingsStorage>,
    x: i32,
    y: i32,
) -> Result<(), String> {
    settings.set_notes_list_position(x, y)
}

#[tauri::command]
pub async fn get_notes_list_position(
    settings: State<'_, SettingsStorage>,
) -> Result<(i32, i32), String> {
    settings.get_notes_list_position()
}

#[tauri::command]
pub async fn show_window(
    app: AppHandle,
    window_label: String,
) -> Result<(), String> {
    crate::window::show_window(&app, &window_label)
}

/// Get the images directory path (same directory as executable)
fn get_images_dir() -> PathBuf {
    std::env::current_exe()
        .ok()
        .and_then(|exe| exe.parent().map(|p| p.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."))
        .join("images")
}

/// Save an image from base64 data and return the file path
#[tauri::command]
pub async fn save_image(
    image_data: String,
    format: String,
) -> Result<String, String> {
    let images_dir = get_images_dir();

    // Create images directory if it doesn't exist
    if !images_dir.exists() {
        fs::create_dir_all(&images_dir)
            .map_err(|e| format!("Failed to create images directory: {}", e))?;
    }

    // Generate unique filename
    let id = uuid::Uuid::new_v4().to_string();
    let extension = match format.as_str() {
        "png" => "png",
        "jpeg" | "jpg" => "jpg",
        "gif" => "gif",
        "webp" => "webp",
        "bmp" => "bmp",
        _ => "png",
    };
    let filename = format!("{}.{}", id, extension);
    let file_path = images_dir.join(&filename);

    // Decode base64 data (remove data URL prefix if present)
    let base64_data = if image_data.contains(",") {
        image_data.split(",").nth(1).unwrap_or(&image_data)
    } else {
        &image_data
    };

    use base64::{Engine as _, engine::general_purpose};
    let decoded = general_purpose::STANDARD.decode(base64_data)
        .map_err(|e| format!("Failed to decode base64: {}", e))?;

    // Write to file
    fs::write(&file_path, decoded)
        .map_err(|e| format!("Failed to write image file: {}", e))?;

    // Return the file path
    Ok(file_path.to_string_lossy().to_string())
}
