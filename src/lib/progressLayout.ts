export type ProgressChartTab = 'training' | 'body';

export type ProgressChartId =
  | 'consistency'
  | 'bodyweight_tdee'
  | 'strength'
  | 'prs'
  | 'overload_velocity'
  | 'hypertrophy_volume'
  | 'volume'
  | 'muscle_balance'
  | 'rep_zones'
  | 'macro_adherence'
  | 'correlation'
  | 'cardio';

export interface ProgressChartMeta {
  id: ProgressChartId;
  tab: ProgressChartTab;
  label: string;
  description: string;
}

export const PROGRESS_CHARTS_META: Record<ProgressChartId, ProgressChartMeta> = {
  consistency: {
    id: 'consistency',
    tab: 'training',
    label: '4-Week Consistency',
    description: '28-day workout, cardio & macro adherence grid',
  },
  strength: {
    id: 'strength',
    tab: 'training',
    label: 'Strength Progression',
    description: 'Searchable exercise e1RM & top working set trends',
  },
  prs: {
    id: 'prs',
    tab: 'training',
    label: 'Personal Records',
    description: 'All-time e1RM & heaviest working sets with recent PR badges',
  },
  overload_velocity: {
    id: 'overload_velocity',
    tab: 'training',
    label: 'Overload & Fatigue Index',
    description: 'Progressing vs stalling lifts to spot momentum or deload signals',
  },
  hypertrophy_volume: {
    id: 'hypertrophy_volume',
    tab: 'training',
    label: 'Volume Landmarks (MEV/MRV)',
    description: 'Weekly direct + fractional sets vs hypertrophy growth zones',
  },
  volume: {
    id: 'volume',
    tab: 'training',
    label: 'Weekly Hard Sets',
    description: 'Working sets per muscle group this week',
  },
  muscle_balance: {
    id: 'muscle_balance',
    tab: 'training',
    label: 'Limb Balance',
    description: 'Structural volume ratios for symmetry & injury prevention',
  },
  rep_zones: {
    id: 'rep_zones',
    tab: 'training',
    label: 'Rep Ranges',
    description: 'Working set distribution across 1–5, 6–12, and 13+ rep ranges',
  },
  bodyweight_tdee: {
    id: 'bodyweight_tdee',
    tab: 'body',
    label: 'Bodyweight & Adaptive TDEE',
    description: '7-day smoothed scale trend & real maintenance calorie estimate',
  },
  macro_adherence: {
    id: 'macro_adherence',
    tab: 'body',
    label: 'Macro & Protein Adherence',
    description: 'Average intake, protein g/kg bodyweight & daily target hit rate',
  },
  correlation: {
    id: 'correlation',
    tab: 'body',
    label: 'Nutrition vs Strength',
    description: 'Weekly energy or protein intake against strength index',
  },
  cardio: {
    id: 'cardio',
    tab: 'body',
    label: 'Cardio Trends',
    description: 'Weekly cardio minutes, active energy & treadmill metrics',
  },
};

export const DEFAULT_PROGRESS_CHART_ORDER: ProgressChartId[] = [
  'consistency',
  'strength',
  'prs',
  'overload_velocity',
  'hypertrophy_volume',
  'volume',
  'muscle_balance',
  'rep_zones',
  'bodyweight_tdee',
  'macro_adherence',
  'correlation',
  'cardio',
];

export interface ProgressLayoutPreferences {
  order: ProgressChartId[];
  expanded: Record<ProgressChartId, boolean>;
  hidden: Record<ProgressChartId, boolean>;
}

const VALID_CHART_IDS = new Set<ProgressChartId>(DEFAULT_PROGRESS_CHART_ORDER);
const STORAGE_KEY_PREFIX = 'coach_progress_layout_v1:';
export const PROGRESS_LAYOUT_EVENT = 'coach:progress-layout-updated';

export function createDefaultProgressLayout(): ProgressLayoutPreferences {
  return {
    order: [...DEFAULT_PROGRESS_CHART_ORDER],
    expanded: {
      consistency: true,
      bodyweight_tdee: false,
      strength: false,
      prs: false,
      overload_velocity: false,
      hypertrophy_volume: false,
      volume: false,
      muscle_balance: false,
      rep_zones: false,
      macro_adherence: false,
      correlation: false,
      cardio: false,
    },
    hidden: {
      consistency: false,
      bodyweight_tdee: false,
      strength: false,
      prs: false,
      overload_velocity: false,
      hypertrophy_volume: false,
      volume: false,
      muscle_balance: false,
      rep_zones: false,
      macro_adherence: false,
      correlation: false,
      cardio: false,
    },
  };
}

export function normalizeProgressLayout(
  raw:
    | (Partial<Omit<ProgressLayoutPreferences, 'expanded' | 'hidden'>> & {
        expanded?: Partial<Record<ProgressChartId, boolean>>;
        hidden?: Partial<Record<ProgressChartId, boolean>>;
        consistencyExpanded?: boolean;
      })
    | null
    | undefined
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

  const rawHidden =
    raw.hidden && typeof raw.hidden === 'object'
      ? (raw.hidden as Record<string, unknown>)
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
      bodyweight_tdee: Boolean(rawExpanded.bodyweight_tdee),
      strength: Boolean(rawExpanded.strength),
      prs: Boolean(rawExpanded.prs),
      overload_velocity: Boolean(rawExpanded.overload_velocity),
      hypertrophy_volume: Boolean(rawExpanded.hypertrophy_volume),
      volume: Boolean(rawExpanded.volume),
      muscle_balance: Boolean(rawExpanded.muscle_balance),
      rep_zones: Boolean(rawExpanded.rep_zones),
      macro_adherence: Boolean(rawExpanded.macro_adherence),
      correlation: Boolean(rawExpanded.correlation),
      cardio: Boolean(rawExpanded.cardio),
    },
    hidden: {
      consistency: Boolean(rawHidden.consistency),
      bodyweight_tdee: Boolean(rawHidden.bodyweight_tdee),
      strength: Boolean(rawHidden.strength),
      prs: Boolean(rawHidden.prs),
      overload_velocity: Boolean(rawHidden.overload_velocity),
      hypertrophy_volume: Boolean(rawHidden.hypertrophy_volume),
      volume: Boolean(rawHidden.volume),
      muscle_balance: Boolean(rawHidden.muscle_balance),
      rep_zones: Boolean(rawHidden.rep_zones),
      macro_adherence: Boolean(rawHidden.macro_adherence),
      correlation: Boolean(rawHidden.correlation),
      cardio: Boolean(rawHidden.cardio),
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
