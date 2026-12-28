'use client';

import React, { useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Loader2, Mail } from 'lucide-react';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_REGEX,
  normalizeUsername,
  validateEmail,
  validatePassword,
  validateUsername,
} from '@/lib/auth-helpers';
import { requestInstallPrompt } from '@/lib/pwaInstall';
import { createClient } from '@/lib/supabase/client';

interface AuthFormProps {
  mode?: 'login' | 'register';
  onModeChange?: (mode: 'login' | 'register') => void;
  headingAs?: 'h1' | 'h2';
  compactFooter?: boolean;
}

const NEUTRAL_RESET_CONFIRMATION =
  'If an account exists for that email, a reset link has been sent.';

export function AuthForm({
  mode = 'login',
  onModeChange,
  headingAs = 'h1',
  compactFooter = false,
}: AuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [internalMode, setInternalMode] = useState<'login' | 'register'>(() => {
    if (
      searchParams.get('forgot') === '1' ||
      searchParams.get('error') === 'invalid_or_expired_link' ||
      searchParams.get('mode') === 'login'
    ) {
      return 'login';
    }
    return mode;
  });
  const activeMode = onModeChange ? mode : internalMode;
  const setActiveMode = onModeChange ?? setInternalMode;
  const isRegister = activeMode === 'register';
  const Heading = headingAs;

  const urlError =
    !isRegister && searchParams.get('error') === 'invalid_or_expired_link'
      ? 'That password reset link is invalid or has expired. Request a new one below.'
      : null;

  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);
  const resetEmailRef = useRef<HTMLInputElement>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(urlError);
  const [fieldErrors, setFieldErrors] = useState<{
    username?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  // Forgot password inline mode (login screen only)
  const [isForgotMode, setIsForgotMode] = useState(
    () => !isRegister && searchParams.get('forgot') === '1'
  );
  const [resetEmail, setResetEmail] = useState('');
  const [resetEmailError, setResetEmailError] = useState<string | null>(null);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const normalizedHandle = normalizeUsername(username);
  const hasMinLen = password.length >= PASSWORD_MIN_LENGTH;
  const hasLetterAndNumber = /[A-Za-z]/.test(password) && /\d/.test(password);
  const usernameLooksValid = USERNAME_REGEX.test(normalizedHandle);

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetEmailError(null);

    const emailCheck = validateEmail(resetEmail);
    if (!emailCheck.valid) {
      setResetEmailError(emailCheck.error ?? 'Enter a valid email address.');
      resetEmailRef.current?.focus();
      return;
    }

    setResetLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=/reset-password`;
      await supabase.auth.resetPasswordForEmail(emailCheck.normalized, {
        redirectTo,
      });
    } catch {
      // Intentionally swallow to prevent account enumeration
    } finally {
      setResetLoading(false);
      setResetSent(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const nextFieldErrors: {
      username?: string;
      password?: string;
      confirmPassword?: string;
    } = {};

    const usernameCheck = validateUsername(username);
    if (!usernameCheck.valid) {
      nextFieldErrors.username = usernameCheck.error ?? 'Enter a valid username.';
    }

    const passwordCheck = validatePassword(password, {
      requireStrength: isRegister,
    });
    if (!passwordCheck.valid) {
      nextFieldErrors.password = passwordCheck.error ?? 'Enter a valid password.';
    }

    if (isRegister && password !== confirmPassword) {
      nextFieldErrors.confirmPassword = 'Passwords do not match. Re-enter to confirm.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      if (nextFieldErrors.username) {
        usernameRef.current?.focus();
      } else if (nextFieldErrors.password) {
        passwordRef.current?.focus();
      } else if (nextFieldErrors.confirmPassword) {
        confirmRef.current?.focus();
      }
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameCheck.normalized,
          password,
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(
          payload.error ||
            (isRegister
              ? 'Could not create account. Try a different username.'
              : 'Incorrect username or password. Check your details and try again.')
        );
        return;
      }

      if (isRegister) {
        requestInstallPrompt();
      }
      router.replace('/');
      router.refresh();
    } catch {
      setError('Connection failed. Check your network and try again.');
    } finally {
      setLoading(false);
    }
  };

  if (isForgotMode && !isRegister) {
    return (
      <div className="w-full">
        <header className="mb-5">
          <Heading className="font-display text-[22px] sm:text-[24px] font-semibold leading-[1.2] tracking-[-0.02em] text-ink text-balance">
            Reset your password
          </Heading>
          <p className="mt-1 text-[14px] leading-relaxed text-muted text-pretty">
            Enter the email address for your account and we&apos;ll send a recovery link.
          </p>
        </header>

        {resetSent ? (
          <div className="space-y-4">
            <div
              role="status"
              className="rounded-2xl bg-surface lg:bg-canvas border border-accent/35 p-4 flex items-start gap-3"
            >
              <div className="w-9 h-9 rounded-xl bg-accent-tint border border-accent/25 flex items-center justify-center text-accent shrink-0">
                <Mail className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="space-y-1 min-w-0">
                <p className="text-[14px] font-medium text-ink leading-snug">
                  {NEUTRAL_RESET_CONFIRMATION}
                </p>
                <p className="text-[12px] text-muted leading-relaxed">
                  Check your inbox and spam folder, then open the link to choose a new password.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setResetSent(false);
                setResetEmail('');
                setResetEmailError(null);
                setIsForgotMode(false);
              }}
              className="w-full h-12 rounded-xl bg-surface lg:bg-canvas border border-line hover:border-line-strong text-[14px] font-semibold text-ink inline-flex items-center justify-center gap-2 transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Back to sign in</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleResetRequest} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="auth-reset-email"
                className="block text-[13px] font-medium text-ink"
              >
                Email
              </label>
              <input
                ref={resetEmailRef}
                id="auth-reset-email"
                name="email"
                type="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="email"
                enterKeyHint="send"
                required
                aria-invalid={Boolean(resetEmailError)}
                aria-describedby={resetEmailError ? 'auth-reset-email-error' : undefined}
                value={resetEmail}
                onChange={(e) => {
                  setResetEmail(e.target.value);
                  if (resetEmailError) setResetEmailError(null);
                }}
                placeholder="you@example.com"
                className={`w-full h-12 px-3.5 rounded-xl bg-surface lg:bg-canvas border text-[16px] sm:text-[15px] text-ink placeholder:text-muted/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent ${
                  resetEmailError
                    ? 'border-danger focus-visible:ring-danger'
                    : 'border-line hover:border-line-strong'
                }`}
              />
              {resetEmailError && (
                <p
                  id="auth-reset-email-error"
                  role="alert"
                  className="text-[12px] text-danger leading-snug"
                >
                  {resetEmailError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={resetLoading}
              className="w-full h-12 rounded-xl bg-accent text-on-accent text-[15px] font-semibold tracking-[-0.01em] flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.99] transition-[filter,transform,opacity] touch-manipulation disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              {resetLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Sending reset link…</span>
                </>
              ) : (
                <span>Send Reset Link</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setResetEmailError(null);
                setIsForgotMode(false);
              }}
              className="w-full h-11 rounded-xl text-[13px] font-medium text-muted hover:text-ink inline-flex items-center justify-center gap-1.5 transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to sign in</span>
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="w-full">
      <header className="mb-5">
        <Heading className="font-display text-[22px] sm:text-[24px] font-semibold leading-[1.2] tracking-[-0.02em] text-ink text-balance">
          {isRegister ? 'Create your account' : 'Log in'}
        </Heading>
      </header>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Username */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 min-h-[20px]">
            <label
              htmlFor="auth-username"
              className="block text-[13px] font-medium text-ink"
            >
              Username
            </label>
            {isRegister && username.length > 0 && (
              usernameLooksValid ? (
                <span
                  translate="no"
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-accent max-w-[180px] truncate"
                >
                  <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">@{normalizedHandle}</span>
                </span>
              ) : (
                <span className="text-[12px] tabular-nums text-muted">
                  3–32 letters, numbers, or _
                </span>
              )
            )}
          </div>
          <input
            ref={usernameRef}
            id="auth-username"
            name="username"
            type="text"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="username"
            enterKeyHint="next"
            required
            minLength={USERNAME_MIN_LENGTH}
            maxLength={USERNAME_MAX_LENGTH}
            aria-invalid={Boolean(fieldErrors.username)}
            aria-describedby={fieldErrors.username ? 'auth-username-error' : undefined}
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              if (fieldErrors.username) {
                setFieldErrors((prev) => ({ ...prev, username: undefined }));
              }
            }}
            placeholder="coach_lifts…"
            className={`w-full h-12 px-3.5 rounded-xl bg-surface lg:bg-canvas border text-[16px] sm:text-[15px] text-ink placeholder:text-muted/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent ${
              fieldErrors.username
                ? 'border-danger focus-visible:ring-danger'
                : 'border-line hover:border-line-strong'
            }`}
          />
          {fieldErrors.username && (
            <p
              id="auth-username-error"
              role="alert"
              className="text-[12px] text-danger leading-snug"
            >
              {fieldErrors.username}
            </p>
          )}
        </div>

        {/* Password */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="auth-password"
              className="block text-[13px] font-medium text-ink"
            >
              Password
            </label>
            {!isRegister && (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setResetSent(false);
                  setResetEmailError(null);
                  setIsForgotMode(true);
                }}
                className="text-[12px] font-medium text-muted hover:text-accent transition-colors rounded px-1 py-0.5 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Forgot password?
              </button>
            )}
          </div>
          <div className="relative">
            <input
              ref={passwordRef}
              id="auth-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              enterKeyHint={isRegister ? 'next' : 'done'}
              required
              minLength={PASSWORD_MIN_LENGTH}
              maxLength={PASSWORD_MAX_LENGTH}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={
                fieldErrors.password
                  ? 'auth-password-error'
                  : isRegister
                    ? 'auth-password-rules'
                    : undefined
              }
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: undefined }));
                }
              }}
              placeholder={isRegister ? 'At least 8 characters…' : 'Enter your password…'}
              className={`w-full h-12 pl-3.5 pr-12 rounded-xl bg-surface lg:bg-canvas border text-[16px] sm:text-[15px] text-ink placeholder:text-muted/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent ${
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
              id="auth-password-error"
              role="alert"
              className="text-[12px] text-danger leading-snug"
            >
              {fieldErrors.password}
            </p>
          )}

          {isRegister && (
            <ul
              id="auth-password-rules"
              className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[12px]"
            >
              <li
                className={`inline-flex items-center gap-1.5 transition-colors ${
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
                <span>8+ characters</span>
              </li>
              <li
                className={`inline-flex items-center gap-1.5 transition-colors ${
                  hasLetterAndNumber ? 'text-accent font-medium' : 'text-muted'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 rounded-full inline-flex items-center justify-center border transition-colors ${
                    hasLetterAndNumber
                      ? 'bg-accent border-accent text-on-accent'
                      : 'border-line-strong bg-transparent'
                  }`}
                >
                  {hasLetterAndNumber && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
                <span>Letter &amp; number</span>
              </li>
            </ul>
          )}
        </div>

        {/* Confirm password (Sign Up only) */}
        {isRegister && (
          <div className="space-y-1.5">
            <label
              htmlFor="auth-confirm-password"
              className="block text-[13px] font-medium text-ink"
            >
              Confirm password
            </label>
            <input
              ref={confirmRef}
              id="auth-confirm-password"
              name="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              enterKeyHint="done"
              required
              minLength={PASSWORD_MIN_LENGTH}
              maxLength={PASSWORD_MAX_LENGTH}
              aria-invalid={Boolean(fieldErrors.confirmPassword)}
              aria-describedby={
                fieldErrors.confirmPassword ? 'auth-confirm-error' : undefined
              }
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (fieldErrors.confirmPassword) {
                  setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                }
              }}
              placeholder="Re-enter your password…"
              className={`w-full h-12 px-3.5 rounded-xl bg-surface lg:bg-canvas border text-[16px] sm:text-[15px] text-ink placeholder:text-muted/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent ${
                fieldErrors.confirmPassword
                  ? 'border-danger focus-visible:ring-danger'
                  : 'border-line hover:border-line-strong'
              }`}
            />
            {fieldErrors.confirmPassword && (
              <p
                id="auth-confirm-error"
                role="alert"
                className="text-[12px] text-danger leading-snug"
              >
                {fieldErrors.confirmPassword}
              </p>
            )}
          </div>
        )}

        {/* Server error */}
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
          className="group w-full h-[52px] rounded-2xl bg-[linear-gradient(180deg,color-mix(in_srgb,var(--accent-primary)_90%,white_10%)_0%,var(--accent-primary)_100%)] text-on-accent text-[15px] font-semibold tracking-[-0.01em] flex items-center justify-center gap-2 ring-1 ring-inset ring-white/20 shadow-[0_1px_2px_rgba(0,0,0,0.08),0_10px_24px_-10px_color-mix(in_srgb,var(--accent-primary)_70%,transparent)] hover:brightness-[1.06] hover:shadow-[0_2px_4px_rgba(0,0,0,0.12),0_14px_28px_-10px_color-mix(in_srgb,var(--accent-primary)_82%,transparent)] active:scale-[0.985] motion-safe:transition-[filter,transform,box-shadow,opacity] touch-manipulation disabled:opacity-60 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>{isRegister ? 'Creating account…' : 'Logging in…'}</span>
            </>
          ) : (
            <>
              <span>{isRegister ? 'Create Account' : 'Log in'}</span>
              <ArrowRight
                className="w-4 h-4 shrink-0 opacity-90 motion-safe:transition-transform motion-safe:duration-200 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </>
          )}
        </button>

        {isRegister && (
          <p className="text-[12px] leading-relaxed text-muted text-pretty">
            Password recovery sends a reset link by email. Username-only accounts can&apos;t receive reset emails, so save your password. Accounts with an email address can reset it from Log in.
          </p>
        )}
      </form>

      {compactFooter ? (
        <footer className="mt-5 pt-4 border-t border-line flex items-center justify-center gap-1.5 text-[13px]">
          <span className="text-muted">
            {isRegister ? 'Already have an account?' : 'New to COACH?'}
          </span>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setFieldErrors({});
              setIsForgotMode(false);
              setActiveMode(isRegister ? 'login' : 'register');
            }}
            className="font-semibold text-accent hover:underline rounded px-1 py-0.5 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {isRegister ? 'Log in' : 'Sign up'}
          </button>
        </footer>
      ) : (
        <footer className="mt-6 pt-5 border-t border-line space-y-2.5">
          <p className="text-center text-[13px] text-muted">
            {isRegister ? 'Already have an account?' : 'New to COACH?'}
          </p>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setFieldErrors({});
              setIsForgotMode(false);
              setActiveMode(isRegister ? 'login' : 'register');
            }}
            className="w-full h-11 rounded-xl bg-accent-tint border border-accent/40 text-accent text-[14px] font-semibold tracking-[-0.01em] flex items-center justify-center hover:brightness-95 active:scale-[0.99] transition-[filter,transform] touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            {isRegister ? 'Log in' : 'Sign up'}
          </button>
        </footer>
      )}
    </div>
  );
}
