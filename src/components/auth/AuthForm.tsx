'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Eye, EyeOff, Loader2 } from 'lucide-react';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_REGEX,
  normalizeUsername,
  validatePassword,
  validateUsername,
} from '@/lib/auth-helpers';

interface AuthFormProps {
  mode?: 'login' | 'register';
}

export function AuthForm({ mode = 'login' }: AuthFormProps) {
  const router = useRouter();
  const isRegister = mode === 'register';

  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    username?: string;
    password?: string;
    confirmPassword?: string;
  }>({});

  const normalizedHandle = normalizeUsername(username);
  const hasMinLen = password.length >= PASSWORD_MIN_LENGTH;
  const hasLetterAndNumber = /[A-Za-z]/.test(password) && /\d/.test(password);
  const usernameLooksValid = USERNAME_REGEX.test(normalizedHandle);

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

      router.replace('/');
      router.refresh();
    } catch {
      setError('Connection failed. Check your network and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full">
      <header className="mb-8">
        <h1 className="font-display text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-ink text-balance">
          {isRegister ? 'Create your account' : 'Sign in to COACH'}
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-muted text-pretty">
          {isRegister
            ? 'Pick a handle and password to start logging training and macros.'
            : 'Enter your handle and password to open your training log.'}
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {/* Username */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="auth-username"
              className="block text-[13px] font-medium text-ink"
            >
              Username
            </label>
            {isRegister && username.length > 0 && (
              <span
                className={`text-[12px] tabular-nums transition-colors ${
                  usernameLooksValid ? 'text-accent' : 'text-muted'
                }`}
              >
                {usernameLooksValid ? 'Available format' : '3–32 letters, numbers, or _'}
              </span>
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
            placeholder="alex_lifts…"
            className={`w-full h-12 px-3.5 rounded-xl bg-surface border text-[15px] text-ink placeholder:text-muted/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent ${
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
          <label
            htmlFor="auth-password"
            className="block text-[13px] font-medium text-ink"
          >
            Password
          </label>
          <div className="relative">
            <input
              ref={passwordRef}
              id="auth-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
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
              className={`w-full h-12 pl-3.5 pr-12 rounded-xl bg-surface border text-[15px] text-ink placeholder:text-muted/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent ${
                fieldErrors.password
                  ? 'border-danger focus-visible:ring-danger'
                  : 'border-line hover:border-line-strong'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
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
              className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[12px]"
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
              className={`w-full h-12 px-3.5 rounded-xl bg-surface border text-[15px] text-ink placeholder:text-muted/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent ${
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
          className="w-full h-12 rounded-xl bg-accent text-on-accent text-[15px] font-semibold tracking-[-0.01em] flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.99] transition-[filter,transform,opacity] touch-manipulation disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>{isRegister ? 'Creating account…' : 'Signing in…'}</span>
            </>
          ) : (
            <span>{isRegister ? 'Create Account' : 'Sign In'}</span>
          )}
        </button>
      </form>

      <footer className="mt-7 pt-6 border-t border-line flex items-center justify-between gap-4 text-[13px]">
        <span className="text-muted">
          {isRegister ? 'Already have an account?' : 'New to COACH?'}
        </span>
        <Link
          href={isRegister ? '/login' : '/signup'}
          className="font-semibold text-ink hover:text-accent transition-colors rounded-md px-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {isRegister ? 'Sign in' : 'Create account'}
        </Link>
      </footer>
    </div>
  );
}
