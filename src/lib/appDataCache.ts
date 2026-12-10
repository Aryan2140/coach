import type { AppDataSnapshot } from './appDataTypes';
import type { Exercise, Profile, UserPreferences } from '../types/database';

const APP_CACHE_PREFIX = 'coach_app_cache_v1:';
const STATIC_EXERCISES_CACHE_KEY = 'coach_static_exercises_v1';
export const STATIC_EXERCISES_TTL_MS = 24 * 60 * 60 * 1000;

export interface CachedAppSession {
  profile: Profile | null;
  preferences: UserPreferences | null;
  data: AppDataSnapshot;
  cachedAt: number;
}

interface StaticExercisesCachePayload {
  version: number;
  cachedAt: number;
  exercises: Exercise[];
}

const STATIC_EXERCISES_SCHEMA_VERSION = 1;

const memoryCacheByUser = new Map<string, CachedAppSession | null>();
const inFlightFetchByUser = new Map<string, Promise<CachedAppSession | null>>();
let memoryStaticExercises: StaticExercisesCachePayload | null | undefined;

export function isStaticSystemExercise(ex: Pick<Exercise, 'is_custom' | 'user_id'>): boolean {
  return !ex.is_custom && !ex.user_id;
}

export function readStaticExercisesCache(
  nowMs: number = Date.now()
): Exercise[] | null {
  if (typeof window === 'undefined') return null;

  if (memoryStaticExercises !== undefined) {
    if (
      memoryStaticExercises &&
      nowMs - memoryStaticExercises.cachedAt <= STATIC_EXERCISES_TTL_MS
    ) {
      return memoryStaticExercises.exercises;
    }
    if (memoryStaticExercises === null) return null;
  }

  try {
    const raw = window.localStorage.getItem(STATIC_EXERCISES_CACHE_KEY);
    if (!raw) {
      memoryStaticExercises = null;
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StaticExercisesCachePayload>;
    if (
      !parsed ||
      parsed.version !== STATIC_EXERCISES_SCHEMA_VERSION ||
      typeof parsed.cachedAt !== 'number' ||
      !Array.isArray(parsed.exercises) ||
      parsed.exercises.length === 0 ||
      nowMs - parsed.cachedAt > STATIC_EXERCISES_TTL_MS
    ) {
      memoryStaticExercises = null;
      return null;
    }
    memoryStaticExercises = {
      version: STATIC_EXERCISES_SCHEMA_VERSION,
      cachedAt: parsed.cachedAt,
      exercises: parsed.exercises,
    };
    return memoryStaticExercises.exercises;
  } catch {
    return null;
  }
}

export function writeStaticExercisesCache(exercises: Exercise[]): void {
  if (typeof window === 'undefined') return;
  const systemOnly = exercises.filter(isStaticSystemExercise);
  if (systemOnly.length === 0) return;

  const payload: StaticExercisesCachePayload = {
    version: STATIC_EXERCISES_SCHEMA_VERSION,
    cachedAt: Date.now(),
    exercises: systemOnly,
  };
  memoryStaticExercises = payload;
  try {
    window.localStorage.setItem(STATIC_EXERCISES_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function mergeExercises(primary: Exercise[], secondary: Exercise[]): Exercise[] {
  if (secondary.length === 0) return primary;
  if (primary.length === 0) return secondary;
  const byId = new Map<string, Exercise>();
  for (const ex of secondary) byId.set(ex.id, ex);
  for (const ex of primary) byId.set(ex.id, ex);
  return Array.from(byId.values()).sort(
    (a, b) =>
      a.primary_muscle.localeCompare(b.primary_muscle) || a.name.localeCompare(b.name)
  );
}

export function getAppCacheStorageKey(userId: string): string {
  return `${APP_CACHE_PREFIX}${userId}`;
}

export function readAppDataCache(userId: string): CachedAppSession | null {
  if (!userId || typeof window === 'undefined') return null;

  if (memoryCacheByUser.has(userId)) {
    return memoryCacheByUser.get(userId) ?? null;
  }

  try {
    const raw = window.localStorage.getItem(getAppCacheStorageKey(userId));
    if (!raw) {
      memoryCacheByUser.set(userId, null);
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<CachedAppSession>;
    if (!parsed || typeof parsed !== 'object') {
      memoryCacheByUser.set(userId, null);
      return null;
    }
    if (!parsed.data || parsed.data.userId !== userId) {
      memoryCacheByUser.set(userId, null);
      return null;
    }
    const cachedStaticExercises = readStaticExercisesCache();
    const mergedExercises = cachedStaticExercises
      ? mergeExercises(parsed.data.exercises ?? [], cachedStaticExercises)
      : parsed.data.exercises ?? [];

    const session: CachedAppSession = {
      profile: parsed.profile ?? null,
      preferences: parsed.preferences ?? null,
      data: {
        ...parsed.data,
        exercises: mergedExercises,
      },
      cachedAt: typeof parsed.cachedAt === 'number' ? parsed.cachedAt : Date.now(),
    };
    memoryCacheByUser.set(userId, session);
    return session;
  } catch {
    return null;
  }
}

export function writeAppDataCache(
  userId: string,
  session: Omit<CachedAppSession, 'cachedAt'>
): CachedAppSession | null {
  if (!userId || session.data.userId !== userId || typeof window === 'undefined') {
    return null;
  }
  const payload: CachedAppSession = {
    profile: session.profile,
    preferences: session.preferences,
    data: session.data,
    cachedAt: Date.now(),
  };
  memoryCacheByUser.set(userId, payload);

  // Avoid duplicating the full static system exercise catalogue inside the per-user volatile cache
  const hasStaticCache = Boolean(readStaticExercisesCache());
  const storagePayload: CachedAppSession = hasStaticCache
    ? {
        ...payload,
        data: {
          ...payload.data,
          exercises: payload.data.exercises.filter((ex) => !isStaticSystemExercise(ex)),
        },
      }
    : payload;

  try {
    window.localStorage.setItem(getAppCacheStorageKey(userId), JSON.stringify(storagePayload));
  } catch {
    // Ignore storage quota errors
  }
  return payload;
}

export function updateCachedAppDataSnapshot(userId: string, data: AppDataSnapshot): void {
  if (!userId || data.userId !== userId || typeof window === 'undefined') return;
  const existing = readAppDataCache(userId);
  writeAppDataCache(userId, {
    profile: existing?.profile ?? null,
    preferences: existing?.preferences ?? null,
    data,
  });
}

export function updateCachedUserPreferences(
  userId: string,
  profile: Profile | null,
  preferences: UserPreferences
): void {
  if (!userId || typeof window === 'undefined') return;
  const existing = readAppDataCache(userId);
  if (!existing) return;
  writeAppDataCache(userId, {
    profile: profile ?? existing.profile,
    preferences,
    data: existing.data,
  });
}

export function runSingleFlightSessionFetch(
  userId: string,
  fetcher: () => Promise<CachedAppSession | null>
): Promise<CachedAppSession | null> {
  const existing = inFlightFetchByUser.get(userId);
  if (existing) return existing;

  const promise = fetcher().finally(() => {
    if (inFlightFetchByUser.get(userId) === promise) {
      inFlightFetchByUser.delete(userId);
    }
  });
  inFlightFetchByUser.set(userId, promise);
  return promise;
}

export function clearAppDataCache(userId: string): void {
  if (!userId) return;
  memoryCacheByUser.delete(userId);
  inFlightFetchByUser.delete(userId);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getAppCacheStorageKey(userId));
  } catch {
    // Ignore storage errors
  }
}

export function purgeAllAppDataCache(): void {
  memoryCacheByUser.clear();
  inFlightFetchByUser.clear();
  memoryStaticExercises = undefined;
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith(APP_CACHE_PREFIX) || k === STATIC_EXERCISES_CACHE_KEY)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors
  }
}
