import type { AppDataSnapshot } from './appDataTypes';
import type { Profile, UserPreferences } from '../types/database';

const APP_CACHE_PREFIX = 'coach_app_cache_v1:';

export interface CachedAppSession {
  profile: Profile | null;
  preferences: UserPreferences | null;
  data: AppDataSnapshot;
  cachedAt: number;
}

const memoryCacheByUser = new Map<string, CachedAppSession | null>();
const inFlightFetchByUser = new Map<string, Promise<CachedAppSession | null>>();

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
    const session: CachedAppSession = {
      profile: parsed.profile ?? null,
      preferences: parsed.preferences ?? null,
      data: parsed.data,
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
  try {
    window.localStorage.setItem(getAppCacheStorageKey(userId), JSON.stringify(payload));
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
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(APP_CACHE_PREFIX)) {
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
