import type { AccentColor } from '../types/database';

export const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; cssVar: string }> = [
  { id: 'cyan', label: 'Primary', cssVar: 'var(--accent-cyan)' },
  { id: 'lime', label: 'Sage', cssVar: 'var(--accent-lime)' },
  { id: 'coral', label: 'Coral', cssVar: 'var(--accent-coral)' },
  { id: 'violet', label: 'Violet', cssVar: 'var(--accent-violet)' },
  { id: 'amber', label: 'Amber', cssVar: '#d97706' },
  { id: 'rose', label: 'Rose', cssVar: '#e11d48' },
  { id: 'emerald', label: 'Emerald', cssVar: '#059669' },
  { id: 'sky', label: 'Sky', cssVar: '#0284c7' },
  { id: 'indigo', label: 'Indigo', cssVar: '#4f46e5' },
  { id: 'orange', label: 'Orange', cssVar: '#ea580c' },
  { id: 'teal', label: 'Teal', cssVar: '#0d9488' },
  { id: 'slate', label: 'Slate', cssVar: '#64748b' },
];

export function accentColorVar(color: AccentColor | null | undefined): string {
  return ACCENT_OPTIONS.find((c) => c.id === color)?.cssVar ?? 'var(--accent-cyan)';
}

export function nextAccentColor(color: AccentColor | null | undefined): AccentColor {
  const idx = ACCENT_OPTIONS.findIndex((c) => c.id === color);
  return ACCENT_OPTIONS[(idx + 1) % ACCENT_OPTIONS.length].id;
}
