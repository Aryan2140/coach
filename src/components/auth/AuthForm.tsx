'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Eye, EyeOff, Loader2, Lock, User } from 'lucide-react';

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
    setLoading(true);

    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const payload = await res.json();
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
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="w-full max-w-[380px] rounded-2xl bg-surface border border-line p-6 [box-shadow:var(--shadow-nav)]"
    >
      {/* Brand Mark */}
      <div className="flex items-center justify-between mb-6 gap-2">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-xl bg-canvas border border-line-strong flex items-center justify-center">
            <span className="w-3.5 h-1 rounded-full bg-accent shadow-[0_0_10px_var(--accent-cyan)]" />
          </div>
          <div>
            <div className="font-display text-[17px] font-semibold tracking-tight text-ink">
              COACH
            </div>
          </div>
        </div>
        <span className="text-[10px] font-mono uppercase tracking-widest text-muted text-right">
          The no-nonsense gym partner
        </span>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 p-1 rounded-xl bg-canvas border border-line mb-5">
        {(['login', 'register'] as const).map((tab) => {
          const active = mode === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setMode(tab);
                setError(null);
              }}
              className={`h-9 rounded-lg text-[13px] font-medium transition-colors ${
                active
                  ? 'bg-surface text-ink border border-line-strong'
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
            className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1.5"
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
              minLength={3}
              maxLength={32}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="athlete_handle"
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-canvas border border-line-strong text-[14px] text-ink placeholder:text-muted/50 focus:outline-none focus:border-accent/60 transition-colors"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-[11px] font-mono uppercase tracking-wider text-muted mb-1.5"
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
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-11 pl-10 pr-10 rounded-xl bg-canvas border border-line-strong text-[14px] text-ink placeholder:text-muted/50 focus:outline-none focus:border-accent/60 transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-muted hover:text-ink"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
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
          className="w-full h-11 rounded-xl bg-accent text-on-accent text-[14px] font-semibold tracking-tight flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.99] transition-all disabled:opacity-60"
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
  );
}
