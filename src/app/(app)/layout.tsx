import React, { Suspense } from 'react';
import { AppDataProvider } from '@/components/providers/AppDataProvider';
import { PreferencesProvider } from '@/components/providers/PreferencesProvider';
import { QuickActionProvider } from '@/components/providers/QuickActionProvider';
import { AppShellSkeleton } from '@/components/shell/AppShellSkeleton';
import { BottomNav } from '@/components/shell/BottomNav';
import { OrientationGuard } from '@/components/shell/OrientationGuard';
import { loadAppSession } from '@/lib/session-data';

async function AuthenticatedSession({ children }: { children: React.ReactNode }) {
  const { profile, preferences, data } = await loadAppSession();

  return (
    <PreferencesProvider initialProfile={profile} initialPreferences={preferences}>
      <AppDataProvider initialData={data}>
        <QuickActionProvider>
          {children}
          <BottomNav />
          <OrientationGuard />
        </QuickActionProvider>
      </AppDataProvider>
    </PreferencesProvider>
  );
}

export default function AuthenticatedAppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <AuthenticatedSession>{children}</AuthenticatedSession>
    </Suspense>
  );
}
