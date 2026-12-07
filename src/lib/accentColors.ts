import type { AccentColor } from '../types/database';

export const ACCENT_OPTIONS: Array<{ id: AccentColor; label: string; cssVar: string }> = [
  { id: 'cyan', label: 'Electric Cyan', cssVar: '#00bcd4' },
  { id: 'lime', label: 'Neon Lime', cssVar: '#65a30d' },
  { id: 'coral', label: 'Crimson', cssVar: '#dc2626' },
  { id: 'violet', label: 'Royal Violet', cssVar: '#7c3aed' },
  { id: 'amber', label: 'Gold', cssVar: '#eab308' },
  { id: 'rose', label: 'Hot Magenta', cssVar: '#db2777' },
  { id: 'emerald', label: 'Emerald', cssVar: '#10b981' },
  { id: 'sky', label: 'Cobalt Blue', cssVar: '#2563eb' },
  { id: 'indigo', label: 'Deep Indigo', cssVar: '#4338ca' },
  { id: 'orange', label: 'Blazing Orange', cssVar: '#f97316' },
  { id: 'teal', label: 'Turquoise', cssVar: '#14b8a6' },
  { id: 'slate', label: 'Charcoal', cssVar: '#334155' },
];

export function accentColorVar(color: AccentColor | null | undefined): string {
  return ACCENT_OPTIONS.find((c) => c.id === color)?.cssVar ?? 'var(--accent-cyan)';
}

export function nextAccentColor(color: AccentColor | null | undefined): AccentColor {
  const idx = ACCENT_OPTIONS.findIndex((c) => c.id === color);
  return ACCENT_OPTIONS[(idx + 1) % ACCENT_OPTIONS.length].id;
}
