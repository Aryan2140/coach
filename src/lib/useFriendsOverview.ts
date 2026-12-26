'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  FRIENDS_SETTINGS_EVENT,
  type FriendsOverviewPayload,
} from '@/lib/friends';

export function emitFriendsUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(FRIENDS_SETTINGS_EVENT));
}

export function useFriendsOverview(enabled: boolean = true) {
  const [data, setData] = useState<FriendsOverviewPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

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
          setData(json);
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
  }, [enabled, reloadNonce]);

  return {
    data,
    loading,
    error,
    refresh,
    setData,
  };
}
