'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, MotionConfig } from 'framer-motion';
import { Eye, EyeOff, Loader2, Lock, User } from 'lucide-react';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  validatePassword,
  validateUsername,
} from '@/lib/auth-helpers';

export function AuthForm() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const usernameCheck = validateUsername(username);
    if (!usernameCheck.valid) {
      setError(usernameCheck.error ?? 'Invalid username.');
      return;
    }

    const passwordCheck = validatePassword(password, {
      requireStrength: mode === 'register',
    });
    if (!passwordCheck.valid) {
      setError(passwordCheck.error ?? 'Invalid password.');
      return;
    }

    setLoading(true);

    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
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
        setError(payload.error || 'Authentication failed.');
        return;
      }

      router.replace('/');
      router.refresh();
    } catch {
      setError('Network error. Check connection and retry.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-[380px] rounded-2xl bg-surface border border-line p-6 [box-shadow:var(--shadow-nav)]"
      >
        <div className="flex items-center justify-between mb-6 gap-2">
          <div className="flex items-center gap-2.5 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/logo-square.png"
              alt="COACH logo"
              width={36}
              height={36}
              className="w-9 h-9 rounded-xl object-cover border border-line shadow-xs"
            />
            <div className="font-display text-[17px] font-semibold tracking-tight text-ink">
              COACH
            </div>
          </div>
          <span className="text-[11px] font-medium text-muted text-right">
            Training &amp; Nutrition
          </span>
        </div>

        <div className="grid grid-cols-2 p-1 rounded-xl bg-elevated border border-line mb-5 gap-1">
          {(['login', 'register'] as const).map((tab) => {
            const active = mode === tab;
            return (
              <button
                key={tab}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setMode(tab);
                  setError(null);
                }}
                className={`min-h-12 rounded-lg text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-surface text-ink border border-line-strong font-semibold'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {tab === 'login' ? 'Sign In' : 'Register'}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="username"
              className="block text-[12px] font-medium text-muted mb-1.5"
            >
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="username"
                name="username"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="username"
                required
                minLength={USERNAME_MIN_LENGTH}
                maxLength={USERNAME_MAX_LENGTH}
                pattern="[a-zA-Z0-9_]{3,32}"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="athlete_handle"
                className="w-full h-12 pl-10 pr-3.5 rounded-xl bg-elevated border border-line text-[14px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent transition-colors"
              />
            </div>
            {mode === 'register' && (
              <p className="mt-1 text-[11px] text-muted">
                3 to 32 letters, numbers, or underscores
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-[12px] font-medium text-muted mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={PASSWORD_MIN_LENGTH}
                maxLength={PASSWORD_MAX_LENGTH}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full h-12 pl-10 pr-12 rounded-xl bg-elevated border border-line text-[14px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-0 top-0 w-12 h-12 flex items-center justify-center text-muted hover:text-ink"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {mode === 'register' && (
              <p className="mt-1 text-[11px] text-muted">
                Min 8 characters with a letter and number
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-danger/10 border border-danger/30 px-3.5 py-2.5 text-[12px] text-danger leading-snug"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-xl bg-accent text-on-accent text-[14px] font-semibold tracking-tight flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.99] transition-all disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{mode === 'login' ? 'Signing In…' : 'Creating Account…'}</span>
              </>
            ) : (
              <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
            )}
          </button>
        </form>
      </motion.div>
    </MotionConfig>
  );
}
