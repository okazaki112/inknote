use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

/// View mode for note display - must match frontend types.ts
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
pub enum ViewMode {
    #[serde(rename = "edit")]
    #[default]
    Edit,
    #[serde(rename = "preview")]
    Preview,
    #[serde(rename = "live")]
    Live,
}

impl ViewMode {
    pub fn as_str(&self) -> &'static str {
        match self {
            ViewMode::Edit => "edit",
            ViewMode::Preview => "preview",
            ViewMode::Live => "live",
        }
    }

    pub fn from_str(s: &str) -> Self {
        match s {
            "preview" => ViewMode::Preview,
            "live" => ViewMode::Live,
            _ => ViewMode::Edit,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Note {
    pub id: String,
    pub content: String,
    pub color: String,
    pub position_x: i32,
    pub position_y: i32,
    pub width: u32,
    pub height: u32,
    pub created_at: i64,
    pub updated_at: i64,
    pub is_visible: bool,
    #[serde(default)]
    pub is_pinned: bool,
    #[serde(default = "default_font_size")]
    pub font_size: u32,
    #[serde(default)]
    pub sort_order: i32,
    #[serde(default)]
    pub view_mode: ViewMode,
    // Position before hiding (for edge auto-hide feature)
    #[serde(default)]
    pub hidden_position_x: Option<i32>,
    #[serde(default)]
    pub hidden_position_y: Option<i32>,
}

fn default_view_mode() -> ViewMode {
    ViewMode::Edit
}

fn default_font_size() -> u32 {
    18
}

impl Note {
    pub fn new(id: String, color: String, position_x: i32, position_y: i32, sort_order: i32) -> Self {
        let now = chrono::Utc::now().timestamp();
        Self {
            id,
            content: String::new(),
            color,
            position_x,
            position_y,
            width: 280,
            height: 320,
            created_at: now,
            updated_at: now,
            is_visible: true,
            is_pinned: false,
            font_size: 18,
            sort_order,
            view_mode: ViewMode::Edit,
            hidden_position_x: None,
            hidden_position_y: None,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct NotesData {
    pub notes: Vec<Note>,
}

pub struct NotesStorage {
    pub data: Mutex<NotesData>,
    pub file_path: PathBuf,
}

impl NotesStorage {
    pub fn new() -> Self {
        let file_path = Self::get_storage_path();
        let data = Self::load_from_file(&file_path);
        
        Self {
            data: Mutex::new(data),
            file_path,
        }
    }

    fn get_storage_path() -> PathBuf {
        // Store data in the same directory as the executable (portable mode)
        std::env::current_exe()
            .ok()
            .and_then(|exe| exe.parent().map(|p| p.to_path_buf()))
            .unwrap_or_else(|| PathBuf::from("."))
            .join("notes.json")
    }

    fn load_from_file(path: &PathBuf) -> NotesData {
        if path.exists() {
            match fs::read_to_string(path) {
                Ok(content) => {
                    serde_json::from_str(&content).unwrap_or_default()
                }
                Err(_) => NotesData::default(),
            }
        } else {
            NotesData::default()
        }
    }

    pub fn save(&self) -> Result<(), String> {
        let data = self.data.lock().map_err(|e| e.to_string())?;
        let json = serde_json::to_string_pretty(&*data).map_err(|e| e.to_string())?;
        fs::write(&self.file_path, json).map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn create_note(&self, note: Note) -> Result<Note, String> {
        let mut data = self.data.lock().map_err(|e| e.to_string())?;
        data.notes.push(note.clone());
        drop(data);
        self.save()?;
        Ok(note)
    }

    pub fn create_note_with_auto_order(&self, id: String, color: String, position_x: i32, position_y: i32) -> Result<Note, String> {
        let mut data = self.data.lock().map_err(|e| e.to_string())?;
        
        // Find max sort_order and add 1
        let max_order = data.notes.iter().map(|n| n.sort_order).max().unwrap_or(-1);
        let sort_order = max_order + 1;
        
        let note = Note::new(id, color, position_x, position_y, sort_order);
        data.notes.push(note.clone());
        drop(data);
        self.save()?;
        Ok(note)
    }

    pub fn reorder_notes(&self, note_ids: Vec<String>) -> Result<(), String> {
        let mut data = self.data.lock().map_err(|e| e.to_string())?;
        
        for (index, id) in note_ids.iter().enumerate() {
            if let Some(note) = data.notes.iter_mut().find(|n| n.id == *id) {
                note.sort_order = index as i32;
            }
        }
        
        drop(data);
        self.save()?;
        Ok(())
    }

    pub fn update_note(&self, updated_note: Note) -> Result<Note, String> {
        let mut data = self.data.lock().map_err(|e| e.to_string())?;
        if let Some(note) = data.notes.iter_mut().find(|n| n.id == updated_note.id) {
            *note = updated_note.clone();
        }
        drop(data);
        self.save()?;
        Ok(updated_note)
    }

    pub fn delete_note(&self, id: &str) -> Result<(), String> {
        let mut data = self.data.lock().map_err(|e| e.to_string())?;
        data.notes.retain(|n| n.id != id);
        drop(data);
        self.save()?;
        Ok(())
    }

    pub fn clear_all(&self) -> Result<(), String> {
        let mut data = self.data.lock().map_err(|e| e.to_string())?;
        data.notes.clear();
        drop(data);
        self.save()?;
        Ok(())
    }

    pub fn get_all_notes(&self) -> Result<Vec<Note>, String> {
        let data = self.data.lock().map_err(|e| e.to_string())?;
        Ok(data.notes.clone())
    }

    pub fn get_note(&self, id: &str) -> Result<Option<Note>, String> {
        let data = self.data.lock().map_err(|e| e.to_string())?;
        Ok(data.notes.iter().find(|n| n.id == id).cloned())
    }
}
