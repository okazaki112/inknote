import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { getCurrentWindow, cursorPosition, PhysicalSize, PhysicalPosition, availableMonitors } from '@tauri-apps/api/window';
import { invoke } from '@tauri-apps/api/core';
import { useTranslation } from 'react-i18next';
import { useNoteStore } from '../store/noteStore';
import { useSettingsStore } from '../store/settingsStore';
import { NoteEditor, NoteEditorRef } from './NoteEditor';
import { MarkdownRenderer, MarkdownRendererRef } from './MarkdownRenderer';
import { ColorPicker } from './ColorPicker';
import { DeleteModal } from './DeleteModal';
import { HIGHLIGHTER_COLORS, HighlighterColor, ViewMode } from '../types';

const MIN_FONT_SIZE = 12;
const MAX_FONT_SIZE = 32;
const DEFAULT_FONT_SIZE = 18;
const LIVE_PREVIEW_WIDTH = 560; // Width for live preview mode

const HIGHLIGHTER_DISPLAY: Record<HighlighterColor, string> = {
  // Original 5 colors
  yellow: '#fff59d',
  pink: '#f8bbd9',
  green: '#a5d6a7',
  blue: '#90caf9',
  purple: '#ce93d8',
  // New 5 colors
  orange: '#ffcc80',
  red: '#ff8a80',
  teal: '#80cbc4',
  indigo: '#9fa8da',
  mint: '#b2dfdb',
};

const HIGHLIGHTER_NAMES: Record<HighlighterColor, string> = {
  yellow: 'Yellow',
  pink: 'Pink',
  green: 'Green',
  blue: 'Blue',
  purple: 'Purple',
  orange: 'Orange',
  red: 'Red',
  teal: 'Teal',
  indigo: 'Indigo',
  mint: 'Mint',
};

interface NoteWindowProps {
  noteId: string;
}

export function NoteWindow({ noteId }: NoteWindowProps) {
  const { t } = useTranslation();
  const {
    note,
    isLoading,
    rotation,
    highlighterColor,
    loadNote,
    setContent,
    setColor,
    setFontSize,
    setSize,
    setViewMode: setStoreViewMode,
    setHiddenPosition,
    setHighlighterColor,
    closeNote,
    clearNote,
  } = useNoteStore();

  const { settings, loadSettings } = useSettingsStore();

  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [viewMode, setLocalViewMode] = useState<ViewMode>('edit');
  const resizeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const maxWidthRef = useRef<number | null>(null); // Track max width - only expand, never shrink

  // Refs for sync scrolling
  const editorRef = useRef<NoteEditorRef>(null);
  const previewRef = useRef<MarkdownRendererRef>(null);
  const isSyncingScroll = useRef(false); // Prevent infinite loop

  // ===== Edge Auto-Hide Feature (Top Edge Only) =====
  const isHiddenRef = useRef(false);
  const isShowingRef = useRef(false);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoHideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cachedScreenBoundsRef = useRef<{ top: number } | null>(null);

  useEffect(() => {
    loadNote(noteId);
    loadSettings();
  }, [noteId, loadNote, loadSettings]);

  // Restore viewMode from saved note
  useEffect(() => {
    if (note?.view_mode) {
      setLocalViewMode(note.view_mode);
    }
  }, [note?.view_mode]);

  // Wrapper to update both local state and persist to store
  const setViewMode = useCallback((mode: ViewMode) => {
    setLocalViewMode(mode);
    setStoreViewMode(mode);
  }, [setStoreViewMode]);

  // Sync scroll: editor scroll → preview scroll
  const handleEditorScroll = useCallback((scrollTop: number, scrollHeight: number, clientHeight: number) => {
    if (isSyncingScroll.current) return;
    if (!previewRef.current) return;

    const previewEl = previewRef.current.getScrollElement();
    if (!previewEl) return;

    // Calculate scroll ratio
    const maxEditorScroll = scrollHeight - clientHeight;
    if (maxEditorScroll <= 0) return;

    const ratio = scrollTop / maxEditorScroll;
    const maxPreviewScroll = previewEl.scrollHeight - previewEl.clientHeight;
    const previewScrollTop = ratio * maxPreviewScroll;

    // Sync to preview
    isSyncingScroll.current = true;
    previewRef.current.setScrollTop(previewScrollTop);

    // Reset flag after a short delay
    requestAnimationFrame(() => {
      isSyncingScroll.current = false;
    });
  }, []);

  // Apply theme to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'minimal');
  }, [settings.theme]);

  // ===== Top Edge Auto-Hide Feature =====
  useEffect(() => {
    const win = getCurrentWindow();
    const EDGE_THRESHOLD = 5; // Distance from top edge to trigger hide
    const VISIBLE_HEIGHT = 4; // How much to leave visible when hidden
    const SHOW_DELAY = 100; // Delay before showing (ms)
    const HIDE_DELAY = 300; // Delay before hiding (ms)
    const AUTO_HIDE_DELAY = 2000; // Auto-hide after 2 seconds if mouse leaves
    const CHECK_INTERVAL = 200; // Check interval in ms
    const SCREEN_BOUNDS_CACHE_TTL = 5000;
    let lastScreenBoundsUpdate = 0;

    const clearAutoHideTimer = () => {
      if (autoHideTimeoutRef.current) {
        clearTimeout(autoHideTimeoutRef.current);
        autoHideTimeoutRef.current = null;
      }
    };

    const getScreenTop = async (forceRefresh = false) => {
      const now = Date.now();
      if (!forceRefresh && cachedScreenBoundsRef.current && (now - lastScreenBoundsUpdate) < SCREEN_BOUNDS_CACHE_TTL) {
        return cachedScreenBoundsRef.current.top;
      }
      const monitors = await availableMonitors();
      if (monitors.length === 0) return 0;
      const monitor = monitors[0];
      const top = monitor.position.y;
      cachedScreenBoundsRef.current = { top };
      lastScreenBoundsUpdate = now;
      return top;
    };

    const hideToTop = async (x: number, y: number) => {
      try {
        const winSize = await win.innerSize();
        const screenTop = await getScreenTop(true);

        // Save position to persistent storage before hiding
        setHiddenPosition(x, y);

        isHiddenRef.current = true;
        isShowingRef.current = false;

        await win.setPosition(new PhysicalPosition(
          x,
          screenTop - (winSize.height - VISIBLE_HEIGHT)
        ));
      } catch (e) {
        console.error('[InkNote] Failed to hide note window:', e);
        isHiddenRef.current = false;
      }
    };

    const startAutoHideTimer = () => {
      clearAutoHideTimer();
      autoHideTimeoutRef.current = setTimeout(async () => {
        try {
          const cursorPos = await cursorPosition();
          const winPos = await win.outerPosition();
          const winSize = await win.innerSize();

          // If mouse is still over window, restart timer
          if (cursorPos.x >= winPos.x && cursorPos.x <= winPos.x + winSize.width &&
              cursorPos.y >= winPos.y && cursorPos.y <= winPos.y + winSize.height) {
            startAutoHideTimer();
            return;
          }

          // Check if window is still near the top edge before re-hiding
          const screenTop = await getScreenTop(true);
          const nearTopEdge = winPos.y <= screenTop + EDGE_THRESHOLD;

          if (nearTopEdge) {
            // Re-hide the window (window is showing, not hidden)
            if (isShowingRef.current && note?.hidden_position_x != null && note?.hidden_position_y != null) {
              await hideToTop(note.hidden_position_x, note.hidden_position_y);
            }
          } else {
            // Window moved away from edge - reset state instead of hiding
            isShowingRef.current = false;
          }
        } catch (e) {
          console.error('[InkNote] Failed to auto-hide note window:', e);
        }
      }, AUTO_HIDE_DELAY);
    };

    const handleInteraction = () => {
      if (isShowingRef.current && autoHideTimeoutRef.current) {
        startAutoHideTimer();
      }
    };

    if (!settings.auto_hide_enabled) {
      if (checkIntervalRef.current) {
        clearInterval(checkIntervalRef.current);
        checkIntervalRef.current = null;
      }
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
        hideTimeoutRef.current = null;
      }
      clearAutoHideTimer();
      // Restore window if hidden
      if (isHiddenRef.current && note?.hidden_position_x != null && note?.hidden_position_y != null) {
        win.setPosition(new PhysicalPosition(
          note.hidden_position_x,
          note.hidden_position_y
        )).catch(() => {});
        isHiddenRef.current = false;
        isShowingRef.current = false;
        // Clear saved position
        setHiddenPosition(null, null);
      }
      window.removeEventListener('mousemove', handleInteraction);
      window.removeEventListener('mousedown', handleInteraction);
      window.removeEventListener('keydown', handleInteraction);
      return;
    }

    window.addEventListener('mousemove', handleInteraction);
    window.addEventListener('mousedown', handleInteraction);
    window.addEventListener('keydown', handleInteraction);

    const checkEdgeHide = async () => {
      try {
        if (isShowingRef.current) return;

        // Don't hide if window is maximized or fullscreen
        const isMaximized = await win.isMaximized();
        if (isMaximized) return;

        const position = await win.outerPosition();
        const screenTop = await getScreenTop();

        const nearTopEdge = position.y <= screenTop + EDGE_THRESHOLD;

        if (!isHiddenRef.current) {
          // Window is visible - check if should hide
          if (nearTopEdge) {
            clearAutoHideTimer();
            if (!hideTimeoutRef.current) {
              hideTimeoutRef.current = setTimeout(async () => {
                try {
                  const currentPos = await win.outerPosition();
                  const currentScreenTop = await getScreenTop(true);
                  const currentNearTop = currentPos.y <= currentScreenTop + EDGE_THRESHOLD;

                  if (currentNearTop) {
                    // Save position and hide
                    await hideToTop(currentPos.x, currentPos.y);
                  }
                } catch (e) {
                  console.error('[InkNote] Failed to hide note window:', e);
                }
                hideTimeoutRef.current = null;
              }, HIDE_DELAY);
            }
          } else {
            // Window moved away from edge - clear saved position
            if (note?.hidden_position_x != null) {
              setHiddenPosition(null, null);
            }
            if (hideTimeoutRef.current) {
              clearTimeout(hideTimeoutRef.current);
              hideTimeoutRef.current = null;
            }
          }
        } else {
          // Window is hidden - check if should show
          const cursorPos = await cursorPosition();
          const shouldShow = cursorPos.y <= screenTop + VISIBLE_HEIGHT + 15;

          if (shouldShow) {
            if (!hideTimeoutRef.current) {
              hideTimeoutRef.current = setTimeout(async () => {
                try {
                  // Restore from saved position
                  const restoreX = note?.hidden_position_x ?? position.x;
                  const restoreY = note?.hidden_position_y ?? position.y;
                  await win.setPosition(new PhysicalPosition(restoreX, restoreY));
                  isHiddenRef.current = false;
                  isShowingRef.current = true;
                  startAutoHideTimer();
                } catch (e) {
                  console.error('[InkNote] Failed to show note window:', e);
                }
                hideTimeoutRef.current = null;
              }, SHOW_DELAY);
            }
          } else {
            if (hideTimeoutRef.current) {
              clearTimeout(hideTimeoutRef.current);
              hideTimeoutRef.current = null;
            }
          }
        }
      } catch (e) {
        // Window might be closed
      }
    };

    checkIntervalRef.current = setInterval(checkEdgeHide, CHECK_INTERVAL);

    return () => {
      if (checkIntervalRef.current) {
        clearInterval(checkIntervalRef.current);
      }
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
      }
      clearAutoHideTimer();
      window.removeEventListener('mousemove', handleInteraction);
      window.removeEventListener('mousedown', handleInteraction);
      window.removeEventListener('keydown', handleInteraction);
    };
  }, [settings.auto_hide_enabled, note?.hidden_position_x, note?.hidden_position_y, setHiddenPosition]);

  // Handle mouse wheel for font size adjustment (Ctrl + Wheel)
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;

      e.preventDefault();
      const currentSize = note?.font_size || DEFAULT_FONT_SIZE;
      const delta = e.deltaY > 0 ? -1 : 1;
      const newSize = Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, currentSize + delta));

      if (newSize !== currentSize) {
        setFontSize(newSize);
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    return () => window.removeEventListener('wheel', handleWheel);
  }, [note?.font_size, setFontSize]);

  // Handle window resize
  useEffect(() => {
    const handleResize = async () => {
      try {
        const win = getCurrentWindow();
        const size = await win.innerSize();
        const width = Math.round(size.width);
        const height = Math.round(size.height);

        if (resizeTimeoutRef.current) {
          clearTimeout(resizeTimeoutRef.current);
        }
        resizeTimeoutRef.current = setTimeout(() => {
          setSize(width, height);
          resizeTimeoutRef.current = null; // Clear ref after execution
        }, 300);
      } catch (err) {
        console.warn('Failed to handle resize:', err);
      }
    };

    const unlisten = getCurrentWindow().onResized(handleResize);
    return () => {
      unlisten.then((fn) => fn());
      if (resizeTimeoutRef.current) {
        clearTimeout(resizeTimeoutRef.current);
        resizeTimeoutRef.current = null;
      }
    };
  }, [setSize]);

  // Handle viewMode change - only expand window, never shrink
  useEffect(() => {
    const adjustWindowWidth = async () => {
      try {
        const win = getCurrentWindow();
        const currentSize = await win.innerSize();
        const currentWidth = currentSize.width;

        if (viewMode === 'live') {
          // Update max width record
          maxWidthRef.current = Math.max(
            maxWidthRef.current || 0,
            LIVE_PREVIEW_WIDTH,
            currentWidth
          );
          // Expand to live preview width if not already wide enough
          if (currentWidth < LIVE_PREVIEW_WIDTH) {
            await win.setSize(new PhysicalSize(LIVE_PREVIEW_WIDTH, currentSize.height));
          }
        } else {
          // Update max width with current width if larger
          maxWidthRef.current = Math.max(
            maxWidthRef.current || 0,
            currentWidth
          );
          // Only expand to max width if current is smaller - never shrink
          if (maxWidthRef.current && currentWidth < maxWidthRef.current) {
            await win.setSize(new PhysicalSize(maxWidthRef.current, currentSize.height));
          }
        }
      } catch (err) {
        console.warn('Failed to adjust window width:', err);
      }
    };

    adjustWindowWidth();
  }, [viewMode]);

  useEffect(() => {
    const handleClickOutside = () => {
      if (showColorPicker) setShowColorPicker(false);
    };

    if (showColorPicker) {
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
  }, [showColorPicker]);

  const handleStartDrag = useCallback(async (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;

    // If window is hidden, restore it first
    if (isHiddenRef.current && note?.hidden_position_x != null && note?.hidden_position_y != null) {
      try {
        const win = getCurrentWindow();
        await win.setPosition(new PhysicalPosition(
          note.hidden_position_x,
          note.hidden_position_y
        ));
        isHiddenRef.current = false;
        isShowingRef.current = false;
        setHiddenPosition(null, null);
        // Clear auto-hide timer
        if (autoHideTimeoutRef.current) {
          clearTimeout(autoHideTimeoutRef.current);
          autoHideTimeoutRef.current = null;
        }
      } catch (err) {
        console.warn('Failed to restore hidden window:', err);
      }
    }

    // If window is in showing state, clear the saved position
    // so that when user drags it to a new position and it hides again,
    // the new position will be saved
    if (isShowingRef.current) {
      setHiddenPosition(null, null);
      isShowingRef.current = false;
      // Clear auto-hide timer
      if (autoHideTimeoutRef.current) {
        clearTimeout(autoHideTimeoutRef.current);
        autoHideTimeoutRef.current = null;
      }
    }

    setIsDragging(true);
    try {
      const win = getCurrentWindow();
      await win.startDragging();
    } catch (err) {
      console.warn('Window drag failed:', err);
    } finally {
      setIsDragging(false);
    }
  }, [note?.hidden_position_x, note?.hidden_position_y, setHiddenPosition]);

  const handleClose = useCallback(async () => {
    await closeNote();
  }, [closeNote]);

  const handleMinimize = useCallback(async () => {
    try {
      const win = getCurrentWindow();
      await win.minimize();
    } catch (err) {
      console.warn('Minimize failed:', err);
    }
  }, []);

  const handleOpenNotesList = useCallback(async () => {
    try {
      await invoke('open_notes_list');
    } catch (error) {
      console.error('[Pin Notes] Failed to open notes list:', error);
    }
  }, []);

  const handleNewNote = useCallback(async () => {
    try {
      // Get cursor position for new note placement
      const cursorPos = await cursorPosition();
      const positionX = Math.round(cursorPos.x);
      const positionY = Math.round(cursorPos.y);

      await invoke('create_note', {
        color: '#fff176',
        positionX,
        positionY,
      });
    } catch (error) {
      console.error('[Pin Notes] Failed to create note:', error);
    }
  }, []);

  const handleDeleteClick = useCallback(() => {
    setShowDeleteModal(true);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    setShowDeleteModal(false);
    await clearNote();
  }, [clearNote]);

  const handleDeleteCancel = useCallback(() => {
    setShowDeleteModal(false);
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.ctrlKey && e.key === 'w') {
      e.preventDefault();
      handleClose();
    }
    if (e.key === 'Escape' && !showDeleteModal) {
      e.preventDefault();
      handleClose();
    }
  }, [handleClose, showDeleteModal]);

  // Calculate titlebar color with opacity
  const titlebarColorWithOpacity = useMemo(() => {
    if (!note) return 'rgba(255, 249, 196, 1)';
    const opacity = (settings.opacity ?? 100) / 100;
    const darkened = darkenColor(note.color, 0.02);
    // Parse hex color
    const hex = darkened.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }, [note?.color, settings.opacity]);

  const currentFont = settings.font_family;

  // Convert hex color to rgba with opacity
  const backgroundColorWithOpacity = useMemo(() => {
    if (!note) return 'rgba(255, 249, 196, 1)';
    const opacity = (settings.opacity ?? 100) / 100;
    // Parse hex color
    const hex = note.color.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  }, [note?.color, settings.opacity]);

  if (isLoading) {
    return (
      <div className="note-window loading">
        <div className="loading-spinner" />
      </div>
    );
  }

  if (!note) {
    return (
      <div className="note-window error">
        <p>{t('noteWindow.noteNotFound')}</p>
      </div>
    );
  }

  return (
    <>
      <motion.div
        className={`note-window ${isDragging ? 'dragging' : ''}`}
        style={{
          backgroundColor: backgroundColorWithOpacity,
          '--note-rotation': `${rotation}deg`,
          '--note-font': currentFont,
          perspective: 1200,
          transformOrigin: 'center 60%',
        } as React.CSSProperties}
        initial={{ scale: 0.9, opacity: 0, rotateX: 2 }}
        animate={{
          scale: isDragging ? 1.01 : 1,
          opacity: 1,
          rotateX: 2,
          y: isDragging ? -2 : 0,
        }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        onKeyDown={handleKeyDown}
        tabIndex={-1}
      >
        <div
          className="note-titlebar"
          data-tauri-drag-region
          onMouseDown={handleStartDrag}
          style={{ backgroundColor: titlebarColorWithOpacity }}
        >
          {/* LEFT: all notes, color */}
          <div className="titlebar-left">
            <button
              className="titlebar-btn menu-btn"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenNotesList();
              }}
              title={t('noteWindow.allNotes')}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
              </svg>
            </button>
            <button
              className="titlebar-btn color-btn"
              onClick={(e) => {
                e.stopPropagation();
                setShowColorPicker(!showColorPicker);
              }}
              title={t('noteWindow.changeColor')}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4c3.1 0 5.6-2.5 5.6-5.6C23 5.8 18.1 2 12 2z" />
                <circle cx="8" cy="10" r="1.5" fill="currentColor" stroke="none" />
                <circle cx="12" cy="7" r="1.5" fill="currentColor" stroke="none" />
                <circle cx="16" cy="10" r="1.5" fill="currentColor" stroke="none" />
              </svg>
            </button>
            <AnimatePresence>
              {showColorPicker && (
                <ColorPicker
                  key="color-picker"
                  currentColor={note.color}
                  onColorChange={setColor}
                  isOpen={showColorPicker}
                  onClose={() => setShowColorPicker(false)}
                />
              )}
            </AnimatePresence>
          </div>

          {/* RIGHT: preview toggle, new note, minimize, delete, close */}
          <div className="titlebar-right">
            <button
              className={`titlebar-btn preview-btn ${viewMode !== 'edit' ? 'active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                // Cycle: edit -> preview -> live -> edit
                const nextMode: ViewMode = viewMode === 'edit' ? 'preview' : viewMode === 'preview' ? 'live' : 'edit';
                setViewMode(nextMode);
              }}
              title={
                viewMode === 'edit' ? t('noteWindow.previewMode') :
                viewMode === 'preview' ? t('noteWindow.liveMode') :
                t('noteWindow.editMode')
              }
            >
              {viewMode === 'edit' && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              )}
              {viewMode === 'preview' && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
              )}
              {viewMode === 'live' && (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <line x1="12" y1="3" x2="12" y2="21" />
                </svg>
              )}
            </button>

            <button
              className="titlebar-btn new-note-btn"
              onClick={(e) => {
                e.stopPropagation();
                handleNewNote();
              }}
              title={t('noteWindow.newNote')}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>

            <button
              className="titlebar-btn minimize-btn"
              onClick={(e) => {
                e.stopPropagation();
                handleMinimize();
              }}
              title={t('noteWindow.minimize')}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>

            <button
              className="titlebar-btn delete-btn"
              onClick={handleDeleteClick}
              title={t('noteWindow.clearNote')}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="3,6 5,6 21,6" />
                <path d="M19,6v14a2,2,0,0,1-2,2H7a2,2,0,0,1-2-2V6m3,0V4a2,2,0,0,1,2-2h4a2,2,0,0,1,2,2v2" />
              </svg>
            </button>

            <button
              className="titlebar-btn close-btn"
              onClick={handleClose}
              title={t('noteWindow.close')}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div className={`note-content ${viewMode === 'live' ? 'live-mode' : ''}`}>
          {viewMode === 'preview' ? (
            <MarkdownRenderer content={note.content} />
          ) : viewMode === 'live' ? (
            <>
              {/* Live mode: highlighter sidebar on left */}
              <div className="highlighter-sidebar left">
                {(Object.keys(HIGHLIGHTER_COLORS) as HighlighterColor[]).map((color) => (
                  <button
                    key={color}
                    className={`hl-side-dot ${highlighterColor === color ? 'active' : ''}`}
                    style={{ backgroundColor: HIGHLIGHTER_DISPLAY[color] }}
                    onClick={() => setHighlighterColor(highlighterColor === color ? null : color)}
                    title={t('noteWindow.highlighter', { color: HIGHLIGHTER_NAMES[color] })}
                  />
                ))}
              </div>
              {/* Editor in the middle */}
              <div className="live-editor">
                <NoteEditor
                  ref={editorRef}
                  content={note.content}
                  highlighterColor={highlighterColor}
                  onContentChange={setContent}
                  font={currentFont}
                  fontSize={note.font_size || DEFAULT_FONT_SIZE}
                  onScroll={handleEditorScroll}
                />
              </div>
              {/* Preview on the right */}
              <div className="live-preview">
                <MarkdownRenderer ref={previewRef} content={note.content} />
              </div>
            </>
          ) : (
            <>
              <NoteEditor
                content={note.content}
                highlighterColor={highlighterColor}
                onContentChange={setContent}
                font={currentFont}
                fontSize={note.font_size || DEFAULT_FONT_SIZE}
              />
              <div className="highlighter-sidebar">
                {(Object.keys(HIGHLIGHTER_COLORS) as HighlighterColor[]).map((color) => (
                  <button
                    key={color}
                    className={`hl-side-dot ${highlighterColor === color ? 'active' : ''}`}
                    style={{ backgroundColor: HIGHLIGHTER_DISPLAY[color] }}
                    onClick={() => setHighlighterColor(highlighterColor === color ? null : color)}
                    title={t('noteWindow.highlighter', { color: HIGHLIGHTER_NAMES[color] })}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        <div className="resize-handle" />
      </motion.div>

      <DeleteModal
        isOpen={showDeleteModal}
        onConfirm={handleDeleteConfirm}
        onCancel={handleDeleteCancel}
      />
    </>
  );
}

function darkenColor(hex: string, amount: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, (num >> 16) - Math.round(255 * amount));
  const g = Math.max(0, ((num >> 8) & 0x00FF) - Math.round(255 * amount));
  const b = Math.max(0, (num & 0x0000FF) - Math.round(255 * amount));
  return `#${(1 << 24 | r << 16 | g << 8 | b).toString(16).slice(1)}`;
}