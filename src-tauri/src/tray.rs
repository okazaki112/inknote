use tauri::{
    menu::{Menu, MenuItem, Submenu},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, Wry,
};

use crate::settings::{AppTheme, SettingsStorage};
use crate::window::{create_notes_list_window, spawn_new_note_at_cursor};

/// Build the tray menu with the given auto_hide state
fn build_tray_menu(app: &AppHandle, auto_hide_enabled: bool) -> Result<Menu<Wry>, String> {
    let new_note = MenuItem::with_id(app, "new_note", "新建便签", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let notes_list = MenuItem::with_id(app, "notes_list", "便签列表(Shift+空格)", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let show_all = MenuItem::with_id(app, "show_all", "显示所有便签", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let auto_hide_text = if auto_hide_enabled { "贴边隐藏 ✓" } else { "贴边隐藏" };
    let auto_hide = MenuItem::with_id(app, "auto_hide", auto_hide_text, true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let separator = MenuItem::with_id(app, "separator", "───────────", false, None::<&str>)
        .map_err(|e| e.to_string())?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)
        .map_err(|e| e.to_string())?;

    // Build font submenu
    let font_submenu = build_font_submenu(app)?;

    // Build opacity submenu
    let opacity_submenu = build_opacity_submenu(app)?;

    // Build theme submenu
    let theme_submenu = build_theme_submenu(app)?;

    Menu::with_items(
        app,
        &[&new_note, &notes_list, &show_all, &auto_hide, &separator, &font_submenu, &opacity_submenu, &theme_submenu, &quit],
    )
    .map_err(|e| e.to_string())
}

/// Build font selection submenu
fn build_font_submenu(app: &AppHandle) -> Result<Submenu<Wry>, String> {
    let font_maple = MenuItem::with_id(app, "font_Maple Mono NF CN ExtraLight", "Maple Mono NF CN ExtraLight", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let font_yahei = MenuItem::with_id(app, "font_Microsoft YaHei", "微软雅黑", true, None::<&str>)
        .map_err(|e| e.to_string())?;

    Submenu::with_items(app, "字体", true, &[&font_maple, &font_yahei])
        .map_err(|e| e.to_string())
}

/// Build opacity selection submenu
fn build_opacity_submenu(app: &AppHandle) -> Result<Submenu<Wry>, String> {
    let opacity_100 = MenuItem::with_id(app, "opacity_100", "100%", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let opacity_90 = MenuItem::with_id(app, "opacity_90", "90%", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let opacity_80 = MenuItem::with_id(app, "opacity_80", "80%", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let opacity_70 = MenuItem::with_id(app, "opacity_70", "70%", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let opacity_60 = MenuItem::with_id(app, "opacity_60", "60%", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let opacity_50 = MenuItem::with_id(app, "opacity_50", "50%", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let opacity_40 = MenuItem::with_id(app, "opacity_40", "40%", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let opacity_30 = MenuItem::with_id(app, "opacity_30", "30%", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let opacity_20 = MenuItem::with_id(app, "opacity_20", "20%", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let opacity_10 = MenuItem::with_id(app, "opacity_10", "10%", true, None::<&str>)
        .map_err(|e| e.to_string())?;

    Submenu::with_items(
        app,
        "透明度",
        true,
        &[&opacity_100, &opacity_90, &opacity_80, &opacity_70, &opacity_60, &opacity_50, &opacity_40, &opacity_30, &opacity_20, &opacity_10],
    )
    .map_err(|e| e.to_string())
}

/// Build theme selection submenu
fn build_theme_submenu(app: &AppHandle) -> Result<Submenu<Wry>, String> {
    let theme_minimal = MenuItem::with_id(app, "theme_minimal", "简约风", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let theme_ink = MenuItem::with_id(app, "theme_ink", "笔墨风", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let theme_cute = MenuItem::with_id(app, "theme_cute", "可爱风", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let theme_artistic = MenuItem::with_id(app, "theme_artistic", "文艺风", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let theme_ocean = MenuItem::with_id(app, "theme_ocean", "海洋风", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let theme_forest = MenuItem::with_id(app, "theme_forest", "森林风", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let theme_sunset = MenuItem::with_id(app, "theme_sunset", "日落风", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let theme_lavender = MenuItem::with_id(app, "theme_lavender", "薰衣草风", true, None::<&str>)
        .map_err(|e| e.to_string())?;
    let theme_coffee = MenuItem::with_id(app, "theme_coffee", "咖啡风", true, None::<&str>)
        .map_err(|e| e.to_string())?;

    Submenu::with_items(
        app,
        "主题风格",
        true,
        &[&theme_minimal, &theme_ink, &theme_cute, &theme_artistic, &theme_ocean, &theme_forest, &theme_sunset, &theme_lavender, &theme_coffee],
    )
    .map_err(|e| e.to_string())
}

/// Get current auto_hide setting from storage
fn get_auto_hide_enabled(app: &AppHandle) -> bool {
    app.try_state::<SettingsStorage>()
        .and_then(|s| s.get_settings().ok())
        .map(|s| s.auto_hide_enabled)
        .unwrap_or(false)
}

/// Handle menu event
fn handle_menu_event(app: &AppHandle, event_id: &str) {
    match event_id {
        "new_note" => {
            if let Err(e) = spawn_new_note_at_cursor(app) {
                eprintln!("Failed to create new note: {}", e);
            }
        }
        "notes_list" => {
            if let Err(e) = create_notes_list_window(app) {
                eprintln!("Failed to open notes list: {}", e);
            }
        }
        "show_all" => {
            if let Err(e) = crate::window::restore_all_notes(app) {
                eprintln!("Failed to show all notes: {}", e);
            }
        }
        "auto_hide" => {
            if let Some(settings) = app.try_state::<SettingsStorage>() {
                if let Ok(current_settings) = settings.get_settings() {
                    let new_enabled = !current_settings.auto_hide_enabled;
                    if let Err(e) = settings.set_auto_hide(new_enabled) {
                        eprintln!("Failed to set auto_hide: {}", e);
                    } else {
                        let _ = app.emit("settings-changed", "auto_hide");
                        if let Err(e) = rebuild_tray_menu(app) {
                            eprintln!("Failed to rebuild tray menu: {}", e);
                        }
                    }
                }
            }
        }
        "quit" => {
            crate::request_user_exit();
            app.exit(0);
        }
        id if id.starts_with("font_") => {
            let font_family = id.strip_prefix("font_").unwrap_or("Microsoft YaHei");
            if let Some(settings) = app.try_state::<SettingsStorage>() {
                if let Err(e) = settings.set_font_family(font_family.to_string()) {
                    eprintln!("Failed to set font: {}", e);
                }
            }
        }
        id if id.starts_with("opacity_") => {
            let opacity_str = id.strip_prefix("opacity_").unwrap_or("100");
            if let Ok(opacity) = opacity_str.parse::<u32>() {
                if let Some(settings) = app.try_state::<SettingsStorage>() {
                    if let Err(e) = settings.set_opacity(opacity) {
                        eprintln!("Failed to set opacity: {}", e);
                    }
                }
                let _ = app.emit("settings-changed", opacity);
            }
        }
        id if id.starts_with("theme_") => {
            let theme_str = id.strip_prefix("theme_").unwrap_or("minimal");
            let theme = AppTheme::from_str(theme_str);
            if let Some(settings) = app.try_state::<SettingsStorage>() {
                if let Err(e) = settings.set_theme(theme) {
                    eprintln!("Failed to set theme: {}", e);
                }
            }
            let _ = app.emit("settings-changed", theme_str);
        }
        _ => {}
    }
}

pub fn setup_tray(app: &AppHandle) -> Result<(), String> {
    let auto_hide_enabled = get_auto_hide_enabled(app);
    let menu = build_tray_menu(app, auto_hide_enabled)?;

    let _tray = TrayIconBuilder::with_id("main-tray")
        .icon(app.default_window_icon().unwrap().clone())
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| {
            handle_menu_event(app, event.id.as_ref());
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Err(e) = create_notes_list_window(app) {
                    eprintln!("Failed to open notes list: {}", e);
                }
            }
        })
        .build(app)
        .map_err(|e| e.to_string())?;

    Ok(())
}

/// Rebuild the tray menu (called when auto_hide setting changes)
fn rebuild_tray_menu(app: &AppHandle) -> Result<(), String> {
    let auto_hide_enabled = get_auto_hide_enabled(app);
    let menu = build_tray_menu(app, auto_hide_enabled)?;

    if let Some(tray) = app.tray_by_id("main-tray") {
        tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
    }

    Ok(())
}
