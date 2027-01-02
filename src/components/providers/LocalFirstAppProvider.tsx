'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { AppDataProvider } from '@/components/providers/AppDataProvider';
import { PreferencesProvider } from '@/components/providers/PreferencesProvider';
import { QuickActionProvider } from '@/components/providers/QuickActionProvider';
import { AmbientHeartbeatAura } from '@/components/shell/AmbientHeartbeatAura';
import { AppShellSkeleton } from '@/components/shell/AppShellSkeleton';
import { BottomNav } from '@/components/shell/BottomNav';
import { OrientationGuard } from '@/components/shell/OrientationGuard';
import {
  readAppDataCache,
  runSingleFlightSessionFetch,
  writeAppDataCache,
  type CachedAppSession,
} from '@/lib/appDataCache';
import { fetchAppSession } from '@/lib/appSessionLoader';
import { createClient } from '@/lib/supabase/client';

function subscribeNoop(): () => void {
  return () => {};
}

function getServerSnapshot(): CachedAppSession | null {
  return null;
}

export function LocalFirstAppProvider({
  userId,
  children,
}: {
  userId: string;
  children: React.ReactNode;
}) {
  const cachedSession = useSyncExternalStore(
    subscribeNoop,
    () => readAppDataCache(userId),
    getServerSnapshot
  );

  const [freshSession, setFreshSession] = useState<CachedAppSession | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const handleRetry = () => {
    setLoadError(null);
    setRetryToken((n) => n + 1);
  };

  useEffect(() => {
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const loadPromise = runSingleFlightSessionFetch(userId, async () => {
      const supabase = createClient();
      const loaded = await fetchAppSession(supabase, userId);
      const existingCache = readAppDataCache(userId);
      return writeAppDataCache(userId, {
        profile: loaded.profile ?? existingCache?.profile ?? null,
        preferences: loaded.preferences ?? existingCache?.preferences ?? null,
        data: loaded.data,
      });
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error('Startup hydration timed out. Please check your connection and try again.'));
      }, 15_000);
    });

    void Promise.race([loadPromise, timeoutPromise])
      .then((updated) => {
        if (cancelled) return;
        if (updated) {
          setFreshSession(updated);
          setLoadError(null);
        } else {
          setLoadError('Could not load your training data. Please try again.');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Could not load your training data. Please try again.';
        console.warn('[LocalFirstAppProvider] Hydration failed:', msg);
        setLoadError(msg);
      })
      .finally(() => {
        if (timeoutId) clearTimeout(timeoutId);
      });

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [userId, retryToken]);

  const activeSession = freshSession ?? cachedSession;

  if (!activeSession) {
    if (loadError) {
      return (
        <div className="min-h-[100dvh] bg-canvas flex items-center justify-center px-4">
          <div
            role="alert"
            className="w-full max-w-sm rounded-2xl bg-surface border border-line p-5 space-y-3"
          >
            <h1 className="text-[15px] font-semibold text-ink">Unable to load COACH</h1>
            <p className="text-[13px] text-muted leading-relaxed">{loadError}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="w-full min-h-11 rounded-xl bg-accent text-accent-fg text-[13px] font-semibold hover:opacity-90 transition-opacity"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return <AppShellSkeleton />;
  }

  return (
    <PreferencesProvider
      initialProfile={activeSession.profile}
      initialPreferences={activeSession.preferences}
      freshProfile={freshSession?.profile ?? null}
      freshPreferences={freshSession?.preferences ?? null}
    >
      <AppDataProvider initialData={activeSession.data} freshData={freshSession?.data ?? null}>
        <QuickActionProvider>
          <AmbientHeartbeatAura userId={userId} />
          {children}
          <BottomNav />
          <OrientationGuard />
        </QuickActionProvider>
      </AppDataProvider>
    </PreferencesProvider>
  );
}
