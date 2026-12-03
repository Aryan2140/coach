import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AuthForm } from '@/components/auth/AuthForm';

async function LoginRedirectGuard() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (data?.claims?.sub) {
    redirect('/');
  }

  return <AuthForm />;
}

export default function LoginPage() {
  return (
    <main className="min-h-[100dvh] bg-[#0A0A0C] flex items-center justify-center px-4 py-8 pt-[max(env(safe-area-inset-top),2rem)] pb-[max(env(safe-area-inset-bottom),2rem)]">
      <Suspense fallback={<AuthForm />}>
        <LoginRedirectGuard />
      </Suspense>
    </main>
  );
}
