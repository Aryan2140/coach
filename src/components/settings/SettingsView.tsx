'use client';

import React, { useMemo, useState } from 'react';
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
import { createClient } from '@/lib/supabase/client';
import { formatRecurrenceSummary } from '@/lib/schedule';
import { formatNumber, kcalToKj, kjToKcal } from '@/lib/units';
import type {
  AccentColor,
  CustomNutrientDefinition,
  Exercise,
  NutritionMode,
  Split,
  SplitExercise,
} from '@/types/database';

type SettingsTab = 'units' | 'nutrition' | 'splits' | 'account';

const COLOR_OPTIONS: Array<{ id: AccentColor; hex: string }> = [
  { id: 'cyan', hex: '#00E5FF' },
  { id: 'lime', hex: '#B8FF3B' },
  { id: 'coral', hex: '#FF5A5F' },
  { id: 'violet', hex: '#9D6BFF' },
];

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

  // Custom nutrition tracker state
  const [newLabel, setNewLabel] = useState('');
  const [newUnit, setNewUnit] = useState('g');
  const [newTarget, setNewTarget] = useState('35');
  const [newColor, setNewColor] = useState<AccentColor>('lime');

  // Account state
  const [displayName, setDisplayName] = useState(
    profile?.display_name ?? profile?.username ?? ''
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const fiberTracked = useMemo(
    () => (preferences.custom_nutrients ?? []).some((n) => n.key === 'fiber_g'),
    [preferences.custom_nutrients]
  );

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

  const handleToggleFiber = async () => {
    const current = preferences.custom_nutrients ?? [];
    if (fiberTracked) {
      await updatePreferences({
        custom_nutrients: current.filter((n) => n.key !== 'fiber_g'),
      });
    } else {
      await updatePreferences({
        custom_nutrients: [
          ...current,
          { key: 'fiber_g', label: 'Fibre', unit: 'g', target: 35, color: 'lime' },
        ],
      });
    }
  };

  const handleAddCustomNutrient = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = newLabel.trim();
    if (!label) return;
    const key = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const target = Math.max(0, Number(newTarget) || 0);
    const nextList: CustomNutrientDefinition[] = [
      ...(preferences.custom_nutrients ?? []).filter((n) => n.key !== key),
      { key, label, unit: newUnit.trim() || 'g', target, color: newColor },
    ];
    await updatePreferences({ custom_nutrients: nextList });
    setNewLabel('');
  };

  const handleRemoveCustomNutrient = async (key: string) => {
    await updatePreferences({
      custom_nutrients: (preferences.custom_nutrients ?? []).filter((n) => n.key !== key),
    });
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

  const displayEnergyTarget =
    preferences.primary_energy_unit === 'kj'
      ? Math.round(kcalToKj(preferences.daily_energy_target_kcal))
      : Math.round(preferences.daily_energy_target_kcal);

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
        {activeTab === 'nutrition' && (
          <div className="space-y-4">
            <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-4">
              <h2 className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
                Nutrition Mode
              </h2>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'meal_plan', label: 'Daily Meal Builder' },
                    { id: 'overall_macros', label: 'Overall Macros Only' },
                  ] as { id: NutritionMode; label: string }[]
                ).map((opt) => {
                  const active = preferences.nutrition_mode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updatePreferences({ nutrition_mode: opt.id })}
                      className={`h-11 px-3 rounded-xl border text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-[#9D6BFF]/15 border-[#9D6BFF]/50 text-[#F5F5F7]'
                          : 'bg-[#0A0A0C] border-white/[0.07] text-[#8E8E98]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3">
                  <label className="block text-[10px] font-mono uppercase text-[#8E8E98] mb-1">
                    Energy ({preferences.primary_energy_unit === 'kj' ? 'kJ' : 'kcal'})
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={displayEnergyTarget}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      const baseKcal =
                        preferences.primary_energy_unit === 'kj' ? kjToKcal(val) : val;
                      updatePreferences({ daily_energy_target_kcal: Number(baseKcal.toFixed(2)) });
                    }}
                    className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                  />
                </div>

                <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3">
                  <label className="block text-[10px] font-mono uppercase text-[#00E5FF] mb-1">
                    Protein (g)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={preferences.daily_protein_target_g}
                    onChange={(e) =>
                      updatePreferences({
                        daily_protein_target_g: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                  />
                </div>

                <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3">
                  <label className="block text-[10px] font-mono uppercase text-[#B8FF3B] mb-1">
                    Carbs (g)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={preferences.daily_carbs_target_g}
                    onChange={(e) =>
                      updatePreferences({
                        daily_carbs_target_g: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                  />
                </div>

                <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3">
                  <label className="block text-[10px] font-mono uppercase text-[#FF5A5F] mb-1">
                    Fat (g)
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    value={preferences.daily_fat_target_g}
                    onChange={(e) =>
                      updatePreferences({
                        daily_fat_target_g: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                  />
                </div>
              </div>
            </section>

            {/* Fibre Quick Toggle + Custom Tracked Nutrients */}
            <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
                  Tracked Nutrients
                </h2>
                <button
                  type="button"
                  onClick={handleToggleFiber}
                  className={`px-3 h-7 rounded-lg border text-[11px] font-mono transition-colors ${
                    fiberTracked
                      ? 'bg-[#B8FF3B]/15 border-[#B8FF3B]/45 text-[#B8FF3B]'
                      : 'bg-[#0A0A0C] border-white/[0.07] text-[#8E8E98]'
                  }`}
                >
                  {fiberTracked ? 'Fibre: ON (35g)' : '+ Enable Fibre'}
                </button>
              </div>

              {(preferences.custom_nutrients ?? []).length > 0 && (
                <div className="space-y-2">
                  {preferences.custom_nutrients.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0A0A0C] border border-white/[0.07]"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              COLOR_OPTIONS.find((c) => c.id === item.color)?.hex ?? '#00E5FF',
                          }}
                        />
                        <span className="text-[13px] font-medium text-[#F5F5F7]">{item.label}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[12px] font-mono text-[#8E8E98] tabular-nums">
                          {formatNumber(item.target, 0)} {item.unit}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomNutrient(item.key)}
                          aria-label={`Remove ${item.label}`}
                          className="text-[#8E8E98] hover:text-[#FF5A5F] p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddCustomNutrient} className="space-y-2.5 pt-1">
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    placeholder="Nutrient (Sodium, Creatine…)"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    className="col-span-6 h-10 px-3 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E98]/50 focus:outline-none focus:border-[#00E5FF]/50"
                  />
                  <input
                    type="number"
                    inputMode="decimal"
                    placeholder="Target"
                    value={newTarget}
                    onChange={(e) => setNewTarget(e.target.value)}
                    className="col-span-3 h-10 px-2.5 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] font-mono text-[#F5F5F7] focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="g/mg"
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    className="col-span-3 h-10 px-2.5 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] font-mono text-[#F5F5F7] focus:outline-none"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {COLOR_OPTIONS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setNewColor(c.id)}
                        aria-label={`Accent ${c.id}`}
                        className={`w-7 h-7 rounded-lg border flex items-center justify-center ${
                          newColor === c.id ? 'border-white/60 bg-[#0A0A0C]' : 'border-white/[0.07]'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: c.hex }}
                        />
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-xl bg-[#00E5FF] text-[#0A0A0C] text-[12px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Tracker</span>
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}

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
                                backgroundColor:
                                  COLOR_OPTIONS.find((c) => c.id === s.accent_color)?.hex ??
                                  '#00E5FF',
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
