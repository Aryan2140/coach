import type { AccentColor } from '../types/database';

export const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; cssVar: string }> = [
  { id: 'cyan', label: 'Primary', cssVar: 'var(--accent-cyan)' },
  { id: 'lime', label: 'Positive', cssVar: 'var(--accent-lime)' },
  { id: 'coral', label: 'Coral', cssVar: 'var(--accent-coral)' },
  { id: 'violet', label: 'Violet', cssVar: 'var(--accent-violet)' },
];

export function accentColorVar(color: AccentColor | null | undefined): string {
  return ACCENT_OPTIONS.find((c) => c.id === color)?.cssVar ?? 'var(--accent-cyan)';
}

export function nextAccentColor(color: AccentColor | null | undefined): AccentColor {
  const idx = ACCENT_OPTIONS.findIndex((c) => c.id === color);
  return ACCENT_OPTIONS[(idx + 1) % ACCENT_OPTIONS.length].id;
}
