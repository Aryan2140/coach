export type HomeWidgetId =
  | 'today_split'
  | 'friends'
  | 'next_meal'
  | 'macro_progress'
  | 'remaining_macros';

export interface HomeWidgetMeta {
  id: HomeWidgetId;
  label: string;
  description: string;
  fullWidthOnDesktop?: boolean;
}

export const HOME_WIDGETS_META: Record<HomeWidgetId, HomeWidgetMeta> = {
  today_split: {
    id: 'today_split',
    label: "Today's Split",
    description: 'Scheduled split, Regular/Short toggle, and Coach Focus',
  },
  friends: {
    id: 'friends',
    label: 'Friends',
    description: 'Short competitive updates when friends finish workouts or hit PRs',
    fullWidthOnDesktop: true,
  },
  next_meal: {
    id: 'next_meal',
    label: 'Next Meal',
    description: 'Upcoming scheduled meal and ingredient list (Meal Plan mode)',
  },
  macro_progress: {
    id: 'macro_progress',
    label: 'Macro Progress',
    description: 'Daily energy, protein, carbs, and fat progress rings',
  },
  remaining_macros: {
    id: 'remaining_macros',
    label: 'Remaining Macros',
    description: 'Quick remaining calories and macros left for today',
    fullWidthOnDesktop: true,
  },
};

export const DEFAULT_HOME_WIDGET_ORDER: HomeWidgetId[] = [
  'today_split',
  'friends',
  'next_meal',
  'macro_progress',
  'remaining_macros',
];

export interface HomeLayoutPreferences {
  order: HomeWidgetId[];
  hidden: Record<HomeWidgetId, boolean>;
}

const VALID_WIDGET_IDS = new Set<HomeWidgetId>(DEFAULT_HOME_WIDGET_ORDER);
const STORAGE_KEY_PREFIX = 'coach_home_layout_v1:';
export const HOME_LAYOUT_EVENT = 'coach:home-layout-updated';

export function createDefaultHomeLayout(): HomeLayoutPreferences {
  return {
    order: [...DEFAULT_HOME_WIDGET_ORDER],
    hidden: {
      today_split: false,
      friends: false,
      next_meal: false,
      macro_progress: false,
      remaining_macros: false,
    },
  };
}

export function normalizeHomeLayout(
  raw:
    | (Partial<Omit<HomeLayoutPreferences, 'hidden'>> & {
        hidden?: Partial<Record<HomeWidgetId, boolean>>;
      })
    | null
    | undefined
): HomeLayoutPreferences {
  const defaults = createDefaultHomeLayout();
  if (!raw || typeof raw !== 'object') return defaults;

  const seen = new Set<HomeWidgetId>();
  const order: HomeWidgetId[] = [];
  if (Array.isArray(raw.order)) {
    for (const id of raw.order) {
      if (VALID_WIDGET_IDS.has(id as HomeWidgetId) && !seen.has(id as HomeWidgetId)) {
        seen.add(id as HomeWidgetId);
        order.push(id as HomeWidgetId);
      }
    }
  }
  for (const fallbackId of DEFAULT_HOME_WIDGET_ORDER) {
    if (!seen.has(fallbackId)) {
      order.push(fallbackId);
    }
  }

  const rawHidden =
    raw.hidden && typeof raw.hidden === 'object'
      ? (raw.hidden as Record<string, unknown>)
      : ({} as Record<string, unknown>);

  return {
    order,
    hidden: {
      today_split: Boolean(rawHidden.today_split),
      friends: Boolean(rawHidden.friends),
      next_meal: Boolean(rawHidden.next_meal),
      macro_progress: Boolean(rawHidden.macro_progress),
      remaining_macros: Boolean(rawHidden.remaining_macros),
    },
  };
}

export function getHomeLayoutStorageKey(userId: string): string {
  return `${STORAGE_KEY_PREFIX}${userId || 'anon'}`;
}

export function readHomeLayout(userId: string): HomeLayoutPreferences {
  if (typeof window === 'undefined') return createDefaultHomeLayout();
  try {
    const raw = window.localStorage.getItem(getHomeLayoutStorageKey(userId));
    if (!raw) return createDefaultHomeLayout();
    return normalizeHomeLayout(
      JSON.parse(raw) as Partial<HomeLayoutPreferences>
    );
  } catch {
    return createDefaultHomeLayout();
  }
}

export function writeHomeLayout(
  userId: string,
  layout: HomeLayoutPreferences
): HomeLayoutPreferences {
  const normalized = normalizeHomeLayout(layout);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        getHomeLayoutStorageKey(userId),
        JSON.stringify(normalized)
      );
      window.dispatchEvent(new CustomEvent(HOME_LAYOUT_EVENT, { detail: normalized }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return normalized;
}

export function resetHomeLayout(userId: string): HomeLayoutPreferences {
  return writeHomeLayout(userId, createDefaultHomeLayout());
}

export function moveHomeWidget(
  order: HomeWidgetId[],
  index: number,
  delta: -1 | 1
): HomeWidgetId[] {
  const target = index + delta;
  if (index < 0 || index >= order.length || target < 0 || target >= order.length) {
    return order;
  }
  const next = [...order];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}
