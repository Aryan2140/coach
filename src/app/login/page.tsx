import type { Metadata } from 'next';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth/AuthForm';
import { AuthScreenLayout } from '@/components/auth/AuthScreenLayout';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Sign In | COACH',
  description: 'Sign in to your COACH training and nutrition log.',
};

async function LoginRedirectGuard() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (data?.claims?.sub) {
    redirect('/');
  }

  return <AuthForm mode="login" />;
}

export default function LoginPage() {
  return (
    <AuthScreenLayout>
      <Suspense fallback={<AuthForm mode="login" />}>
        <LoginRedirectGuard />
      </Suspense>
    </AuthScreenLayout>
  );
}
