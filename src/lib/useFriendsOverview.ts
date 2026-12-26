'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  FRIENDS_SETTINGS_EVENT,
  type FriendsOverviewPayload,
} from '@/lib/friends';

const CACHE_KEY_PREFIX = 'coach_friends_overview_v1:';
const memoryCache = new Map<string, FriendsOverviewPayload>();

function getCacheKey(userId: string): string {
  return `${CACHE_KEY_PREFIX}${userId}`;
}

export function readCachedFriendsOverview(
  userId?: string | null
): FriendsOverviewPayload | null {
  if (!userId) return null;
  const mem = memoryCache.get(userId);
  if (mem) return mem;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FriendsOverviewPayload;
    if (!parsed || typeof parsed !== 'object' || !parsed.me?.id) return null;
    if (parsed.me.id !== userId) return null;
    memoryCache.set(userId, parsed);
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedFriendsOverview(
  userId: string | null | undefined,
  payload: FriendsOverviewPayload | null
): void {
  if (!userId) return;
  if (!payload) {
    memoryCache.delete(userId);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(getCacheKey(userId));
      } catch {
        // Ignore storage errors
      }
    }
    return;
  }
  memoryCache.set(userId, payload);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getCacheKey(userId), JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function emitFriendsUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(FRIENDS_SETTINGS_EVENT));
}

export function useFriendsOverview(
  enabled: boolean = true,
  userId?: string | null
) {
  const cachedInitial = enabled ? readCachedFriendsOverview(userId) : null;
  const [data, setDataState] = useState<FriendsOverviewPayload | null>(
    cachedInitial
  );
  const [loading, setLoading] = useState<boolean>(
    enabled && cachedInitial === null
  );
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [trackedKey, setTrackedKey] = useState<string>(
    `${userId ?? ''}:${enabled ? '1' : '0'}`
  );
  const currentKey = `${userId ?? ''}:${enabled ? '1' : '0'}`;
  if (currentKey !== trackedKey) {
    setTrackedKey(currentKey);
    if (!enabled) {
      setDataState(null);
      setLoading(false);
      setError(null);
    } else {
      const nextCached = readCachedFriendsOverview(userId);
      setDataState(nextCached);
      setLoading(nextCached === null);
      setError(null);
    }
  }

  const setData = useCallback(
    (next: FriendsOverviewPayload | null) => {
      setDataState(next);
      writeCachedFriendsOverview(userId ?? next?.me?.id, next);
    },
    [userId]
  );

  const refresh = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let active = true;
    const ctrl = new AbortController();

    const fetchOverview = async (signal?: AbortSignal) => {
      try {
        const res = await fetch('/api/friends/overview', {
          cache: 'no-store',
          signal,
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          if (active && !signal?.aborted) {
            setError(body?.error || 'Could not load friends.');
          }
          return;
        }
        const json = (await res.json()) as FriendsOverviewPayload;
        if (active && !signal?.aborted) {
          writeCachedFriendsOverview(userId ?? json.me?.id, json);
          setDataState(json);
          setError(null);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (active && !signal?.aborted) {
          setError('Could not reach friends right now.');
        }
      } finally {
        if (active && !signal?.aborted) {
          setLoading(false);
        }
      }
    };

    void fetchOverview(ctrl.signal);

    const onUpdated = () => {
      void fetchOverview();
    };
    window.addEventListener(FRIENDS_SETTINGS_EVENT, onUpdated);

    return () => {
      active = false;
      ctrl.abort();
      window.removeEventListener(FRIENDS_SETTINGS_EVENT, onUpdated);
    };
  }, [enabled, reloadNonce, userId]);

  return {
    data,
    loading,
    error,
    refresh,
    setData,
  };
}
