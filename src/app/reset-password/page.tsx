import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { AlertCircle } from 'lucide-react';
import { AuthScreenLayout } from '@/components/auth/AuthScreenLayout';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Reset Password | COACH',
  description: 'Choose a new password for your COACH account.',
};

async function ResetPasswordGuard() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims?.sub) {
    return (
      <div className="w-full space-y-5">
        <header className="space-y-2">
          <h1 className="font-display text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-ink">
            Reset link expired
          </h1>
          <p className="text-[14px] leading-relaxed text-muted">
            You need an active recovery link to change your password.
          </p>
        </header>

        <div
          role="alert"
          className="rounded-xl bg-danger/10 border border-danger/30 px-3.5 py-3 flex items-start gap-2.5 text-[13px] text-danger leading-snug"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            This reset session is missing or has expired. Request a fresh link from the sign-in page.
          </span>
        </div>

        <div className="space-y-2.5">
          <Link
            href="/login?forgot=1"
            className="w-full h-12 rounded-xl bg-accent text-on-accent text-[15px] font-semibold flex items-center justify-center hover:brightness-105 transition-[filter] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Request New Reset Link
          </Link>
          <Link
            href="/login"
            className="w-full h-11 rounded-xl border border-line bg-surface text-[13px] font-medium text-ink hover:border-line-strong flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Back to Sign In
          </Link>
        </div>
      </div>
    );
  }

  return <ResetPasswordForm />;
}

function ResetFallback() {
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

export default function ResetPasswordPage() {
  return (
    <AuthScreenLayout>
      <Suspense fallback={<ResetFallback />}>
        <ResetPasswordGuard />
      </Suspense>
    </AuthScreenLayout>
  );
}
