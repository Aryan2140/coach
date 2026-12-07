import React, { Suspense } from 'react';
import { LocalFirstAppProvider } from '@/components/providers/LocalFirstAppProvider';
import { AppShellSkeleton } from '@/components/shell/AppShellSkeleton';
import { getAuthenticatedUserId } from '@/lib/session-data';

async function AuthenticatedSession({ children }: { children: React.ReactNode }) {
  const userId = await getAuthenticatedUserId();

  return <LocalFirstAppProvider userId={userId}>{children}</LocalFirstAppProvider>;
}

export default function AuthenticatedAppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <AuthenticatedSession>{children}</AuthenticatedSession>
    </Suspense>
  );
}
