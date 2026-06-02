import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { NoteWindow } from './components/NoteWindow';
import { NotesList } from './components/NotesList';
import './styles/notes.css';

function App() {
  const [noteId, setNoteId] = useState<string | null>(null);
  const [view, setView] = useState<'note' | 'list'>('note');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);

    const viewParam = params.get('view');
    if (viewParam === 'list') {
      setView('list');
      return;
    }

    const id = params.get('noteId');
    if (id) {
      setNoteId(id);
    }
  }, []);

  // Show window after component is mounted and ready
  useEffect(() => {
    const showWindow = async () => {
      try {
        const window = getCurrentWindow();
        const label = window.label;
        // Small delay to ensure CSS is applied
        await new Promise(resolve => setTimeout(resolve, 50));
        await invoke('show_window', { windowLabel: label });
      } catch (error) {
        console.error('[InkNote] Failed to show window:', error);
      }
    };
    showWindow();
  }, []);

  if (view === 'list') {
    return <NotesList />;
  }

  if (!noteId) {
    return (
      <div className="note-window loading" style={{ backgroundColor: '#fff176' }}>
        <div className="loading-spinner" />
      </div>
    );
  }

  return <NoteWindow noteId={noteId} />;
}

export default App;
