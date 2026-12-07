import type { ColorMode, ThemeId } from '../types/database';

export interface ThemePreviewPalette {
  canvas: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  positive: string;
  danger: string;
  radiusPx: number;
  displayStyle: 'sans' | 'condensed' | 'mono' | 'serif';
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  tagline: string;
  mode: 'adaptive' | 'dark' | 'light';
  fontSummary: string;
  shapeSummary: string;
  themeColor: string;
  darkThemeColor?: string;
  preview: ThemePreviewPalette;
  darkPreview?: ThemePreviewPalette;
}

export const DEFAULT_THEME: ThemeId = 'stone';
export const DEFAULT_COLOR_MODE: ColorMode = 'system';

export const THEME_DEFINITIONS: ThemeDefinition[] = [
  {
    id: 'stone',
    name: 'Stone & Slate',
    tagline: 'Calm warm paper and soft charcoal',
    mode: 'adaptive',
    fontSummary: 'Inter',
    shapeSummary: '14px soft',
    themeColor: '#F6F5F2',
    darkThemeColor: '#111214',
    preview: {
      canvas: '#F6F5F2',
      surface: '#FFFFFF',
      ink: '#18181B',
      muted: '#57534E',
      accent: '#1F6F5B',
      positive: '#34A88B',
      danger: '#C85A48',
      radiusPx: 14,
      displayStyle: 'sans',
    },
    darkPreview: {
      canvas: '#111214',
      surface: '#191B1E',
      ink: '#F2F2F0',
      muted: '#9CA3AF',
      accent: '#34A88B',
      positive: '#34A88B',
      danger: '#C85A48',
      radiusPx: 14,
      displayStyle: 'sans',
    },
  },
  {
    id: 'carbon',
    name: 'Carbon',
    tagline: 'Obsidian telemetry instrument',
    mode: 'dark',
    fontSummary: 'Inter + JetBrains Mono',
    shapeSummary: '16px rounded',
    themeColor: '#0A0A0C',
    preview: {
      canvas: '#0A0A0C',
      surface: '#141418',
      ink: '#F5F5F7',
      muted: '#8E8E98',
      accent: '#00E5FF',
      positive: '#B8FF3B',
      danger: '#FF5A5F',
      radiusPx: 14,
      displayStyle: 'sans',
    },
  },
  {
    id: 'iron',
    name: 'Iron Club',
    tagline: 'Heavy forged barbell energy',
    mode: 'dark',
    fontSummary: 'Barlow Condensed + IBM Plex Mono',
    shapeSummary: '8px industrial',
    themeColor: '#11100E',
    preview: {
      canvas: '#11100E',
      surface: '#1C1915',
      ink: '#F7F3EA',
      muted: '#9C9488',
      accent: '#F59E0B',
      positive: '#84CC16',
      danger: '#EF4444',
      radiusPx: 7,
      displayStyle: 'condensed',
    },
  },
  {
    id: 'chalk',
    name: 'Chalk Studio',
    tagline: 'Daylight sports science lab',
    mode: 'light',
    fontSummary: 'Space Grotesk + JetBrains Mono',
    shapeSummary: '14px crisp',
    themeColor: '#F3F4F6',
    preview: {
      canvas: '#F3F4F6',
      surface: '#FFFFFF',
      ink: '#111827',
      muted: '#6B7280',
      accent: '#0066FF',
      positive: '#059669',
      danger: '#DC2626',
      radiusPx: 12,
      displayStyle: 'sans',
    },
  },
  {
    id: 'terminal',
    name: 'Field Ops',
    tagline: 'Monospace tactical terminal',
    mode: 'dark',
    fontSummary: 'IBM Plex Mono',
    shapeSummary: '3px razor edge',
    themeColor: '#050705',
    preview: {
      canvas: '#050705',
      surface: '#0C120E',
      ink: '#DCFCE7',
      muted: '#74947F',
      accent: '#22C55E',
      positive: '#FACC15',
      danger: '#F97316',
      radiusPx: 3,
      displayStyle: 'mono',
    },
  },
  {
    id: 'editorial',
    name: 'Atelier',
    tagline: 'Warm paper training journal',
    mode: 'light',
    fontSummary: 'Newsreader Serif + Inter',
    shapeSummary: '10px bookbound',
    themeColor: '#F6F1E7',
    preview: {
      canvas: '#F6F1E7',
      surface: '#FFFDF8',
      ink: '#1F1B16',
      muted: '#72695D',
      accent: '#C2410C',
      positive: '#15803D',
      danger: '#B91C1C',
      radiusPx: 9,
      displayStyle: 'serif',
    },
  },
];

const VALID_THEME_SET = new Set<ThemeId>(THEME_DEFINITIONS.map((t) => t.id));
const VALID_COLOR_MODES = new Set<ColorMode>(['system', 'light', 'dark']);

export function isValidThemeId(val: unknown): val is ThemeId {
  return typeof val === 'string' && VALID_THEME_SET.has(val as ThemeId);
}

export function normalizeThemeId(val: unknown): ThemeId {
  if (val === 'stone_slate') return 'stone';
  return isValidThemeId(val) ? val : DEFAULT_THEME;
}

export function isValidColorMode(val: unknown): val is ColorMode {
  return typeof val === 'string' && VALID_COLOR_MODES.has(val as ColorMode);
}

export function resolveColorMode(
  mode: ColorMode | undefined | null,
  prefersDark: boolean
): 'light' | 'dark' {
  if (mode === 'light') return 'light';
  if (mode === 'dark') return 'dark';
  return prefersDark ? 'dark' : 'light';
}

export function getThemeDefinition(themeId: ThemeId | string | undefined | null): ThemeDefinition {
  const normalized = normalizeThemeId(themeId);
  const match = THEME_DEFINITIONS.find((t) => t.id === normalized);
  return match ?? THEME_DEFINITIONS[0];
}

export function getThemeMetaColor(
  def: ThemeDefinition,
  resolvedMode: 'light' | 'dark'
): string {
  if (def.mode === 'adaptive' && resolvedMode === 'dark' && def.darkThemeColor) {
    return def.darkThemeColor;
  }
  return def.themeColor;
}
