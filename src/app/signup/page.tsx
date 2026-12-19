import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth/AuthForm';
import { AuthScreenLayout } from '@/components/auth/AuthScreenLayout';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Create Account | COACH',
  description: 'Create your COACH account to track workouts, progression, and macros.',
};

async function SignUpRedirectGuard() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (data?.claims?.sub) {
    redirect('/');
  }

  return <AuthForm mode="register" />;
}

function SignUpFallback() {
  return (
    <div className="w-full space-y-5 animate-pulse" aria-hidden="true">
      <div className="space-y-2 mb-8">
        <div className="h-8 w-52 rounded-lg bg-surface" />
        <div className="h-4 w-64 rounded-md bg-surface" />
      </div>
      <div className="h-12 w-full rounded-xl bg-surface" />
      <div className="h-12 w-full rounded-xl bg-surface" />
      <div className="h-12 w-full rounded-xl bg-surface" />
    </div>
  );
}

export default function SignUpPage() {
  return (
    <AuthScreenLayout>
      <Suspense fallback={<SignUpFallback />}>
        <SignUpRedirectGuard />
      </Suspense>
    </AuthScreenLayout>
  );
}
