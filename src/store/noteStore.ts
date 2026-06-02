import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import { Note, HighlighterColor, ViewMode, getRandomRotation } from '../types';

interface NoteStore {
  note: Note | null;
  isEditing: boolean;
  isLoading: boolean;
  error: string | null;
  highlighterColor: HighlighterColor | null;
  rotation: number;

  loadNote: (id: string) => Promise<void>;
  setContent: (content: string) => void;
  setColor: (color: string) => void;
  setFontSize: (fontSize: number) => void;
  setSize: (width: number, height: number) => void;
  setViewMode: (viewMode: ViewMode) => void;
  setHiddenPosition: (x: number | null, y: number | null) => void;
  toggleEditing: () => void;
  setHighlighterColor: (color: HighlighterColor | null) => void;
  save: () => Promise<void>;
  clearNote: () => Promise<void>;
  deleteNote: () => Promise<void>;
  closeNote: () => Promise<void>;
}

let saveTimeout: ReturnType<typeof setTimeout> | null = null;

export const useNoteStore = create<NoteStore>((set, get) => ({
  note: null,
  isEditing: true,
  isLoading: true,
  error: null,
  highlighterColor: null,
  rotation: getRandomRotation(),

  loadNote: async (id: string) => {
    try {
      set({ isLoading: true, error: null });
      const note = await invoke<Note | null>('get_note', { id });
      if (note) {
        set({ note, isLoading: false });
      } else {
        set({ error: 'Note not found', isLoading: false });
      }
    } catch (error) {
      console.error('[InkNote] Failed to load note:', error);
      set({ error: String(error), isLoading: false });
    }
  },

  setContent: (content: string) => {
    const { note } = get();
    if (!note) return;

    set({ note: { ...note, content } });

    if (saveTimeout) {
      clearTimeout(saveTimeout);
    }
    saveTimeout = setTimeout(() => {
      get().save();
    }, 100);
  },

  setColor: (color: string) => {
    const { note } = get();
    if (!note) return;

    set({ note: { ...note, color } });
    get().save();
  },

  setFontSize: (fontSize: number) => {
    const { note } = get();
    if (!note) return;

    set({ note: { ...note, font_size: fontSize } });
    get().save();
  },

  setSize: (width: number, height: number) => {
    const { note } = get();
    if (!note) return;

    set({ note: { ...note, width, height } });

    if (saveTimeout) {
      clearTimeout(saveTimeout);
    }
    saveTimeout = setTimeout(() => {
      get().save();
    }, 300);
  },

  setViewMode: (viewMode: ViewMode) => {
    const { note } = get();
    if (!note) return;

    set({ note: { ...note, view_mode: viewMode } });
    get().save();
  },

  setHiddenPosition: (x: number | null, y: number | null) => {
    const { note } = get();
    if (!note) return;

    set({
      note: {
        ...note,
        hidden_position_x: x ?? undefined,
        hidden_position_y: y ?? undefined,
      },
    });
    get().save();
  },

  toggleEditing: () => {
    set((state) => ({ isEditing: !state.isEditing }));
  },

  setHighlighterColor: (color: HighlighterColor | null) => {
    set({ highlighterColor: color });
  },

  save: async () => {
    const { note } = get();
    if (!note) return;

    try {
      await invoke<Note>('update_note', { note });
    } catch (error) {
      console.error('[InkNote] Failed to save note:', error);
    }
  },

  clearNote: async () => {
    const { note } = get();
    if (!note) return;

    try {
      const cleared = await invoke<Note>('clear_note', { id: note.id });
      set({ note: cleared, isEditing: true });
    } catch (error) {
      console.error('[InkNote] Failed to clear note:', error);
    }
  },

  deleteNote: async () => {
    const { note } = get();
    if (!note) return;

    try {
      await invoke('delete_note', { id: note.id });
    } catch (error) {
      console.error('[InkNote] Failed to delete note:', error);
    }
  },

  closeNote: async () => {
    const { note } = get();
    if (!note) return;

    try {
      // Save before closing to ensure content is persisted
      await get().save();
      await invoke('close_note', { id: note.id });
    } catch (error) {
      console.error('[InkNote] Failed to close note:', error);
    }
  },
}));
