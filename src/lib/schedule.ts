import type { RecurrenceType, Split } from '../types/database';

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
// Mon-first display order mapping to standard JS Date.getDay() indices (0=Sun..6=Sat)
export const WEEKDAY_ORDER: Array<{ day: number; label: string }> = [
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
  { day: 0, label: 'Sun' },
];

export function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDateLocal(dateStr: string): Date {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec((dateStr ?? '').trim());
  if (!match) {
    return new Date();
  }
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  return new Date(y, m - 1, d);
}

export function parseIsoDateUtc(dateStr: string): number {
  const dt = parseIsoDateLocal(dateStr);
  return Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

/** Standard JS Date.getDay() (0=Sunday .. 6=Saturday) evaluated in the user's local timezone. */
export function getLocalDayOfWeek(dateStr: string): number {
  return parseIsoDateLocal(dateStr).getDay();
}

export function getTodayIsoDate(): string {
  return formatLocalIsoDate(new Date());
}

export function getLookbackIsoDate(daysBack: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - Math.max(0, Math.round(daysBack)));
  return formatLocalIsoDate(dt);
}

export function isRecurrenceScheduledOnDate(
  schedule: {
    recurrence_type: RecurrenceType;
    weekdays: number[] | null | undefined;
    interval_value: number;
    anchor_date: string | null | undefined;
    is_active: boolean;
  },
  dateStr: string
): boolean {
  if (!schedule.is_active) return false;

  const interval = Math.max(1, schedule.interval_value || 1);

  switch (schedule.recurrence_type) {
    case 'daily':
      return true;
    case 'weekdays': {
      const dayOfWeek = getLocalDayOfWeek(dateStr);
      return (
        Array.isArray(schedule.weekdays) &&
        schedule.weekdays.some((d) => Number(d) === dayOfWeek)
      );
    }
    case 'interval_days': {
      const targetMs = parseIsoDateUtc(dateStr);
      const anchorMs = parseIsoDateUtc(schedule.anchor_date || dateStr);
      const diffDays = Math.round((targetMs - anchorMs) / 86_400_000);
      return diffDays >= 0 && diffDays % interval === 0;
    }
    case 'interval_weeks': {
      const targetMs = parseIsoDateUtc(dateStr);
      const anchorMs = parseIsoDateUtc(schedule.anchor_date || dateStr);
      const diffDays = Math.round((targetMs - anchorMs) / 86_400_000);
      return diffDays >= 0 && diffDays % (interval * 7) === 0;
    }
    case 'fortnightly': {
      const targetMs = parseIsoDateUtc(dateStr);
      const anchorMs = parseIsoDateUtc(schedule.anchor_date || dateStr);
      const diffDays = Math.round((targetMs - anchorMs) / 86_400_000);
      return diffDays >= 0 && diffDays % (interval * 14) === 0;
    }
    case 'unscheduled':
      return false;
    default:
      return false;
  }
}

export function isSplitScheduledOnDate(
  split: Pick<
    Split,
    'recurrence_type' | 'weekdays' | 'interval_value' | 'anchor_date' | 'is_active'
  >,
  dateStr: string
): boolean {
  return isRecurrenceScheduledOnDate(split, dateStr);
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
      const normalized = split.weekdays.map((d) => Number(d));
      const ordered = WEEKDAY_ORDER.filter((w) => normalized.includes(w.day)).map(
        (w) => w.label
      );
      return ordered.length ? ordered.join(' · ') : normalized.map((d) => WEEKDAY_SHORT[d] ?? '').filter(Boolean).join(' · ');
    }
    case 'interval_days':
      return n === 1 ? 'Daily' : `Every ${n} days`;
    case 'interval_weeks':
      return n === 1 ? 'Weekly' : `Every ${n} weeks`;
    case 'fortnightly':
      return n === 1 ? 'Fortnightly' : `Every ${n} fortnights`;
    case 'unscheduled':
      return 'Anytime';
  }
}
