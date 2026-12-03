'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Edit3,
  Flame,
  Layers,
  LogOut,
  Plus,
  Scale,
  Share2,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { SplitBuilderModal } from '@/components/workout/SplitBuilderModal';
import { SplitShareModal } from '@/components/settings/SplitShareModal';
import { NutritionSettingsPanel, accentHex } from '@/components/nutrition/NutritionSettingsPanel';
import { createClient } from '@/lib/supabase/client';
import { formatRecurrenceSummary } from '@/lib/schedule';
import type {
  Exercise,
  Split,
  SplitExercise,
} from '@/types/database';

type SettingsTab = 'units' | 'nutrition' | 'splits' | 'account';

export function SettingsView({
  initialSplits = [],
  initialSplitExercises = [],
  initialExercises = [],
}: {
  initialSplits?: Split[];
  initialSplitExercises?: SplitExercise[];
  initialExercises?: Exercise[];
}) {
  const router = useRouter();
  const {
    profile,
    preferences,
    isSaving,
    saveError,
    updatePreferences,
    toggleMassUnit,
    toggleEnergyUnit,
  } = usePreferences();

  const [activeTab, setActiveTab] = useState<SettingsTab>('units');

  // Splits & Exercise library state
  const [splits, setSplits] = useState<Split[]>(initialSplits);
  const [splitExercises, setSplitExercises] = useState<SplitExercise[]>(initialSplitExercises);
  const [exercises, setExercises] = useState<Exercise[]>(initialExercises);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingSplit, setEditingSplit] = useState<Split | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [shareState, setShareState] = useState<{
    mode: 'export' | 'import' | null;
    split: Split | null;
  }>({ mode: null, split: null });

  // Account state
  const [displayName, setDisplayName] = useState(
    profile?.display_name ?? profile?.username ?? ''
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const massMode: 'kg' | 'lbs' | 'both' =
    preferences.show_kg && preferences.show_lbs
      ? 'both'
      : preferences.show_lbs
      ? 'lbs'
      : 'kg';

  const energyMode: 'kcal' | 'kj' | 'both' =
    preferences.show_kcal && preferences.show_kj
      ? 'both'
      : preferences.show_kj
      ? 'kj'
      : 'kcal';

  const setMassMode = async (mode: 'kg' | 'lbs' | 'both') => {
    if (mode === 'kg') {
      await updatePreferences({ show_kg: true, show_lbs: false, primary_mass_unit: 'kg' });
    } else if (mode === 'lbs') {
      await updatePreferences({ show_kg: false, show_lbs: true, primary_mass_unit: 'lbs' });
    } else {
      await updatePreferences({ show_kg: true, show_lbs: true });
    }
  };

  const setEnergyMode = async (mode: 'kcal' | 'kj' | 'both') => {
    if (mode === 'kcal') {
      await updatePreferences({ show_kcal: true, show_kj: false, primary_energy_unit: 'kcal' });
    } else if (mode === 'kj') {
      await updatePreferences({ show_kcal: false, show_kj: true, primary_energy_unit: 'kj' });
    } else {
      await updatePreferences({ show_kcal: true, show_kj: true });
    }
  };

  const handleDeleteSplit = async (splitId: string) => {
    const supabase = createClient();
    const { error } = await supabase.from('splits').delete().eq('id', splitId);
    if (!error) {
      setSplits((prev) => prev.filter((s) => s.id !== splitId));
      setSplitExercises((prev) => prev.filter((se) => se.split_id !== splitId));
      setConfirmDeleteId(null);
      router.refresh();
    }
  };

  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.id) return;
    setSavingProfile(true);
    setProfileSaved(false);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from('profiles')
        .update({ display_name: displayName.trim() || profile.username })
        .eq('id', profile.id);
      if (!error) {
        setProfileSaved(true);
        router.refresh();
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
    router.refresh();
  };

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'units', label: 'Units', icon: Scale },
    { id: 'nutrition', label: 'Nutrition', icon: Flame },
    { id: 'splits', label: 'Splits', icon: Layers },
    { id: 'account', label: 'Account', icon: User },
  ];

  return (
    <AppShell
      title="Settings"
      subtitle="Units · Nutrition · Splits · Account"
      rightSlot={
        isSaving ? (
          <span className="text-[10px] font-mono text-[#00E5FF] uppercase tracking-wider">
            Syncing
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#8E8E98]">
            <Check className="w-3 h-3 text-[#B8FF3B]" />
            Synced
          </span>
        )
      }
    >
      <div className="space-y-4">
        {saveError && (
          <div className="rounded-xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/30 px-4 py-2.5 text-[12px] text-[#FF5A5F]">
            {saveError}
          </div>
        )}

        {/* Categorised Settings Tabs */}
        <div className="grid grid-cols-4 gap-1.5 p-1 rounded-2xl bg-[#141418] border border-white/[0.08]">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`h-10 rounded-xl text-[12px] font-medium flex items-center justify-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[#0A0A0C] border border-white/[0.12] text-[#00E5FF]'
                    : 'text-[#8E8E98] hover:text-[#F5F5F7]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: UNITS & DISPLAY */}
        {activeTab === 'units' && (
          <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
                Units & Display
              </h2>
              <span className="text-[11px] font-mono text-[#00E5FF]">1 kcal = 4.184 kJ</span>
            </div>

            {/* Mass Units */}
            <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#F5F5F7]">Mass Units</span>
                <UnitDisplay type="mass" value={100} className="text-[13px]" />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'kg', label: 'kg Only' },
                    { id: 'lbs', label: 'lbs Only' },
                    { id: 'both', label: 'Both' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMassMode(opt.id)}
                    className={`h-10 rounded-xl border text-[12px] font-mono font-medium transition-colors ${
                      massMode === opt.id
                        ? 'bg-[#00E5FF]/15 border-[#00E5FF]/50 text-[#00E5FF]'
                        : 'bg-[#141418] border-white/[0.07] text-[#8E8E98]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => toggleMassUnit('kg')}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-mono flex items-center justify-between ${
                    preferences.show_kg
                      ? 'bg-[#141418] border-[#00E5FF]/35 text-[#F5F5F7]'
                      : 'bg-[#141418]/50 border-white/[0.06] text-[#8E8E98]'
                  }`}
                >
                  <span>Show kg</span>
                  <span>{preferences.show_kg ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleMassUnit('lbs')}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-mono flex items-center justify-between ${
                    preferences.show_lbs
                      ? 'bg-[#141418] border-[#00E5FF]/35 text-[#F5F5F7]'
                      : 'bg-[#141418]/50 border-white/[0.06] text-[#8E8E98]'
                  }`}
                >
                  <span>Show lbs</span>
                  <span>{preferences.show_lbs ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              {preferences.show_kg && preferences.show_lbs && (
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] font-mono text-[#8E8E98]">Primary Input Unit</span>
                  <div className="inline-flex rounded-lg bg-[#141418] border border-white/[0.08] p-0.5">
                    {(['kg', 'lbs'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => updatePreferences({ primary_mass_unit: u })}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono ${
                          preferences.primary_mass_unit === u
                            ? 'bg-[#00E5FF] text-[#0A0A0C] font-semibold'
                            : 'text-[#8E8E98]'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Energy Units */}
            <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-[#F5F5F7]">Energy Units</span>
                <UnitDisplay type="energy" value={2400} className="text-[13px]" />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'kcal', label: 'kcal Only' },
                    { id: 'kj', label: 'kJ Only' },
                    { id: 'both', label: 'Both' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEnergyMode(opt.id)}
                    className={`h-10 rounded-xl border text-[12px] font-mono font-medium transition-colors ${
                      energyMode === opt.id
                        ? 'bg-[#B8FF3B]/15 border-[#B8FF3B]/50 text-[#B8FF3B]'
                        : 'bg-[#141418] border-white/[0.07] text-[#8E8E98]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => toggleEnergyUnit('kcal')}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-mono flex items-center justify-between ${
                    preferences.show_kcal
                      ? 'bg-[#141418] border-[#B8FF3B]/35 text-[#F5F5F7]'
                      : 'bg-[#141418]/50 border-white/[0.06] text-[#8E8E98]'
                  }`}
                >
                  <span>Show kcal</span>
                  <span>{preferences.show_kcal ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleEnergyUnit('kj')}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-mono flex items-center justify-between ${
                    preferences.show_kj
                      ? 'bg-[#141418] border-[#B8FF3B]/35 text-[#F5F5F7]'
                      : 'bg-[#141418]/50 border-white/[0.06] text-[#8E8E98]'
                  }`}
                >
                  <span>Show kJ</span>
                  <span>{preferences.show_kj ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              {preferences.show_kcal && preferences.show_kj && (
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] font-mono text-[#8E8E98]">Primary Input Unit</span>
                  <div className="inline-flex rounded-lg bg-[#141418] border border-white/[0.08] p-0.5">
                    {(['kcal', 'kj'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => updatePreferences({ primary_energy_unit: u })}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono ${
                          preferences.primary_energy_unit === u
                            ? 'bg-[#B8FF3B] text-[#0A0A0C] font-semibold'
                            : 'text-[#8E8E98]'
                        }`}
                      >
                        {u === 'kj' ? 'kJ' : 'kcal'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 2: NUTRITION MODE & CUSTOM TRACKERS */}
        {activeTab === 'nutrition' && <NutritionSettingsPanel />}

        {/* TAB 3: SPLIT & ROUTINE MANAGER + WORKOUT SHARING */}
        {activeTab === 'splits' && (
          <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
                Splits & Sharing ({splits.length})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShareState({ mode: 'import', split: null })}
                  className="h-8 px-2.5 rounded-lg bg-[#0A0A0C] border border-white/[0.10] text-[#F5F5F7] text-[11px] font-mono inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5 text-[#00E5FF]" />
                  <span>Import</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingSplit(null);
                    setBuilderOpen(true);
                  }}
                  className="h-8 px-2.5 rounded-lg bg-[#9D6BFF] text-[#0A0A0C] text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Split</span>
                </button>
              </div>
            </div>

            {splits.length === 0 ? (
              <div className="rounded-xl bg-[#0A0A0C] border border-dashed border-white/[0.10] p-4 text-[12px] text-[#8E8E98] flex items-center justify-between">
                <span>No splits configured yet.</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingSplit(null);
                    setBuilderOpen(true);
                  }}
                  className="text-[#00E5FF] font-mono"
                >
                  + Create Split
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {splits.map((s) => {
                  const rows = splitExercises.filter((se) => se.split_id === s.id);
                  const activeCount = rows.filter((r) => r.is_active).length;
                  const archivedCount = rows.length - activeCount;

                  return (
                    <div
                      key={s.id}
                      className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{
                                backgroundColor: accentHex(s.accent_color),
                              }}
                            />
                            <span className="text-[14px] font-semibold text-[#F5F5F7] truncate">
                              {s.name}
                            </span>
                            {s.short_enabled && (
                              <span className="px-1.5 py-0.5 rounded bg-[#B8FF3B]/15 text-[#B8FF3B] text-[9px] font-mono uppercase">
                                Short Ready
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-[#8E8E98] mt-1">
                            {formatRecurrenceSummary(s)} · {activeCount} active
                            {archivedCount > 0 ? ` · ${archivedCount} archived` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShareState({ mode: 'export', split: s })}
                            aria-label={`Export ${s.name}`}
                            className="w-8 h-8 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98] hover:text-[#00E5FF]"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSplit(s);
                              setBuilderOpen(true);
                            }}
                            aria-label={`Edit ${s.name}`}
                            className="w-8 h-8 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98] hover:text-[#F5F5F7]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId((prev) => (prev === s.id ? null : s.id))
                            }
                            aria-label={`Delete ${s.name}`}
                            className="w-8 h-8 rounded-lg bg-[#141418] border border-white/[0.07] flex items-center justify-center text-[#8E8E98] hover:text-[#FF5A5F]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {confirmDeleteId === s.id && (
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-[#FF5A5F]/10 border border-[#FF5A5F]/35 px-3 py-2">
                          <span className="text-[11px] font-mono text-[#FF5A5F]">
                            Delete split? Past workout logs stay intact.
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded text-[11px] font-mono text-[#8E8E98]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSplit(s.id)}
                              className="px-2.5 py-1 rounded bg-[#FF5A5F] text-[#0A0A0C] text-[11px] font-semibold"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: ACCOUNT & SESSION */}
        {activeTab === 'account' && (
          <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-4">
            <h2 className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
              Account & Session
            </h2>

            <form onSubmit={handleSaveDisplayName} className="space-y-3">
              <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3">
                <div className="text-[10px] font-mono uppercase text-[#8E8E98]">Handle</div>
                <div className="text-[14px] font-mono text-[#00E5FF] mt-0.5">
                  @{profile?.username ?? 'athlete'}
                </div>
              </div>

              <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3">
                <label className="block text-[10px] font-mono uppercase text-[#8E8E98] mb-1">
                  Display Name
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="flex-1 bg-transparent text-[14px] text-[#F5F5F7] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-3 h-8 rounded-lg bg-[#141418] border border-white/[0.10] text-[12px] font-medium text-[#F5F5F7]"
                  >
                    {savingProfile ? 'Saving…' : profileSaved ? 'Saved' : 'Update'}
                  </button>
                </div>
              </div>
            </form>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="w-full h-11 rounded-xl bg-[#FF5A5F]/12 border border-[#FF5A5F]/35 text-[#FF5A5F] text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#FF5A5F]/20 transition-colors disabled:opacity-50"
            >
              <LogOut className="w-4 h-4" />
              <span>{signingOut ? 'Signing out…' : 'Sign Out'}</span>
            </button>
          </section>
        )}
      </div>

      {/* Custom Split & Routine Builder Modal */}
      {builderOpen && (
        <SplitBuilderModal
          isOpen={builderOpen}
          editingSplit={editingSplit}
          existingSplitExercises={
            editingSplit
              ? splitExercises.filter((se) => se.split_id === editingSplit.id)
              : []
          }
          exercises={exercises}
          onClose={() => {
            setBuilderOpen(false);
            setEditingSplit(null);
          }}
          onExerciseCreated={(ex) => setExercises((prev) => [...prev, ex])}
          onSaved={({ split, splitExercises: savedRows }) => {
            setSplits((prev) => {
              const exists = prev.some((s) => s.id === split.id);
              return exists ? prev.map((s) => (s.id === split.id ? split : s)) : [...prev, split];
            });
            setSplitExercises((prev) => [
              ...prev.filter((se) => se.split_id !== split.id),
              ...savedRows,
            ]);
            setBuilderOpen(false);
            setEditingSplit(null);
            router.refresh();
          }}
        />
      )}

      {/* Split Share Export / Import Modal */}
      <SplitShareModal
        mode={shareState.mode}
        split={shareState.split}
        splitExercises={
          shareState.split
            ? splitExercises.filter((se) => se.split_id === shareState.split!.id)
            : []
        }
        exercises={exercises}
        onClose={() => setShareState({ mode: null, split: null })}
        onImported={({ split, splitExercises: rows, createdCustomExercises }) => {
          if (createdCustomExercises.length > 0) {
            setExercises((prev) => [...prev, ...createdCustomExercises]);
          }
          setSplits((prev) => [...prev, split]);
          setSplitExercises((prev) => [...prev, ...rows]);
          setShareState({ mode: null, split: null });
          router.refresh();
        }}
      />
    </AppShell>
  );
}
