import type { AppDataSnapshot } from './appDataTypes';
import type { Profile, UserPreferences } from '../types/database';

const APP_CACHE_PREFIX = 'coach_app_cache_v1:';

export interface CachedAppSession {
  profile: Profile | null;
  preferences: UserPreferences | null;
  data: AppDataSnapshot;
  cachedAt: number;
}

export function getAppCacheStorageKey(userId: string): string {
  return `${APP_CACHE_PREFIX}${userId}`;
}

export function readAppDataCache(userId: string): CachedAppSession | null {
  if (!userId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getAppCacheStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAppSession>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.data || parsed.data.userId !== userId) return null;
    return {
      profile: parsed.profile ?? null,
      preferences: parsed.preferences ?? null,
      data: parsed.data,
      cachedAt: typeof parsed.cachedAt === 'number' ? parsed.cachedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function writeAppDataCache(
  userId: string,
  session: Omit<CachedAppSession, 'cachedAt'>
): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    const payload: CachedAppSession = {
      profile: session.profile,
      preferences: session.preferences,
      data: session.data,
      cachedAt: Date.now(),
    };
    window.localStorage.setItem(getAppCacheStorageKey(userId), JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAppDataCache(userId: string): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getAppCacheStorageKey(userId));
  } catch {
    // Ignore storage errors
  }
}

export function purgeAllAppDataCache(): void {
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
