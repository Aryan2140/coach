'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut, RotateCcw } from 'lucide-react';
import { useAppData, useWorkoutSession } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { purgeAllAppDataCache } from '@/lib/appDataCache';
import { purgeAllOfflineWorkoutStorage } from '@/lib/offlineWorkoutQueue';
import { replayOnboardingTour } from '@/lib/onboardingTour';

export function AccountSection() {
  const router = useRouter();
  const { profile, updateDisplayName, setActiveWorkoutLogId } = usePreferences();
  const { userId } = useAppData();
  const { setLoggedSlots, setSlotOverrides, resetCursor } = useWorkoutSession();

  const [displayName, setDisplayName] = useState(
    profile?.display_name ?? profile?.username ?? ''
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.id) return;
    setSavingProfile(true);
    setProfileSaved(false);
    try {
      const ok = await updateDisplayName(displayName);
      if (ok) setProfileSaved(true);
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
              onChange={(e) => setDisplayName(e.target.value)}
              className="flex-1 min-h-12 bg-transparent text-[14px] text-ink focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 h-12 rounded-xl bg-surface border border-line-strong text-[13px] font-medium text-ink"
            >
              {savingProfile ? 'Saving…' : profileSaved ? 'Saved' : 'Update'}
            </button>
          </div>
        </div>
      </form>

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
    </section>
  );
}
