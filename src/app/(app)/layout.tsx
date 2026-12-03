import React, { Suspense } from 'react';
import { PreferencesProvider } from '@/components/providers/PreferencesProvider';
import { requireAuthenticatedContext } from '@/lib/session-data';

async function AuthenticatedSessionWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile, preferences } = await requireAuthenticatedContext();

  return (
    <PreferencesProvider initialProfile={profile} initialPreferences={preferences}>
      {children}
    </PreferencesProvider>
  );
}

export default function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="min-h-[100dvh] bg-[#0A0A0C]" />}>
      <AuthenticatedSessionWrapper>{children}</AuthenticatedSessionWrapper>
    </Suspense>
  );
}
