export type ViewMode = 'edit' | 'preview' | 'live';

export interface Note {
  id: string;
  content: string;
  color: string;
  position_x: number;
  position_y: number;
  width: number;
  height: number;
  created_at: number;
  updated_at: number;
  is_visible: boolean;
  is_pinned: boolean;
  font_size?: number;
  sort_order?: number;
  view_mode?: ViewMode;
  // Position before hiding (for edge auto-hide feature)
  hidden_position_x?: number;
  hidden_position_y?: number;
}

// Sticky note colors — 12 distinct pastels + neutrals
// Optimized: brightness 59-100%, saturation 0-100%, evenly spread hues
export const NOTE_COLORS = {
  // Neutral tones (light colors)
  white: '#ffffff',       // 纯白 - 干净简约
  silver: '#f5f5f5',      // 银灰 - 浅灰中性
  // Warm spectrum (yellow → orange → pink)
  lemon: '#fff176',       // 柠檬黄 - 明亮活力
  peach: '#ffb74d',       // 蜜桃橙 - 温暖甜美
  coral: '#ff8a65',       // 珊瑚橙 - 温暖活泼
  rose: '#f06292',        // 玫瑰粉 - 浪漫温柔
  // Cool spectrum (purple → blue → green)
  lavender: '#ba68c8',    // 薰衣草 - 优雅梦幻
  sky: '#64b5f6',         // 天空蓝 - 清新宁静
  aqua: '#4dd0e1',        // 水青色 - 清澈透明
  mint: '#81c784',        // 薄荷绿 - 清新自然
  cream: '#ffcc80',       // 奶油色 - 温暖中性
  sage: '#aed581',        // 鼠尾草 - 自然柔和
} as const;

export type NoteColor = keyof typeof NOTE_COLORS;

// Highlighter colors - soft and cute (10 colors)
export const HIGHLIGHTER_COLORS = {
  // Original 5 colors
  yellow: 'rgba(255, 245, 157, 0.6)',
  pink: 'rgba(248, 187, 208, 0.5)',
  green: 'rgba(165, 214, 167, 0.5)',
  blue: 'rgba(144, 202, 249, 0.5)',
  purple: 'rgba(206, 147, 216, 0.5)',
  // New 5 colors
  orange: 'rgba(255, 204, 128, 0.5)',
  red: 'rgba(255, 138, 128, 0.45)',
  teal: 'rgba(128, 203, 196, 0.5)',
  indigo: 'rgba(159, 168, 218, 0.5)',
  mint: 'rgba(178, 223, 219, 0.5)',
} as const;

export type HighlighterColor = keyof typeof HIGHLIGHTER_COLORS;

// Available fonts for notes
export const NOTE_FONTS = [
  { name: 'Handwriting', value: "'Caveat', 'Patrick Hand', cursive" },
  { name: 'Clean', value: "'Segoe UI', system-ui, sans-serif" },
  { name: 'Mono', value: "'Cascadia Code', 'Fira Code', monospace" },
] as const;

// Generate a slight random rotation for natural sticky note feel
export function getRandomRotation(): number {
  // Returns a value between -2 and 2 degrees
  return (Math.random() - 0.5) * 4;
}
