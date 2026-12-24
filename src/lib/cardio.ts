import type { CardioModality, SessionType, Split } from '../types/database';

export interface CardioModalityMeta {
  id: CardioModality;
  label: string;
  shortLabel: string;
  hasIncline: boolean;
  hasSpeed: boolean;
  hasResistance: boolean;
  hasDistance: boolean;
}

export const CARDIO_MODALITIES: CardioModalityMeta[] = [
  {
    id: 'treadmill',
    label: 'Treadmill',
    shortLabel: 'Treadmill',
    hasIncline: true,
    hasSpeed: true,
    hasResistance: false,
    hasDistance: true,
  },
  {
    id: 'stairmaster',
    label: 'StairMaster',
    shortLabel: 'Stairs',
    hasIncline: false,
    hasSpeed: false,
    hasResistance: true,
    hasDistance: false,
  },
  {
    id: 'bike',
    label: 'Stationary / Assault Bike',
    shortLabel: 'Bike',
    hasIncline: false,
    hasSpeed: true,
    hasResistance: true,
    hasDistance: true,
  },
  {
    id: 'rower',
    label: 'Rowing Machine',
    shortLabel: 'Rower',
    hasIncline: false,
    hasSpeed: false,
    hasResistance: true,
    hasDistance: true,
  },
  {
    id: 'elliptical',
    label: 'Elliptical',
    shortLabel: 'Elliptical',
    hasIncline: true,
    hasSpeed: false,
    hasResistance: true,
    hasDistance: true,
  },
  {
    id: 'outdoor',
    label: 'Outdoor Run / Walk',
    shortLabel: 'Outdoor',
    hasIncline: false,
    hasSpeed: true,
    hasResistance: false,
    hasDistance: true,
  },
];

export const VALID_CARDIO_MODALITIES: CardioModality[] = CARDIO_MODALITIES.map(
  (m) => m.id
);

export function getModalityMeta(modality: CardioModality): CardioModalityMeta {
  return (
    CARDIO_MODALITIES.find((m) => m.id === modality) ?? CARDIO_MODALITIES[0]
  );
}

const KM_PER_MILE = 1.609344;

export function kmhToMph(kmh: number): number {
  return Math.round((kmh / KM_PER_MILE) * 10) / 10;
}

export function mphToKmh(mph: number): number {
  return Math.round(mph * KM_PER_MILE * 10) / 10;
}

export function kmToMiles(km: number): number {
  return Math.round((km / KM_PER_MILE) * 100) / 100;
}

export function milesToKm(miles: number): number {
  return Math.round(miles * KM_PER_MILE * 100) / 100;
}

export interface EstimateCardioKcalInput {
  modality: CardioModality;
  durationSeconds: number;
  inclinePercent?: number | null;
  speedKmh?: number | null;
  resistanceLevel?: number | null;
  weightKg?: number;
}

export function estimateCardioKcal(input: EstimateCardioKcalInput): number {
  const durationHours = Math.max(0, input.durationSeconds) / 3600;
  if (durationHours <= 0) return 0;

  const weightKg = Math.max(30, input.weightKg ?? 75);
  let met = 6.0;

  switch (input.modality) {
    case 'treadmill': {
      const speedKmh = Math.max(1, input.speedKmh ?? 5.0);
      const speedMpm = (speedKmh * 1000) / 60;
      const grade = Math.max(0, Math.min(25, input.inclinePercent ?? 0)) / 100;
      // ACSM walking/running VO2 (ml/kg/min)
      const vo2 =
        speedKmh >= 8.0
          ? 0.2 * speedMpm + 0.9 * speedMpm * grade + 3.5
          : 0.1 * speedMpm + 1.8 * speedMpm * grade + 3.5;
      met = Math.max(2.0, vo2 / 3.5);
      break;
    }
    case 'outdoor': {
      const speedKmh = Math.max(2, input.speedKmh ?? 7.5);
      const speedMpm = (speedKmh * 1000) / 60;
      const vo2 =
        speedKmh >= 8.0
          ? 0.2 * speedMpm + 3.5
          : 0.1 * speedMpm + 3.5;
      met = Math.max(2.5, vo2 / 3.5);
      break;
    }
    case 'stairmaster': {
      const level = Math.max(1, Math.min(20, input.resistanceLevel ?? 6));
      met = 4.5 + level * 0.45;
      break;
    }
    case 'bike': {
      const res = Math.max(1, Math.min(20, input.resistanceLevel ?? 6));
      const speedKmh = input.speedKmh ?? 20;
      met = 4.0 + res * 0.35 + Math.max(0, speedKmh - 15) * 0.15;
      break;
    }
    case 'rower': {
      const res = Math.max(1, Math.min(10, input.resistanceLevel ?? 5));
      met = 5.0 + res * 0.5;
      break;
    }
    case 'elliptical': {
      const res = Math.max(1, Math.min(20, input.resistanceLevel ?? 5));
      const incline = Math.max(0, input.inclinePercent ?? 0);
      met = 4.5 + res * 0.25 + incline * 0.12;
      break;
    }
  }

  return Math.round(met * weightKg * durationHours);
}

export type CardioTimerMode = 'countdown' | 'stopwatch';

export interface CardioTimerState {
  mode: CardioTimerMode;
  targetSeconds: number;
  accumulatedMs: number;
  startedAtIso: string | null;
  running: boolean;
  modality: CardioModality;
  inclinePercent: number | null;
  speedKmh: number | null;
  distanceKm: number | null;
  resistanceLevel: number | null;
  splitId: string | null;
  notes: string;
}

export function createDefaultCardioTimerState(
  overrides?: Partial<CardioTimerState>
): CardioTimerState {
  return {
    mode: 'countdown',
    targetSeconds: 30 * 60,
    accumulatedMs: 0,
    startedAtIso: null,
    running: false,
    modality: 'treadmill',
    inclinePercent: 15,
    speedKmh: 3.5,
    distanceKm: null,
    resistanceLevel: 5,
    splitId: null,
    notes: '',
    ...overrides,
  };
}

export function computeElapsedMs(
  state: CardioTimerState,
  nowMs: number = Date.now()
): number {
  let total = Math.max(0, state.accumulatedMs);
  if (state.running && state.startedAtIso) {
    const startedMs = Date.parse(state.startedAtIso);
    if (Number.isFinite(startedMs) && nowMs > startedMs) {
      total += nowMs - startedMs;
    }
  }
  return total;
}

export function computeRemainingMs(
  state: CardioTimerState,
  nowMs: number = Date.now()
): number {
  const targetMs = Math.max(0, state.targetSeconds) * 1000;
  const elapsed = computeElapsedMs(state, nowMs);
  return Math.max(0, targetMs - elapsed);
}

export function startTimer(
  state: CardioTimerState,
  nowMs: number = Date.now()
): CardioTimerState {
  if (state.running) return state;
  return {
    ...state,
    running: true,
    startedAtIso: new Date(nowMs).toISOString(),
  };
}

export function pauseTimer(
  state: CardioTimerState,
  nowMs: number = Date.now()
): CardioTimerState {
  if (!state.running) return state;
  return {
    ...state,
    accumulatedMs: computeElapsedMs(state, nowMs),
    startedAtIso: null,
    running: false,
  };
}

export function resetTimer(state: CardioTimerState): CardioTimerState {
  return {
    ...state,
    accumulatedMs: 0,
    startedAtIso: null,
    running: false,
  };
}

export function adjustTargetSeconds(
  state: CardioTimerState,
  deltaSeconds: number
): CardioTimerState {
  const next = Math.max(5, Math.min(23 * 3600 + 59 * 60 + 59, state.targetSeconds + deltaSeconds));
  return {
    ...state,
    targetSeconds: next,
  };
}

export function formatDurationClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CARDIO_TIMER_EVENT = 'coach:cardio-timer-changed';

export function getCardioTimerStorageKey(userId: string): string {
  return `coach_cardio_timer_${userId}`;
}

export function readCardioTimerState(userId: string): CardioTimerState | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(getCardioTimerStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CardioTimerState>;
    if (!parsed || typeof parsed !== 'object') return null;
    return createDefaultCardioTimerState(parsed);
  } catch {
    return null;
  }
}

export function writeCardioTimerState(
  userId: string,
  state: CardioTimerState
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(
      getCardioTimerStorageKey(userId),
      JSON.stringify(state)
    );
    window.dispatchEvent(new Event(CARDIO_TIMER_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearCardioTimerState(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.removeItem(getCardioTimerStorageKey(userId));
    window.dispatchEvent(new Event(CARDIO_TIMER_EVENT));
  } catch {
    // Ignore
  }
}

export function isCardioFinisherActive(
  split: Split | null | undefined,
  sessionMode: SessionType
): boolean {
  if (!split || !split.cardio_enabled) return false;
  if (sessionMode === 'short' && split.short_enabled) {
    return Boolean(split.cardio_include_in_short);
  }
  return true;
}

export interface CardioPreset {
  splitId: string;
  splitName: string;
  modality: CardioModality;
  durationMinutes: number;
  inclinePercent: number | null;
  speedKmh: number | null;
  resistanceLevel: number | null;
  notes: string;
}

export function splitCardioPreset(
  split: Split,
  _sessionMode: SessionType
): CardioPreset {
  void _sessionMode;
  return {
    splitId: split.id,
    splitName: split.name,
    modality: split.cardio_modality ?? 'treadmill',
    durationMinutes: Math.max(1, split.cardio_duration_minutes ?? 15),
    inclinePercent: split.cardio_incline ?? 10,
    speedKmh: split.cardio_speed ?? 5.0,
    resistanceLevel: split.cardio_resistance ?? 5,
    notes: split.cardio_notes ?? '',
  };
}
