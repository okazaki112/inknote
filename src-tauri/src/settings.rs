use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub enum AppTheme {
    #[serde(rename = "minimal")]
    Minimal,      // 简约风 - 扁平设计、轻微阴影
    #[serde(rename = "ink")]
    Ink,          // 笔墨风 - 水墨效果、宣纸纹理
    #[serde(rename = "cute")]
    Cute,         // 可爱风 - 圆润边角、粉色系
    #[serde(rename = "artistic")]
    Artistic,     // 文艺风 - 复古纸张、暖色调
    #[serde(rename = "ocean")]
    Ocean,        // 海洋风 - 清新蓝色、宁静感
    #[serde(rename = "forest")]
    Forest,       // 森林风 - 自然绿色、清新感
    #[serde(rename = "sunset")]
    Sunset,       // 日落风 - 温暖橙调、浪漫感
    #[serde(rename = "lavender")]
    Lavender,     // 薰衣草风 - 优雅紫色、梦幻感
    #[serde(rename = "coffee")]
    Coffee,       // 咖啡风 - 浓郁棕调、温暖感
}

impl Default for AppTheme {
    fn default() -> Self {
        AppTheme::Minimal
    }
}

impl AppTheme {
    pub fn as_str(&self) -> &'static str {
        match self {
            AppTheme::Minimal => "minimal",
            AppTheme::Ink => "ink",
            AppTheme::Cute => "cute",
            AppTheme::Artistic => "artistic",
            AppTheme::Ocean => "ocean",
            AppTheme::Forest => "forest",
            AppTheme::Sunset => "sunset",
            AppTheme::Lavender => "lavender",
            AppTheme::Coffee => "coffee",
        }
    }

    pub fn from_str(s: &str) -> Self {
        match s {
            "ink" => AppTheme::Ink,
            "cute" => AppTheme::Cute,
            "artistic" => AppTheme::Artistic,
            "ocean" => AppTheme::Ocean,
            "forest" => AppTheme::Forest,
            "sunset" => AppTheme::Sunset,
            "lavender" => AppTheme::Lavender,
            "coffee" => AppTheme::Coffee,
            _ => AppTheme::Minimal,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct AppSettings {
    #[serde(default = "default_font_family")]
    pub font_family: String,
    #[serde(default = "default_font_size")]
    pub font_size: u32,
    #[serde(default = "default_opacity")]
    pub opacity: u32,
    #[serde(default)]
    pub theme: AppTheme,
    #[serde(default)]
    pub auto_hide_enabled: bool,
    #[serde(default)]
    pub notes_list_x: i32,
    #[serde(default)]
    pub notes_list_y: i32,
}

fn default_font_family() -> String {
    "Maple Mono NF CN ExtraLight".to_string()
}

fn default_font_size() -> u32 {
    18
}

fn default_opacity() -> u32 {
    100 // 100% opacity by default
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            font_family: default_font_family(),
            font_size: default_font_size(),
            opacity: default_opacity(),
            theme: AppTheme::default(),
            auto_hide_enabled: false,
            notes_list_x: 50,
            notes_list_y: 50,
        }
    }
}

pub struct SettingsStorage {
    pub settings: Mutex<AppSettings>,
    pub file_path: PathBuf,
}

impl SettingsStorage {
    pub fn new() -> Self {
        let file_path = Self::get_settings_path();
        let settings = Self::load_from_file(&file_path);

        Self {
            settings: Mutex::new(settings),
            file_path,
        }
    }

    fn get_settings_path() -> PathBuf {
        // Store settings in the same directory as the executable (portable mode)
        std::env::current_exe()
            .ok()
            .and_then(|exe| exe.parent().map(|p| p.to_path_buf()))
            .unwrap_or_else(|| PathBuf::from("."))
            .join("settings.json")
    }

    fn load_from_file(path: &PathBuf) -> AppSettings {
        if path.exists() {
            match fs::read_to_string(path) {
                Ok(content) => {
                    serde_json::from_str(&content).unwrap_or_default()
                }
                Err(_) => AppSettings::default(),
            }
        } else {
            AppSettings::default()
        }
    }

    pub fn save(&self) -> Result<(), String> {
        let settings = self.settings.lock().map_err(|e| e.to_string())?;
        let json = serde_json::to_string_pretty(&*settings).map_err(|e| e.to_string())?;
        fs::write(&self.file_path, json).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn get_settings(&self) -> Result<AppSettings, String> {
        let settings = self.settings.lock().map_err(|e| e.to_string())?;
        Ok(settings.clone())
    }

    pub fn update_settings(&self, new_settings: AppSettings) -> Result<(), String> {
        let mut settings = self.settings.lock().map_err(|e| e.to_string())?;
        *settings = new_settings;
        drop(settings);
        self.save()?;
        Ok(())
    }

    pub fn set_font_family(&self, font_family: String) -> Result<(), String> {
        let mut settings = self.settings.lock().map_err(|e| e.to_string())?;
        settings.font_family = font_family;
        drop(settings);
        self.save()?;
        Ok(())
    }

    pub fn set_opacity(&self, opacity: u32) -> Result<(), String> {
        let mut settings = self.settings.lock().map_err(|e| e.to_string())?;
        settings.opacity = opacity.clamp(10, 100); // Limit between 10% and 100%
        drop(settings);
        self.save()?;
        Ok(())
    }

    pub fn set_theme(&self, theme: AppTheme) -> Result<(), String> {
        let mut settings = self.settings.lock().map_err(|e| e.to_string())?;
        settings.theme = theme;
        drop(settings);
        self.save()?;
        Ok(())
    }

    pub fn set_auto_hide(&self, enabled: bool) -> Result<(), String> {
        let mut settings = self.settings.lock().map_err(|e| e.to_string())?;
        settings.auto_hide_enabled = enabled;
        drop(settings);
        self.save()?;
        Ok(())
    }

    pub fn set_notes_list_position(&self, x: i32, y: i32) -> Result<(), String> {
        let mut settings = self.settings.lock().map_err(|e| e.to_string())?;
        settings.notes_list_x = x;
        settings.notes_list_y = y;
        drop(settings);
        self.save()?;
        Ok(())
    }

    pub fn get_notes_list_position(&self) -> Result<(i32, i32), String> {
        let settings = self.settings.lock().map_err(|e| e.to_string())?;
        // Validate position - Windows uses -32000 for hidden windows
        let x = if settings.notes_list_x < 0 || settings.notes_list_x > 10000 {
            50
        } else {
            settings.notes_list_x
        };
        let y = if settings.notes_list_y < 0 || settings.notes_list_y > 10000 {
            50
        } else {
            settings.notes_list_y
        };
        Ok((x, y))
    }
}

// Preset fonts for tray menu
pub const PRESET_FONTS: &[(&str, &str)] = &[
    ("Maple Mono NF CN ExtraLight", "Maple Mono NF CN ExtraLight"),
    ("微软雅黑", "Microsoft YaHei"),
];

// Preset opacity levels for tray menu (percentage, label)
pub const PRESET_OPACITY: &[(u32, &str)] = &[
    (100, "100%"),
    (90, "90%"),
    (80, "80%"),
    (70, "70%"),
    (60, "60%"),
    (50, "50%"),
    (40, "40%"),
    (30, "30%"),
    (20, "20%"),
    (10, "10%"),
];

// Theme presets for tray menu (theme_id, label_zh, label_en)
pub const PRESET_THEMES: &[(&str, &str, &str)] = &[
    ("minimal", "简约风", "Minimal"),
    ("ink", "笔墨风", "Ink"),
    ("cute", "可爱风", "Cute"),
    ("artistic", "文艺风", "Artistic"),
    ("ocean", "海洋风", "Ocean"),
    ("forest", "森林风", "Forest"),
    ("sunset", "日落风", "Sunset"),
    ("lavender", "薰衣草风", "Lavender"),
    ("coffee", "咖啡风", "Coffee"),
];
