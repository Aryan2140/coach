'use client';

import { useCallback, useSyncExternalStore } from 'react';
import {
  createDefaultHomeLayout,
  getHomeLayoutStorageKey,
  HOME_LAYOUT_EVENT,
  readHomeLayout,
  type HomeLayoutPreferences,
} from '@/lib/homeLayout';

const SERVER_SNAPSHOT: HomeLayoutPreferences = createDefaultHomeLayout();

// Cache parsed snapshots by storage key + raw JSON string so useSyncExternalStore
// always receives a referentially stable object when nothing changed.
const snapshotCache = new Map<
  string,
  { raw: string | null; value: HomeLayoutPreferences }
>();

function getClientSnapshot(userId: string): HomeLayoutPreferences {
  if (typeof window === 'undefined') return SERVER_SNAPSHOT;
  const key = getHomeLayoutStorageKey(userId);
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return SERVER_SNAPSHOT;
  }

  const cached = snapshotCache.get(key);
  if (cached && cached.raw === raw) {
    return cached.value;
  }

  const value = readHomeLayout(userId);
  snapshotCache.set(key, { raw, value });
  return value;
}

function subscribeHomeLayout(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      onStoreChange();
    }
  };

  window.addEventListener(HOME_LAYOUT_EVENT, onStoreChange);
  window.addEventListener('storage', onStoreChange);
  window.addEventListener('focus', onStoreChange);
  window.addEventListener('pageshow', onStoreChange);
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    window.removeEventListener(HOME_LAYOUT_EVENT, onStoreChange);
    window.removeEventListener('storage', onStoreChange);
    window.removeEventListener('focus', onStoreChange);
    window.removeEventListener('pageshow', onStoreChange);
    document.removeEventListener('visibilitychange', handleVisibility);
  };
}

export function useHomeLayout(userId: string): HomeLayoutPreferences {
  const getSnapshot = useCallback(() => getClientSnapshot(userId), [userId]);
  return useSyncExternalStore(
    subscribeHomeLayout,
    getSnapshot,
    () => SERVER_SNAPSHOT
  );
}
