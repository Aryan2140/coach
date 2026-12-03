import type { RecurrenceType, Split } from '@/types/database';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
// Mon-first display order mapping to JS getUTCDay() indices (0=Sun..6=Sat)
export const WEEKDAY_ORDER: Array<{ day: number; label: string }> = [
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
  { day: 0, label: 'Sun' },
];

function parseIsoDateUtc(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLookbackIsoDate(daysBack: number): string {
  const ms = Date.now() - Math.max(0, daysBack) * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

export function isSplitScheduledOnDate(
  split: Pick<
    Split,
    'recurrence_type' | 'weekdays' | 'interval_value' | 'anchor_date' | 'is_active'
  >,
  dateStr: string
): boolean {
  if (!split.is_active) return false;

  const targetMs = parseIsoDateUtc(dateStr);
  const dayOfWeek = new Date(targetMs).getUTCDay();
  const interval = Math.max(1, split.interval_value || 1);

  switch (split.recurrence_type) {
    case 'daily':
      return true;
    case 'weekdays':
      return Array.isArray(split.weekdays) && split.weekdays.includes(dayOfWeek);
    case 'interval_days': {
      const anchorMs = parseIsoDateUtc(split.anchor_date || dateStr);
      const diffDays = Math.round((targetMs - anchorMs) / 86_400_000);
      return diffDays >= 0 && diffDays % interval === 0;
    }
    case 'interval_weeks': {
      const anchorMs = parseIsoDateUtc(split.anchor_date || dateStr);
      const diffDays = Math.round((targetMs - anchorMs) / 86_400_000);
      return diffDays >= 0 && diffDays % (interval * 7) === 0;
    }
    case 'fortnightly': {
      const anchorMs = parseIsoDateUtc(split.anchor_date || dateStr);
      const diffDays = Math.round((targetMs - anchorMs) / 86_400_000);
      return diffDays >= 0 && diffDays % (interval * 14) === 0;
    }
    default:
      return false;
  }
}

export function formatRecurrenceSummary(
  split: Pick<Split, 'recurrence_type' | 'weekdays' | 'interval_value' | 'anchor_date'>
): string {
  const n = Math.max(1, split.interval_value || 1);
  const type: RecurrenceType = split.recurrence_type;

  switch (type) {
    case 'daily':
      return 'Daily';
    case 'weekdays': {
      if (!split.weekdays?.length) return 'No days selected';
      const ordered = WEEKDAY_ORDER.filter((w) => split.weekdays.includes(w.day)).map(
        (w) => w.label
      );
      return ordered.length ? ordered.join(' · ') : split.weekdays.map((d) => WEEKDAY_SHORT[d]).join(' · ');
    }
    case 'interval_days':
      return n === 1 ? 'Daily' : `Every ${n} days`;
    case 'interval_weeks':
      return n === 1 ? 'Weekly' : `Every ${n} weeks`;
    case 'fortnightly':
      return n === 1 ? 'Fortnightly' : `Every ${n} fortnights`;
  }
}
