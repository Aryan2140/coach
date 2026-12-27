'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Eye, EyeOff, Loader2, Smartphone } from 'lucide-react';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  validatePassword,
} from '@/lib/auth-helpers';
import { createClient } from '@/lib/supabase/client';

export function ResetPasswordForm() {
  const router = useRouter();
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    password?: string;
    confirmPassword?: string;
  }>({});

  const hasMinLen = password.length >= PASSWORD_MIN_LENGTH;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const nextErrors: { password?: string; confirmPassword?: string } = {};
    const passwordCheck = validatePassword(password);
    if (!passwordCheck.valid) {
      nextErrors.password = passwordCheck.error ?? 'Enter a valid password.';
    }
    if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match. Re-enter to confirm.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      if (nextErrors.password) {
        passwordRef.current?.focus();
      } else if (nextErrors.confirmPassword) {
        confirmRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });

      if (updateError) {
        setError(
          updateError.message ||
            'Could not update password. Your recovery link may have expired.'
        );
        return;
      }

      // Invalidate all other active sessions on other devices
      await supabase.auth.signOut({ scope: 'others' }).catch(() => {});

      setUpdated(true);
      window.setTimeout(() => {
        router.replace('/');
        router.refresh();
      }, 1500);
    } catch {
      setError('Connection failed. Check your network and try again.');
    } finally {
      setLoading(false);
    }
  };

  if (updated) {
    return (
      <div className="w-full space-y-5">
        <div
          role="status"
          className="rounded-2xl bg-surface border border-accent/35 p-5 space-y-2"
        >
          <div className="inline-flex items-center gap-2 text-accent text-[13px] font-semibold">
            <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
            <span>Password updated</span>
          </div>
          <p className="text-[14px] text-ink leading-snug">
            Your password has been changed and other sessions were signed out.
          </p>
          <p className="text-[12px] text-muted leading-relaxed">
            Redirecting you to COACH…
          </p>
        </div>

        <div className="rounded-xl bg-surface border border-line px-3.5 py-3 flex items-start gap-2.5">
          <Smartphone className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-[12px] text-muted leading-relaxed">
            On iPhone, you can now switch back to the COACH Home Screen app and sign in with your new password.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <header className="mb-8">
        <h1 className="font-display text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-ink text-balance">
          Choose a new password
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-muted text-pretty">
          Enter a new password for your COACH account. Other signed-in devices will be logged out.
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {/* New password */}
        <div className="space-y-1.5">
          <label
            htmlFor="reset-password"
            className="block text-[13px] font-medium text-ink"
          >
            New password
          </label>
          <div className="relative">
            <input
              ref={passwordRef}
              id="reset-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              minLength={PASSWORD_MIN_LENGTH}
              maxLength={PASSWORD_MAX_LENGTH}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={
                fieldErrors.password ? 'reset-password-error' : 'reset-password-rule'
              }
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              placeholder="At least 8 characters…"
              className={`w-full h-12 pl-3.5 pr-12 rounded-xl bg-canvas border text-[16px] sm:text-[15px] text-ink placeholder:text-muted/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent ${
                fieldErrors.password
                  ? 'border-danger focus-visible:ring-danger'
                  : 'border-line hover:border-line-strong'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-pressed={showPassword}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 rounded-lg flex items-center justify-center text-muted hover:text-ink transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldErrors.password && (
            <p
              id="reset-password-error"
              role="alert"
              className="text-[12px] text-danger leading-snug"
            >
              {fieldErrors.password}
            </p>
          )}
          <p
            id="reset-password-rule"
            className={`inline-flex items-center gap-1.5 pt-0.5 text-[12px] transition-colors ${
              hasMinLen ? 'text-accent font-medium' : 'text-muted'
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-3.5 h-3.5 rounded-full inline-flex items-center justify-center border transition-colors ${
                hasMinLen
                  ? 'bg-accent border-accent text-on-accent'
                  : 'border-line-strong bg-transparent'
              }`}
            >
              {hasMinLen && <Check className="w-2.5 h-2.5 stroke-[3]" />}
            </span>
            <span>At least {PASSWORD_MIN_LENGTH} characters</span>
          </p>
        </div>

        {/* Confirm new password */}
        <div className="space-y-1.5">
          <label
            htmlFor="reset-confirm-password"
            className="block text-[13px] font-medium text-ink"
          >
            Confirm new password
          </label>
          <input
            ref={confirmRef}
            id="reset-confirm-password"
            name="confirmPassword"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={PASSWORD_MAX_LENGTH}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
            aria-describedby={
              fieldErrors.confirmPassword ? 'reset-confirm-error' : undefined
            }
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (fieldErrors.confirmPassword) {
                setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              }
            }}
            placeholder="Re-enter your new password…"
            className={`w-full h-12 px-3.5 rounded-xl bg-surface sm:bg-canvas border text-[16px] sm:text-[15px] text-ink placeholder:text-muted/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent ${
              fieldErrors.confirmPassword
                ? 'border-danger focus-visible:ring-danger'
                : 'border-line hover:border-line-strong'
            }`}
          />
          {fieldErrors.confirmPassword && (
            <p
              id="reset-confirm-error"
              role="alert"
              className="text-[12px] text-danger leading-snug"
            >
              {fieldErrors.confirmPassword}
            </p>
          )}
        </div>

        <div aria-live="polite" aria-atomic="true">
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-danger/10 border border-danger/30 px-3.5 py-3 text-[13px] text-danger leading-snug"
            >
              {error}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full h-12 rounded-xl bg-accent text-on-accent text-[15px] font-semibold tracking-[-0.01em] flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.99] transition-[filter,transform,opacity] touch-manipulation disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Updating password…</span>
            </>
          ) : (
            <span>Update Password</span>
          )}
        </button>

        <div className="rounded-xl bg-surface border border-line px-3.5 py-2.5 flex items-start gap-2.5">
          <Smartphone className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-[12px] text-muted leading-relaxed">
            On iOS, reset links open in Safari. After updating your password here, switch back to the COACH Home Screen app and sign in with your new password.
          </p>
        </div>
      </form>
    </div>
  );
}
