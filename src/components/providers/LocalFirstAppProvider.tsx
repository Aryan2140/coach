'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { AppDataProvider } from '@/components/providers/AppDataProvider';
import { PreferencesProvider } from '@/components/providers/PreferencesProvider';
import { QuickActionProvider } from '@/components/providers/QuickActionProvider';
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

  useEffect(() => {
    let cancelled = false;

    void runSingleFlightSessionFetch(userId, async () => {
      const supabase = createClient();
      const loaded = await fetchAppSession(supabase, userId);
      const existingCache = readAppDataCache(userId);
      return writeAppDataCache(userId, {
        profile: loaded.profile ?? existingCache?.profile ?? null,
        preferences: loaded.preferences ?? existingCache?.preferences ?? null,
        data: loaded.data,
      });
    }).then((updated) => {
      if (!cancelled && updated) {
        setFreshSession(updated);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const activeSession = freshSession ?? cachedSession;
  const [showSplashOverlay, setShowSplashOverlay] = useState(() => !activeSession);
  const [fadingSplash, setFadingSplash] = useState(false);

  useEffect(() => {
    if (!activeSession || !showSplashOverlay) return;
    const startFade = window.requestAnimationFrame(() => {
      setFadingSplash(true);
    });
    const removeTimer = window.setTimeout(() => {
      setShowSplashOverlay(false);
    }, 320);
    return () => {
      window.cancelAnimationFrame(startFade);
      window.clearTimeout(removeTimer);
    };
  }, [activeSession, showSplashOverlay]);

  if (!activeSession) {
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
          {children}
          <BottomNav />
          <OrientationGuard />
          {showSplashOverlay && <AppShellSkeleton fadingOut={fadingSplash} />}
        </QuickActionProvider>
      </AppDataProvider>
    </PreferencesProvider>
  );
}
