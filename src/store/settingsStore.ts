import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';

export type AppTheme = 'minimal' | 'ink' | 'cute' | 'artistic' | 'ocean' | 'forest' | 'sunset' | 'lavender' | 'coffee';

export interface AppSettings {
  font_family: string;
  font_size: number;
  opacity: number;
  theme: AppTheme;
  auto_hide_enabled: boolean;
  notes_list_x: number;
  notes_list_y: number;
}

interface SettingsStore {
  settings: AppSettings;
  isLoading: boolean;
  loadSettings: () => Promise<void>;
  setFontFamily: (fontFamily: string) => Promise<void>;
  setOpacity: (opacity: number) => Promise<void>;
  setTheme: (theme: AppTheme) => Promise<void>;
  setAutoHide: (enabled: boolean) => Promise<void>;
  setNotesListPosition: (x: number, y: number) => Promise<void>;
}

export const useSettingsStore = create<SettingsStore>((set) => ({
  settings: {
    font_family: 'Maple Mono NF CN ExtraLight',
    font_size: 18,
    opacity: 100,
    theme: 'minimal',
    auto_hide_enabled: false,
    notes_list_x: 50,
    notes_list_y: 50,
  },
  isLoading: true,

  loadSettings: async () => {
    try {
      const settings = await invoke<AppSettings>('get_settings');
      set({ settings, isLoading: false });
    } catch (error) {
      console.error('[InkNote] Failed to load settings:', error);
      set({ isLoading: false });
    }
  },

  setFontFamily: async (fontFamily: string) => {
    try {
      await invoke('set_font_family', { fontFamily });
      set((state) => ({
        settings: { ...state.settings, font_family: fontFamily },
      }));
    } catch (error) {
      console.error('[InkNote] Failed to set font:', error);
    }
  },

  setOpacity: async (opacity: number) => {
    try {
      await invoke('set_opacity', { opacity });
      set((state) => ({
        settings: { ...state.settings, opacity },
      }));
    } catch (error) {
      console.error('[InkNote] Failed to set opacity:', error);
    }
  },

  setTheme: async (theme: AppTheme) => {
    try {
      await invoke('set_theme', { theme });
      set((state) => ({
        settings: { ...state.settings, theme },
      }));
    } catch (error) {
      console.error('[InkNote] Failed to set theme:', error);
    }
  },

  setAutoHide: async (enabled: boolean) => {
    try {
      await invoke('set_auto_hide', { enabled });
      set((state) => ({
        settings: { ...state.settings, auto_hide_enabled: enabled },
      }));
    } catch (error) {
      console.error('[InkNote] Failed to set auto_hide:', error);
    }
  },

  setNotesListPosition: async (x: number, y: number) => {
    try {
      await invoke('set_notes_list_position', { x, y });
      set((state) => ({
        settings: { ...state.settings, notes_list_x: x, notes_list_y: y },
      }));
    } catch (error) {
      console.error('[InkNote] Failed to save window position:', error);
    }
  },
}));
