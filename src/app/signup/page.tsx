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

export default function SignUpPage() {
  return (
    <AuthScreenLayout>
      <Suspense fallback={<AuthForm mode="register" />}>
        <SignUpRedirectGuard />
      </Suspense>
    </AuthScreenLayout>
  );
}
