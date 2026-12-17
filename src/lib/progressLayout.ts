export type ProgressChartId =
  | 'consistency'
  | 'strength'
  | 'correlation'
  | 'volume'
  | 'cardio';

export interface ProgressChartMeta {
  id: ProgressChartId;
  label: string;
  description: string;
}

export const PROGRESS_CHARTS_META: Record<ProgressChartId, ProgressChartMeta> = {
  consistency: {
    id: 'consistency',
    label: '4-Week Consistency',
    description: '28-day workout, cardio & macro adherence grid',
  },
  strength: {
    id: 'strength',
    label: 'Strength Progression',
    description: 'Searchable exercise e1RM & top working set trends',
  },
  correlation: {
    id: 'correlation',
    label: 'Nutrition vs Strength',
    description: 'Weekly energy or protein intake against strength index',
  },
  volume: {
    id: 'volume',
    label: 'Weekly Hard Sets',
    description: 'Working sets per muscle group this week',
  },
  cardio: {
    id: 'cardio',
    label: 'Cardio Trends',
    description: 'Weekly cardio minutes, active energy & treadmill metrics',
  },
};

export const DEFAULT_PROGRESS_CHART_ORDER: ProgressChartId[] = [
  'consistency',
  'strength',
  'correlation',
  'volume',
  'cardio',
];

export interface ProgressLayoutPreferences {
  order: ProgressChartId[];
  expanded: Record<ProgressChartId, boolean>;
}

const VALID_CHART_IDS = new Set<ProgressChartId>(DEFAULT_PROGRESS_CHART_ORDER);
const STORAGE_KEY_PREFIX = 'coach_progress_layout_v1:';
export const PROGRESS_LAYOUT_EVENT = 'coach:progress-layout-updated';

export function createDefaultProgressLayout(): ProgressLayoutPreferences {
  return {
    order: [...DEFAULT_PROGRESS_CHART_ORDER],
    expanded: {
      consistency: true,
      strength: false,
      correlation: false,
      volume: false,
      cardio: false,
    },
  };
}

export function normalizeProgressLayout(
  raw: (Partial<ProgressLayoutPreferences> & { consistencyExpanded?: boolean }) | null | undefined
): ProgressLayoutPreferences {
  const defaults = createDefaultProgressLayout();
  if (!raw || typeof raw !== 'object') return defaults;

  const seen = new Set<ProgressChartId>();
  const order: ProgressChartId[] = [];
  if (Array.isArray(raw.order)) {
    for (const id of raw.order) {
      if (VALID_CHART_IDS.has(id as ProgressChartId) && !seen.has(id as ProgressChartId)) {
        seen.add(id as ProgressChartId);
        order.push(id as ProgressChartId);
      }
    }
  }
  // Ensure 'consistency' is inserted at the top if migrating from an older saved order
  if (!seen.has('consistency')) {
    seen.add('consistency');
    order.unshift('consistency');
  }
  for (const fallbackId of DEFAULT_PROGRESS_CHART_ORDER) {
    if (!seen.has(fallbackId)) {
      order.push(fallbackId);
    }
  }

  const rawExpanded =
    raw.expanded && typeof raw.expanded === 'object'
      ? (raw.expanded as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  const consistencyExpanded =
    typeof rawExpanded.consistency === 'boolean'
      ? rawExpanded.consistency
      : typeof raw.consistencyExpanded === 'boolean'
      ? raw.consistencyExpanded
      : true;

  return {
    order,
    expanded: {
      consistency: consistencyExpanded,
      strength: Boolean(rawExpanded.strength),
      correlation: Boolean(rawExpanded.correlation),
      volume: Boolean(rawExpanded.volume),
      cardio: Boolean(rawExpanded.cardio),
    },
  };
}

export function getProgressLayoutStorageKey(userId: string): string {
  return `${STORAGE_KEY_PREFIX}${userId || 'anon'}`;
}

export function readProgressLayout(userId: string): ProgressLayoutPreferences {
  if (typeof window === 'undefined') return createDefaultProgressLayout();
  try {
    const raw = window.localStorage.getItem(getProgressLayoutStorageKey(userId));
    if (!raw) return createDefaultProgressLayout();
    return normalizeProgressLayout(
      JSON.parse(raw) as Partial<ProgressLayoutPreferences> & { consistencyExpanded?: boolean }
    );
  } catch {
    return createDefaultProgressLayout();
  }
}

export function writeProgressLayout(
  userId: string,
  layout: ProgressLayoutPreferences
): ProgressLayoutPreferences {
  const normalized = normalizeProgressLayout(layout);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        getProgressLayoutStorageKey(userId),
        JSON.stringify(normalized)
      );
      window.dispatchEvent(new CustomEvent(PROGRESS_LAYOUT_EVENT, { detail: normalized }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return normalized;
}

export function moveProgressChart(
  order: ProgressChartId[],
  index: number,
  delta: -1 | 1
): ProgressChartId[] {
  const target = index + delta;
  if (index < 0 || index >= order.length || target < 0 || target >= order.length) {
    return order;
  }
  const next = [...order];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}
