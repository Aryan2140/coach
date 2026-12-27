'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, RotateCcw } from 'lucide-react';
import { CoachAiIcon } from '@/components/ui/CoachAiIcon';
import { useAppData, useWorkoutSession } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { purgeAllAppDataCache } from '@/lib/appDataCache';
import {
  formatQuotaResetLocalTime,
  GEMINI_DAILY_LIMIT,
  GEMINI_LOW_QUOTA_WARNING_THRESHOLD,
} from '@/lib/geminiRateLimit';
import { purgeAllOfflineWorkoutStorage } from '@/lib/offlineWorkoutQueue';
import { replayOnboardingTour } from '@/lib/onboardingTour';

interface AiQuotaState {
  used: number;
  limit: number;
  remaining: number;
  resetAt: string;
}

export function AccountSection() {
  const router = useRouter();
  const { profile, updateDisplayName, setActiveWorkoutLogId } = usePreferences();
  const { userId } = useAppData();
  const { setLoggedSlots, setSlotOverrides, resetCursor } = useWorkoutSession();

  const resolvedProfileName = profile?.display_name ?? profile?.username ?? '';
  const [displayNameDraft, setDisplayNameDraft] = useState<string | null>(null);
  const displayName = displayNameDraft ?? resolvedProfileName;
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [aiQuota, setAiQuota] = useState<AiQuotaState | null>(null);
  const [loadingQuota, setLoadingQuota] = useState(true);
  const [quotaError, setQuotaError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadQuota = async () => {
      try {
        const res = await fetch('/api/ai/quota', { cache: 'no-store' });
        if (!res.ok) {
          if (!cancelled) setQuotaError(true);
          return;
        }
        const data = (await res.json()) as AiQuotaState;
        if (!cancelled && typeof data.remaining === 'number') {
          setAiQuota(data);
          setQuotaError(false);
        } else if (!cancelled) {
          setQuotaError(true);
        }
      } catch {
        if (!cancelled) setQuotaError(true);
      } finally {
        if (!cancelled) setLoadingQuota(false);
      }
    };
    void loadQuota();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!profile?.id || !trimmed) return;
    setSavingProfile(true);
    setProfileSaved(false);
    try {
      const ok = await updateDisplayName(trimmed);
      if (ok) {
        setDisplayNameDraft(null);
        setProfileSaved(true);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    purgeAllOfflineWorkoutStorage(userId);
    purgeAllAppDataCache();
    setActiveWorkoutLogId(null);
    setLoggedSlots({});
    setSlotOverrides({});
    resetCursor();
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
    router.refresh();
  };

  const quotaLimit = aiQuota?.limit ?? GEMINI_DAILY_LIMIT;
  const quotaRemaining = aiQuota?.remaining ?? null;
  const quotaPct =
    quotaRemaining !== null
      ? Math.max(0, Math.min(100, Math.round((quotaRemaining / quotaLimit) * 100)))
      : 0;
  const isLowQuota =
    quotaRemaining !== null && quotaRemaining <= GEMINI_LOW_QUOTA_WARNING_THRESHOLD;
  const canSaveDisplayName =
    Boolean(profile?.id) &&
    displayName.trim().length > 0 &&
    displayName.trim() !== resolvedProfileName.trim();

  return (
    <section className="rounded-2xl bg-surface border border-line p-4 space-y-4">
      <h2 className="text-[13px] font-semibold text-ink">
        Account &amp; Session
      </h2>

      <form onSubmit={handleSaveDisplayName} className="space-y-3">
        <div className="rounded-xl bg-elevated border border-line p-3.5">
          <div className="text-[11px] font-medium text-muted">Handle</div>
          <div className="text-[14px] font-medium text-accent mt-0.5">
            @{profile?.username ?? 'athlete'}
          </div>
        </div>

        <div className="rounded-xl bg-elevated border border-line p-3.5">
          <label
            htmlFor="account-display-name"
            className="block text-[11px] font-medium text-muted mb-1"
          >
            Display Name
          </label>
          <div className="flex items-center gap-2">
            <input
              id="account-display-name"
              type="text"
              value={displayName}
              onChange={(e) => {
                setDisplayNameDraft(e.target.value);
                setProfileSaved(false);
              }}
              className="flex-1 min-h-12 bg-transparent text-[14px] text-ink focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingProfile || !canSaveDisplayName}
              className="px-4 h-12 rounded-xl bg-surface border border-line-strong text-[13px] font-medium text-ink disabled:opacity-50"
            >
              {savingProfile ? 'Saving…' : profileSaved ? 'Saved' : 'Update'}
            </button>
          </div>
        </div>
      </form>

      {/* Daily AI Requests Quota Card */}
      <div
        data-testid="account-ai-quota-card"
        className="rounded-xl bg-elevated border border-line p-3.5 space-y-2.5 tabular-nums"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-ink">
            <CoachAiIcon className="w-3.5 h-3.5 text-accent shrink-0" />
            <span>AI Requests Available</span>
          </div>
          <span
            className={`text-[12.5px] font-semibold ${
              quotaError
                ? 'text-muted'
                : isLowQuota
                ? 'text-danger'
                : 'text-accent'
            }`}
          >
            {loadingQuota
              ? 'Loading...'
              : quotaRemaining !== null
              ? `${quotaRemaining} / ${quotaLimit}`
              : `-- / ${quotaLimit}`}
          </span>
        </div>

        <div className="h-2 rounded-full bg-control border border-line overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              isLowQuota ? 'bg-danger' : 'bg-accent'
            }`}
            style={{ width: `${quotaPct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
          <span>
            {quotaError
              ? 'Quota unavailable right now'
              : 'Shared across Coach AI, macro estimates, and split plans'}
          </span>
          {aiQuota?.resetAt && (
            <span className="shrink-0 font-medium text-ink/80">
              Resets {formatQuotaResetLocalTime(aiQuota.resetAt)}
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => replayOnboardingTour(userId)}
        className="w-full h-11 rounded-xl bg-elevated border border-line text-ink text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:border-accent/45 transition-colors"
      >
        <RotateCcw className="w-4 h-4 text-accent" aria-hidden="true" />
        <span>Replay App Tour</span>
      </button>

      <button
        type="button"
        onClick={handleSignOut}
        disabled={signingOut}
        className="w-full h-12 rounded-xl bg-danger/12 border border-danger/35 text-danger text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-danger/20 transition-colors disabled:opacity-50"
      >
        <LogOut className="w-4 h-4" />
        <span>{signingOut ? 'Signing out…' : 'Sign Out'}</span>
      </button>

      <details className="pt-2 border-t border-line text-[11px] text-muted">
        <summary className="cursor-pointer select-none font-medium text-muted hover:text-ink transition-colors">
          Licenses &amp; Attributions
        </summary>
        <div className="mt-2 space-y-2 leading-relaxed">
          <p>
            3D exercise models, animations, and web player: MIT License, Copyright (c) 2026 Mustafa Cihat Aykaş.
          </p>
          <p>
            3D gym equipment meshes (gym3d): MIT License, Copyright (c) 2026 devteamdrew.
          </p>
          <p>
            Exercise demonstrations are for general reference only and are not medical advice.
          </p>
        </div>
      </details>
    </section>
  );
}
