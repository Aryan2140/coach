import type { ThemeId } from '../types/database';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  tagline: string;
  mode: 'dark' | 'light';
  fontSummary: string;
  shapeSummary: string;
  themeColor: string;
  preview: {
    canvas: string;
    surface: string;
    ink: string;
    muted: string;
    accent: string;
    positive: string;
    danger: string;
    radiusPx: number;
    displayStyle: 'sans' | 'condensed' | 'mono' | 'serif';
  };
}

export const DEFAULT_THEME: ThemeId = 'carbon';

export const THEME_DEFINITIONS: ThemeDefinition[] = [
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
    tagline: 'Brutalist monospace HUD',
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

export function isValidThemeId(val: unknown): val is ThemeId {
  return typeof val === 'string' && VALID_THEME_SET.has(val as ThemeId);
}

export function getThemeDefinition(themeId: ThemeId | undefined | null): ThemeDefinition {
  const match = themeId ? THEME_DEFINITIONS.find((t) => t.id === themeId) : undefined;
  return match ?? THEME_DEFINITIONS[0];
}
