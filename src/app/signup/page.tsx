import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AuthEntry } from '@/components/auth/AuthEntry';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Create Account | COACH',
  description: 'The no-nonsense gym partner. Simple progressive overload without gym clutter.',
};

async function SignUpRedirectGuard() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (data?.claims?.sub) {
    redirect('/');
  }

  return <AuthEntry defaultMode="register" />;
}

function SignUpFallback() {
  return (
    <div className="min-h-[100dvh] bg-canvas" aria-hidden="true">
      <div className="border-b border-line h-14 lg:h-16" />
      <div className="max-w-[1080px] mx-auto px-5 sm:px-8 py-8 lg:py-14 space-y-5 animate-pulse">
        <div className="h-9 w-72 max-w-full rounded-lg bg-surface" />
        <div className="h-4 w-80 max-w-full rounded-md bg-surface" />
        <div className="h-12 w-full max-w-[420px] rounded-xl bg-surface" />
        <div className="h-12 w-full max-w-[420px] rounded-xl bg-surface" />
      </div>
    </div>
  );
}

export default function SignUpPage() {
  return (
    <Suspense fallback={<SignUpFallback />}>
      <SignUpRedirectGuard />
    </Suspense>
  );
}
