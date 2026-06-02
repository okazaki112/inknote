import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow, PhysicalPosition, availableMonitors, cursorPosition } from '@tauri-apps/api/window';
import { listen } from '@tauri-apps/api/event';
import { useTranslation } from 'react-i18next';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent,
  DragOverlay,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Note } from '../types';
import { changeLanguage, getCurrentLanguage } from '../i18n';
import { useSettingsStore } from '../store/settingsStore';

interface SortableNoteItemProps {
  note: Note;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onTogglePin: (id: string) => void;
  getPreview: (content: string) => string;
  formatDate: (timestamp: number) => string;
  t: (key: string, options?: Record<string, unknown>) => string;
  bgColor: string;
  shadowStyle: string;
  btnShadowStyle: string;
  skipAnimation?: boolean;
}

// Overlay note item - for drag overlay (no sortable, just display)
function OverlayNoteItem({
  note,
  getPreview,
  formatDate,
  t,
  bgColor,
  shadowStyle,
}: Omit<SortableNoteItemProps, 'onOpen' | 'onDelete' | 'onTogglePin' | 'btnShadowStyle'>) {
  return (
    <div
      className={`notes-list-item ${note.is_pinned ? 'pinned' : ''}`}
      style={{
        '--item-glow': `linear-gradient(90deg, ${note.color}, transparent)`,
        '--item-color': note.color,
        backgroundColor: bgColor,
        boxShadow: shadowStyle,
        cursor: 'grabbing',
      } as React.CSSProperties}
    >
      <div className="notes-list-item-drag-handle" style={{ opacity: 0.5 }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="9" cy="6" r="1.5" />
          <circle cx="15" cy="6" r="1.5" />
          <circle cx="9" cy="12" r="1.5" />
          <circle cx="15" cy="12" r="1.5" />
          <circle cx="9" cy="18" r="1.5" />
          <circle cx="15" cy="18" r="1.5" />
        </svg>
      </div>
      <div
        className={`notes-list-item-pin ${note.is_pinned ? 'pinned' : ''}`}
        style={{ backgroundColor: bgColor }}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill={note.is_pinned ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 17v5" />
          <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1h.5a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5h-9a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5H8a1 1 0 0 1 1 1z" />
        </svg>
      </div>
      <div className="notes-list-item-body">
        <div className="notes-list-item-preview">
          {getPreview(note.content)}
        </div>
        <div className="notes-list-item-date">
          {note.is_pinned && <span className="notes-list-pin-label">{t('notesList.pinned')}</span>}
          {formatDate(note.updated_at)}
        </div>
      </div>
      <div className="notes-list-item-delete" style={{ backgroundColor: bgColor }}>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </div>
    </div>
  );
}

function SortableNoteItem({
  note,
  onOpen,
  onDelete,
  onTogglePin,
  getPreview,
  formatDate,
  t,
  bgColor,
  shadowStyle,
  btnShadowStyle,
  skipAnimation = false,
}: SortableNoteItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: note.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
    zIndex: isDragging ? 1000 : 'auto',
    '--item-glow': `linear-gradient(90deg, ${note.color}, transparent)`,
    '--item-color': note.color,
    backgroundColor: bgColor,
    boxShadow: shadowStyle,
  } as React.CSSProperties;

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      className={`notes-list-item ${note.is_pinned ? 'pinned' : ''}`}
      onClick={() => onOpen(note.id)}
      initial={skipAnimation ? false : { opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -100 }}
      transition={skipAnimation ? { duration: 0 } : { duration: 0.25 }}
      whileHover={{ x: 4 }}
      layout
    >
      <div
        className="notes-list-item-drag-handle"
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
          <circle cx="9" cy="6" r="1.5" />
          <circle cx="15" cy="6" r="1.5" />
          <circle cx="9" cy="12" r="1.5" />
          <circle cx="15" cy="12" r="1.5" />
          <circle cx="9" cy="18" r="1.5" />
          <circle cx="15" cy="18" r="1.5" />
        </svg>
      </div>
      <motion.button
        className={`notes-list-item-pin ${note.is_pinned ? 'pinned' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          onTogglePin(note.id);
        }}
        title={note.is_pinned ? t('notesList.unpinNote') : t('notesList.pinNote')}
        whileHover={{ scale: 1.2 }}
        whileTap={{ scale: 0.8 }}
        style={{ backgroundColor: bgColor, boxShadow: btnShadowStyle }}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill={note.is_pinned ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 17v5" />
          <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1h.5a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5h-9a.5.5 0 0 0-.5.5v1a.5.5 0 0 0 .5.5H8a1 1 0 0 1 1 1z" />
        </svg>
      </motion.button>
      <div className="notes-list-item-body">
        <div className="notes-list-item-preview">
          {getPreview(note.content)}
        </div>
        <div className="notes-list-item-date">
          {note.is_pinned && <span className="notes-list-pin-label">{t('notesList.pinned')}</span>}
          {formatDate(note.updated_at)}
        </div>
      </div>
      <motion.button
        className="notes-list-item-delete"
        onClick={(e) => {
          e.stopPropagation();
          onDelete(note.id);
        }}
        title={t('notesList.delete')}
        whileHover={{ scale: 1.2 }}
        whileTap={{ scale: 0.8 }}
        style={{ backgroundColor: bgColor, boxShadow: btnShadowStyle }}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </motion.button>
    </motion.div>
  );
}

export function NotesList() {
  const { t } = useTranslation();
  const [notes, setNotes] = useState<Note[]>([]);
  const [search, setSearch] = useState('');
  const [currentLang, setCurrentLang] = useState<'en' | 'zh'>('en');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [skipAnimation, setSkipAnimation] = useState(false);

  const { settings, loadSettings, setNotesListPosition } = useSettingsStore();

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Load settings on mount
  useEffect(() => {
    loadSettings();
    setCurrentLang(getCurrentLanguage());
  }, [loadSettings]);

  // Listen for settings-changed event from backend
  useEffect(() => {
    const unlisten = listen<number>('settings-changed', () => {
      // Reload settings when opacity changes from tray menu
      loadSettings();
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [loadSettings]);

  // Apply theme to document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'minimal');
  }, [settings.theme]);

  // ===== Edge Auto-Hide Feature =====
  const isHiddenRef = useRef(false);
  const isShowingRef = useRef(false); // Window is showing (user interacting), pause edge detection
  const hiddenEdgeRef = useRef<'left' | 'right' | 'top' | null>(null); // Which edge the window is hidden to
  const originalPositionRef = useRef<{ x: number; y: number } | null>(null);
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoHideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null); // Auto-hide after showing
  const checkIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const minimizedPositionRef = useRef<{ x: number; y: number } | null>(null); // Position before minimize
  const cachedScreenBoundsRef = useRef<{ left: number; right: number; top: number } | null>(null);

  // Edge auto-hide logic
  useEffect(() => {
    const win = getCurrentWindow();
    const EDGE_THRESHOLD = 0; // Distance from edge to trigger hide (0 = just touching the edge)
    const VISIBLE_WIDTH = 20; // How much to leave visible when hidden horizontally (pixels)
    const VISIBLE_HEIGHT = 3; // How much to leave visible when hidden vertically (pixels)
    const SHOW_DELAY = 100; // Delay before showing (ms)
    const HIDE_DELAY = 300; // Delay before hiding (ms)
    const AUTO_HIDE_DELAY = 1000; // Auto-hide after showing if no interaction (ms)
    const CHECK_INTERVAL = 200; // Increased from 100ms to 200ms for better performance
    const SCREEN_BOUNDS_CACHE_TTL = 5000; // Cache screen bounds for 5 seconds
    let lastScreenBoundsUpdate = 0;

    // Clear auto-hide timer
    const clearAutoHideTimer = () => {
      if (autoHideTimeoutRef.current) {
        clearTimeout(autoHideTimeoutRef.current);
        autoHideTimeoutRef.current = null;
      }
    };

    // Get screen bounds with caching to avoid frequent availableMonitors() calls
    const getScreenBounds = async (forceRefresh = false) => {
      const now = Date.now();
      if (!forceRefresh && cachedScreenBoundsRef.current && (now - lastScreenBoundsUpdate) < SCREEN_BOUNDS_CACHE_TTL) {
        return cachedScreenBoundsRef.current;
      }

      const monitors = await availableMonitors();
      if (monitors.length === 0) return null;

      const monitor = monitors[0];
      const monitorSize = monitor.size;
      const monitorPosition = monitor.position;

      const bounds = {
        left: monitorPosition.x,
        right: monitorPosition.x + monitorSize.width,
        top: monitorPosition.y,
      };

      cachedScreenBoundsRef.current = bounds;
      lastScreenBoundsUpdate = now;
      return bounds;
    };

    // Hide window to edge
    const hideToEdge = async (edge: 'left' | 'right' | 'top', originalPos: { x: number; y: number }) => {
      try {
        const winSize = await win.innerSize();
        const bounds = await getScreenBounds(true); // Force refresh when hiding
        if (!bounds) return;

        // Set hidden flag BEFORE saving position to prevent onMoved from overwriting
        isHiddenRef.current = true;
        isShowingRef.current = false;

        // Save original position to settings (persistent storage)
        await setNotesListPosition(originalPos.x, originalPos.y);

        // Now move window to edge
        if (edge === 'left') {
          await win.setPosition(new PhysicalPosition(
            bounds.left - (winSize.width - VISIBLE_WIDTH),
            originalPos.y
          ));
        } else if (edge === 'right') {
          await win.setPosition(new PhysicalPosition(
            bounds.right - VISIBLE_WIDTH,
            originalPos.y
          ));
        } else if (edge === 'top') {
          await win.setPosition(new PhysicalPosition(
            originalPos.x,
            bounds.top - (winSize.height - VISIBLE_HEIGHT)
          ));
        }
      } catch (e) {
        console.error('[InkNote] Failed to hide window:', e);
        // Reset hidden flag on error
        isHiddenRef.current = false;
      }
    };

    // Start auto-hide timer (called after window is shown)
    const startAutoHideTimer = () => {
      clearAutoHideTimer();
      autoHideTimeoutRef.current = setTimeout(async () => {
        try {
          // Check if mouse is still over the window
          const cursorPos = await cursorPosition();
          const winPos = await win.outerPosition();
          const winSize = await win.innerSize();
          
          // If mouse is still over window, restart timer
          if (cursorPos.x >= winPos.x && cursorPos.x <= winPos.x + winSize.width &&
              cursorPos.y >= winPos.y && cursorPos.y <= winPos.y + winSize.height) {
            startAutoHideTimer();
            return;
          }
          
          // Check if window is still near the edge before re-hiding
          const bounds = await getScreenBounds(true);
          if (!bounds) return;
          
          const nearLeftEdge = winPos.x <= bounds.left + EDGE_THRESHOLD;
          const nearRightEdge = (winPos.x + winSize.width) >= bounds.right - EDGE_THRESHOLD;
          const nearTopEdge = winPos.y <= bounds.top + EDGE_THRESHOLD;
          
          // Only re-hide if window is still near an edge
          if (nearLeftEdge || nearRightEdge || nearTopEdge) {
            // Re-hide the window
            if (hiddenEdgeRef.current && originalPositionRef.current) {
              await hideToEdge(hiddenEdgeRef.current, originalPositionRef.current);
            }
          } else {
            // Window moved away from edge - reset state instead of hiding
            isShowingRef.current = false;
            hiddenEdgeRef.current = null;
            originalPositionRef.current = null;
          }
        } catch (e) {
          console.error('[InkNote] Failed to auto-hide window:', e);
        }
      }, AUTO_HIDE_DELAY);
    };

    // Handle user interaction - reset auto-hide timer
    const handleInteraction = () => {
      if (isShowingRef.current && autoHideTimeoutRef.current) {
        startAutoHideTimer();
      }
    };

    if (!settings.auto_hide_enabled) {
      // Clean up when disabled
      if (checkIntervalRef.current) {
        clearInterval(checkIntervalRef.current);
        checkIntervalRef.current = null;
      }
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
        hideTimeoutRef.current = null;
      }
      clearAutoHideTimer();
      // Restore window if it was hidden
      if (isHiddenRef.current && originalPositionRef.current) {
        win.setPosition(new PhysicalPosition(
          originalPositionRef.current.x,
          originalPositionRef.current.y
        )).catch(() => {});
        isHiddenRef.current = false;
        isShowingRef.current = false;
        hiddenEdgeRef.current = null;
        originalPositionRef.current = null;
      }
      // Remove interaction listeners
      window.removeEventListener('mousemove', handleInteraction);
      window.removeEventListener('mousedown', handleInteraction);
      window.removeEventListener('keydown', handleInteraction);
      return;
    }

    // Add interaction listeners
    window.addEventListener('mousemove', handleInteraction);
    window.addEventListener('mousedown', handleInteraction);
    window.addEventListener('keydown', handleInteraction);

    const checkEdgeHide = async () => {
      try {
        // Skip detection if window is showing (user interacting)
        if (isShowingRef.current) {
          return;
        }

        const position = await win.outerPosition();
        const size = await win.innerSize();
        const bounds = await getScreenBounds();
        
        if (!bounds) return;
        
        const windowRight = position.x + size.width;
        
        // Check if window is near edges
        const nearLeftEdge = position.x <= bounds.left + EDGE_THRESHOLD;
        const nearRightEdge = windowRight >= bounds.right - EDGE_THRESHOLD;
        const nearTopEdge = position.y <= bounds.top + EDGE_THRESHOLD;
        
        if (!isHiddenRef.current) {
          // Window is visible - check if should hide
          if (nearLeftEdge || nearRightEdge || nearTopEdge) {
            // Cancel auto-hide timer when moving to edge
            clearAutoHideTimer();
            
            // Start hide timer
            if (!hideTimeoutRef.current) {
              hideTimeoutRef.current = setTimeout(async () => {
                try {
                  // Re-check window position and screen bounds
                  const currentPos = await win.outerPosition();
                  const currentSize = await win.innerSize();
                  const currentBounds = await getScreenBounds(true);
                  
                  if (!currentBounds) return;
                  
                  // Store original position before hiding
                  originalPositionRef.current = { x: currentPos.x, y: currentPos.y };
                  
                  // Re-determine which edge to hide to (prioritize top, then left, then right)
                  const currentNearTop = currentPos.y <= currentBounds.top + EDGE_THRESHOLD;
                  const currentNearLeft = currentPos.x <= currentBounds.left + EDGE_THRESHOLD;
                  const currentNearRight = (currentPos.x + currentSize.width) >= currentBounds.right - EDGE_THRESHOLD;
                  
                  let hideEdge: 'left' | 'right' | 'top' | null = null;
                  if (currentNearTop) {
                    hideEdge = 'top';
                  } else if (currentNearLeft) {
                    hideEdge = 'left';
                  } else if (currentNearRight) {
                    hideEdge = 'right';
                  }
                  
                  if (hideEdge) {
                    hiddenEdgeRef.current = hideEdge;
                    await hideToEdge(hideEdge, { x: currentPos.x, y: currentPos.y });
                  }
                } catch (e) {
                  console.error('[InkNote] Failed to hide window:', e);
                }
                hideTimeoutRef.current = null;
              }, HIDE_DELAY);
            }
          } else {
            // Cancel hide timer if moved away from edge
            if (hideTimeoutRef.current) {
              clearTimeout(hideTimeoutRef.current);
              hideTimeoutRef.current = null;
            }
          }
        } else {
          // Window is hidden - check if should show
          // Get cursor position to detect if mouse is near the edge
          const cursorPos = await cursorPosition();
          
          // Check if cursor is near the hidden edge
          let shouldShow = false;
          if (hiddenEdgeRef.current === 'left') {
            // Show if cursor is near left edge (where the visible part is)
            shouldShow = cursorPos.x <= bounds.left + VISIBLE_WIDTH + 10;
          } else if (hiddenEdgeRef.current === 'right') {
            // Show if cursor is near right edge
            shouldShow = cursorPos.x >= bounds.right - VISIBLE_WIDTH - 10;
          } else if (hiddenEdgeRef.current === 'top') {
            // Show if cursor is near top edge (where the visible part is)
            shouldShow = cursorPos.y <= bounds.top + VISIBLE_HEIGHT + 10;
          }
          
          if (shouldShow) {
            // Start show timer
            if (!hideTimeoutRef.current) {
              hideTimeoutRef.current = setTimeout(async () => {
                try {
                  if (originalPositionRef.current) {
                    await win.setPosition(new PhysicalPosition(
                      originalPositionRef.current.x,
                      originalPositionRef.current.y
                    ));
                    isHiddenRef.current = false;
                    isShowingRef.current = true; // Mark as showing, pause edge detection
                    // Start auto-hide timer (3 seconds)
                    startAutoHideTimer();
                  }
                } catch (e) {
                  console.error('[InkNote] Failed to show window:', e);
                }
                hideTimeoutRef.current = null;
              }, SHOW_DELAY);
            }
          } else {
            // Cancel show timer if cursor moved away
            if (hideTimeoutRef.current) {
              clearTimeout(hideTimeoutRef.current);
              hideTimeoutRef.current = null;
            }
          }
        }
      } catch (e) {
        // Window might be closed or not available
      }
    };

    // Check every 200ms (optimized from 100ms)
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
  }, [settings.auto_hide_enabled]);

  const loadNotes = useCallback(async () => {
    try {
      const allNotes = await invoke<Note[]>('get_all_notes');
      setNotes(allNotes);
    } catch (error) {
      console.error('[InkNote] Failed to load notes:', error);
    }
  }, []);

  useEffect(() => {
    loadNotes();
    lastLoadTimeRef.current = Date.now();
  }, [loadNotes]);

  // Track if this is the initial load
  const isInitialMountRef = useRef(true);
  const lastLoadTimeRef = useRef(0);
  const MIN_RELOAD_INTERVAL = 2000; // Minimum 2 seconds between reloads

  // Refresh when window gets focus (reload both notes and settings)
  // Optimized: only reload if enough time has passed since last load
  useEffect(() => {
    const handleFocus = () => {
      // Skip reload on initial mount (data already loaded)
      if (isInitialMountRef.current) {
        isInitialMountRef.current = false;
        return;
      }

      // Skip animation on window restore for faster display
      setSkipAnimation(true);
      setTimeout(() => setSkipAnimation(false), 100);

      // Debounce: only reload if enough time has passed
      const now = Date.now();
      if (now - lastLoadTimeRef.current >= MIN_RELOAD_INTERVAL) {
        lastLoadTimeRef.current = now;
        loadNotes();
        loadSettings();
      }
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [loadNotes, loadSettings]);

  // ESC key handler: clear search if focused, otherwise close window
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const activeElement = document.activeElement;
        const isSearchFocused = activeElement?.classList.contains('notes-list-search-input');

        if (isSearchFocused && search) {
          setSearch('');
        } else {
          handleClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [search]);

  // Restore position when window is restored from minimize
  useEffect(() => {
    const win = getCurrentWindow();

    const unlisten = win.onFocusChanged(({ payload: focused }) => {
      if (focused) {
        // Reset edge-hide state when window gets focus (e.g., from tray)
        if (isHiddenRef.current) {
          isHiddenRef.current = false;
          isShowingRef.current = false;
          hiddenEdgeRef.current = null;
        }

        if (minimizedPositionRef.current) {
          // Window got focus and we have a saved position - restore it
          win.setPosition(new PhysicalPosition(
            minimizedPositionRef.current.x,
            minimizedPositionRef.current.y
          )).catch(() => {});
          minimizedPositionRef.current = null;
        }
      }
    });

    return () => {
      unlisten.then(fn => fn()).catch(() => {});
    };
  }, []);

  // Save window position when moved (with debounce)
  useEffect(() => {
    const win = getCurrentWindow();
    let moveTimeout: ReturnType<typeof setTimeout> | null = null;
    
    const unlisten = win.onMoved(() => {
      // Don't save position if window is hidden (edge auto-hide)
      if (isHiddenRef.current) return;
      
      // Debounce: save position after 500ms of no movement
      if (moveTimeout) clearTimeout(moveTimeout);
      moveTimeout = setTimeout(async () => {
        try {
          const pos = await win.outerPosition();
          await setNotesListPosition(Math.round(pos.x), Math.round(pos.y));
        } catch (e) {
          console.error('[InkNote] Failed to save window position:', e);
        }
      }, 500);
    });
    
    return () => {
      if (moveTimeout) clearTimeout(moveTimeout);
      unlisten.then(fn => fn()).catch(() => {});
    };
  }, [setNotesListPosition]);

  // Filter by search, then sort: pinned first, then by sort_order
  const filteredNotes = useMemo(() => {
    let result = notes;

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((note) => {
        const clean = note.content
          .replace(/==\{\w+\}/g, '')
          .replace(/==/g, '')
          .toLowerCase();
        return clean.includes(q);
      });
    }

    // Sort by pinned first, then by sort_order
    result.sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      return (a.sort_order ?? 0) - (b.sort_order ?? 0);
    });

    return result;
  }, [notes, search]);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  }, []);

  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    const { active, over, delta } = event;
    setActiveId(null);

    // Swipe left to delete (threshold: 80px to the left)
    const SWIPE_THRESHOLD = -80;
    if (delta.x < SWIPE_THRESHOLD) {
      const noteId = active.id as string;
      // Trigger delete confirmation
      setPendingDeleteId(noteId);
      return;
    }

    if (over && active.id !== over.id) {
      const oldIndex = filteredNotes.findIndex((note) => note.id === active.id);
      const newIndex = filteredNotes.findIndex((note) => note.id === over.id);

      const newOrder = arrayMove(filteredNotes, oldIndex, newIndex);
      
      // Update local state immediately with new sort_order values
      setNotes((prevNotes) => {
        const noteMap = new Map(prevNotes.map((n) => [n.id, n]));
        return newOrder.map((n, index) => ({
          ...noteMap.get(n.id)!,
          sort_order: index,
        }));
      });

      // Save new order to backend
      try {
        await invoke('reorder_notes', {
          noteIds: newOrder.map((n) => n.id),
        });
      } catch (error) {
        console.error('[InkNote] Failed to reorder notes:', error);
        loadNotes(); // Reload on error
      }
    }
  }, [filteredNotes, loadNotes]);

  const handleNewNote = async () => {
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
      loadNotes(); // Refresh list to show new note
    } catch (error) {
      console.error('[Pin Notes] Failed to create note:', error);
    }
  };

  const handleOpenNote = async (id: string) => {
    try {
      await invoke('open_note', { id });
    } catch (error) {
      console.error('[Pin Notes] Failed to open note:', error);
    }
  };

  const handleDeleteNote = (id: string) => {
    setPendingDeleteId(id);
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteId) return;
    try {
      await invoke('delete_note', { id: pendingDeleteId });
      loadNotes();
    } catch (error) {
      console.error('[Pin Notes] Failed to delete note:', error);
    } finally {
      setPendingDeleteId(null);
    }
  };

  const handleCancelDelete = () => {
    setPendingDeleteId(null);
  };

  const handleTogglePin = async (id: string) => {
    try {
      await invoke('toggle_pin_note', { id });
      loadNotes();
    } catch (error) {
      console.error('[Pin Notes] Failed to toggle pin:', error);
    }
  };

  const handleClearAll = () => {
    setShowClearAllConfirm(true);
  };

  const handleConfirmClearAll = async () => {
    try {
      await invoke('clear_all_notes');
      loadNotes();
    } catch (error) {
      console.error('[Pin Notes] Failed to clear all notes:', error);
    } finally {
      setShowClearAllConfirm(false);
    }
  };

  const handleCancelClearAll = () => {
    setShowClearAllConfirm(false);
  };

  const handleMinimize = async () => {
    try {
      const win = getCurrentWindow();
      // Save current position before minimize
      const pos = await win.outerPosition();
      minimizedPositionRef.current = { x: pos.x, y: pos.y };
      // Save position to backend
      await setNotesListPosition(Math.round(pos.x), Math.round(pos.y));
      // Clear all edge-hide timers
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
        hideTimeoutRef.current = null;
      }
      if (autoHideTimeoutRef.current) {
        clearTimeout(autoHideTimeoutRef.current);
        autoHideTimeoutRef.current = null;
      }
      // Reset edge-hide state
      isHiddenRef.current = false;
      isShowingRef.current = false;
      hiddenEdgeRef.current = null;
      await win.minimize();
    } catch (error) {
      console.error('[InkNote] Failed to minimize:', error);
    }
  };

  const handleClose = async () => {
    try {
      const win = getCurrentWindow();
      await win.close();
    } catch (error) {
      console.error('[Pin Notes] Failed to close:', error);
    }
  };

  const handleDrag = async (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if ((e.target as HTMLElement).closest('input')) return;
    try {
      const win = getCurrentWindow();
      await win.startDragging();
    } catch (err) {
      console.warn('Drag failed:', err);
    }
  };

  const handleLanguageChange = (lang: 'en' | 'zh') => {
    changeLanguage(lang);
    setCurrentLang(lang);
  };

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp * 1000);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (mins < 1) return t('notesList.justNow');
    if (mins < 60) return t('notesList.minutesAgo', { count: mins });
    if (hours < 24) return t('notesList.hoursAgo', { count: hours });
    if (days < 7) return t('notesList.daysAgo', { count: days });
    return date.toLocaleDateString();
  };

  const getPreview = (content: string) => {
    const firstLine = content.split('\n').find(line => line.trim() !== '');
    if (!firstLine) return t('notesList.emptyNote');
    const clean = firstLine
      .replace(/==\{\w+\}/g, '')
      .replace(/==/g, '')
      .replace(/[#*_~`]/g, '')
      .trim();
    return clean || t('notesList.emptyNote');
  };

  // Calculate background color with opacity based on theme
  const bgAlpha = (settings.opacity ?? 100) / 100;
  
  // Theme base colors
  const themeBaseColors: Record<string, string> = {
    minimal: '228, 228, 228',
    ink: '250, 245, 235',
    cute: '255, 228, 236',
    artistic: '245, 240, 230',
    ocean: '230, 245, 255',
    forest: '235, 248, 235',
    sunset: '255, 245, 235',
    lavender: '245, 240, 255',
    coffee: '245, 240, 235',
  };
  const baseColor = themeBaseColors[settings.theme || 'minimal'] || themeBaseColors.minimal;
  const bgColor = `rgba(${baseColor}, ${bgAlpha})`;
  
  // Calculate shadow colors with opacity
  const themeShadowDark: Record<string, string> = {
    minimal: '190, 190, 190',
    ink: '180, 165, 130',
    cute: '255, 180, 200',
    artistic: '200, 180, 150',
    ocean: '180, 200, 220',
    forest: '180, 200, 180',
    sunset: '220, 190, 170',
    lavender: '200, 190, 220',
    coffee: '190, 175, 155',
  };
  const themeShadowLight: Record<string, string> = {
    minimal: '255, 255, 255',
    ink: '255, 252, 245',
    cute: '255, 230, 240',
    artistic: '255, 250, 242',
    ocean: '245, 252, 255',
    forest: '250, 255, 250',
    sunset: '255, 250, 245',
    lavender: '252, 250, 255',
    coffee: '255, 252, 248',
  };
  const shadowDarkBase = themeShadowDark[settings.theme || 'minimal'] || themeShadowDark.minimal;
  const shadowLightBase = themeShadowLight[settings.theme || 'minimal'] || themeShadowLight.minimal;
  const shadowDark = `rgba(${shadowDarkBase}, ${bgAlpha})`;
  const shadowLight = `rgba(${shadowLightBase}, ${bgAlpha})`;
  const shadowStyle = `5px 5px 10px ${shadowDark}, -5px -5px 10px ${shadowLight}`;
  const shadowActiveStyle = `inset 3px 3px 6px ${shadowDark}, inset -3px -3px 6px ${shadowLight}`;
  const btnShadowStyle = `3px 3px 6px ${shadowDark}, -3px -3px 6px ${shadowLight}`;

  return (
    <div className="notes-list-window" style={{ backgroundColor: bgColor }}>
      <div className="notes-list-header" onMouseDown={handleDrag} style={{ backgroundColor: bgColor }}>
        <span className="notes-list-title">{t('notesList.title')}</span>
        <div className="notes-list-actions">
          <motion.button
            className="notes-list-clear-btn"
            onClick={handleClearAll}
            title={t('notesList.clearAll')}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            style={{ backgroundColor: bgColor, boxShadow: shadowStyle }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3,6 5,6 21,6" />
              <path d="M19,6v14a2,2,0,0,1-2,2H7a2,2,0,0,1-2-2V6m3,0V4a2,2,0,0,1,2-2h4a2,2,0,0,1,2,2v2" />
            </svg>
          </motion.button>
          <motion.button
            className="notes-list-lang-btn"
            onClick={() => handleLanguageChange(currentLang === 'zh' ? 'en' : 'zh')}
            title={t('settings.language')}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            style={{ backgroundColor: bgColor, boxShadow: shadowStyle }}
          >
            {currentLang === 'zh' ? 'EN' : '中'}
          </motion.button>
          <motion.button
            className="notes-list-add-btn"
            onClick={handleNewNote}
            title={t('notesList.newNote')}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            style={{ backgroundColor: bgColor, boxShadow: shadowStyle }}
          >
            +
          </motion.button>
          <motion.button
            className="notes-list-minimize-btn"
            onClick={handleMinimize}
            title={t('notesList.minimize')}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            style={{ backgroundColor: bgColor, boxShadow: shadowStyle }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </motion.button>
          <motion.button
            className="notes-list-close-btn"
            onClick={handleClose}
            title={t('notesList.close')}
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            style={{ backgroundColor: bgColor, boxShadow: shadowStyle }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </motion.button>
        </div>
      </div>

      <div className="notes-list-search-bar" style={{ backgroundColor: bgColor, boxShadow: shadowActiveStyle }}>
        <svg className="notes-list-search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
          <circle cx="11" cy="11" r="7" />
          <line x1="16.5" y1="16.5" x2="21" y2="21" />
        </svg>
        <input
          className="notes-list-search-input"
          type="text"
          placeholder={t('notesList.searchPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          spellCheck={false}
        />
        {search && (
          <button
            className="notes-list-search-clear"
            onClick={() => setSearch('')}
            title={t('notesList.clearSearch')}
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        )}
      </div>

      <div className="notes-list-content">
        {filteredNotes.length === 0 ? (
          <motion.div
            className="notes-list-empty"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: 'easeOut' }}
          >
            {notes.length === 0 ? (
              <>
                <div className="notes-list-empty-icon">📝</div>
                <span>{t('notesList.noNotesYet')}</span>
                <span className="notes-list-empty-hint">{t('notesList.clickToCreate')}</span>
              </>
            ) : (
              <>
                <div className="notes-list-empty-icon">🔍</div>
                <span>{t('notesList.noMatches')}</span>
                <span className="notes-list-empty-hint">{t('notesList.tryDifferent')}</span>
              </>
            )}
          </motion.div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={filteredNotes.map((n) => n.id)}
              strategy={verticalListSortingStrategy}
            >
              <AnimatePresence mode="popLayout">
                {filteredNotes.map((note) => (
                  <SortableNoteItem
                    key={note.id}
                    note={note}
                    onOpen={handleOpenNote}
                    onDelete={handleDeleteNote}
                    onTogglePin={handleTogglePin}
                    getPreview={getPreview}
                    formatDate={formatDate}
                    t={t}
                    bgColor={bgColor}
                    shadowStyle={shadowStyle}
                    btnShadowStyle={btnShadowStyle}
                    skipAnimation={skipAnimation}
                  />
                ))}
              </AnimatePresence>
            </SortableContext>
            <DragOverlay>
              {activeId ? (
                <OverlayNoteItem
                  note={filteredNotes.find((n) => n.id === activeId)!}
                  getPreview={getPreview}
                  formatDate={formatDate}
                  t={t}
                  bgColor={bgColor}
                  shadowStyle={shadowStyle}
                />
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>

      {/* Delete confirmation modal */}
      <AnimatePresence>
        {pendingDeleteId !== null && (
          <motion.div
            className="delete-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={handleCancelDelete}
          >
            <motion.div
              className="delete-modal"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="delete-modal-icon">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#b71c1c" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3,6 5,6 21,6" />
                  <path d="M19,6v14a2,2,0,0,1-2,2H7a2,2,0,0,1-2-2V6m3,0V4a2,2,0,0,1,2-2h4a2,2,0,0,1,2,2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
              </div>
              <h3 className="delete-modal-title">{t('deleteNoteModal.title')}</h3>
              <p className="delete-modal-message">{t('deleteNoteModal.message')}</p>
              <div className="delete-modal-buttons">
                <button className="delete-modal-btn cancel" onClick={handleCancelDelete}>
                  {t('deleteNoteModal.cancel')}
                </button>
                <button className="delete-modal-btn confirm" onClick={handleConfirmDelete}>
                  {t('deleteNoteModal.confirm')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clear all confirmation modal */}
      <AnimatePresence>
        {showClearAllConfirm && (
          <motion.div
            className="delete-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={handleCancelClearAll}
          >
            <motion.div
              className="delete-modal"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="delete-modal-icon">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#b71c1c" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3,6 5,6 21,6" />
                  <path d="M19,6v14a2,2,0,0,1-2,2H7a2,2,0,0,1-2-2V6m3,0V4a2,2,0,0,1,2-2h4a2,2,0,0,1,2,2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
              </div>
              <h3 className="delete-modal-title">{t('clearAllModal.title')}</h3>
              <p className="delete-modal-message">{t('clearAllModal.message')}</p>
              <div className="delete-modal-buttons">
                <button className="delete-modal-btn cancel" onClick={handleCancelClearAll}>
                  {t('clearAllModal.cancel')}
                </button>
                <button className="delete-modal-btn confirm" onClick={handleConfirmClearAll}>
                  {t('clearAllModal.confirm')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
