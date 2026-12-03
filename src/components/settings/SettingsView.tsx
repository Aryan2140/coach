'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, LogOut, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { formatNumber, kcalToKj, kjToKcal } from '@/lib/units';
import type { AccentColor, CustomNutrientDefinition, NutritionMode } from '@/types/database';

const NUTRIENT_COLORS: AccentColor[] = ['cyan', 'lime', 'coral', 'violet'];

export function SettingsView() {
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

  const [signingOut, setSigningOut] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newUnit, setNewUnit] = useState('g');
  const [newTarget, setNewTarget] = useState('35');
  const [newColor, setNewColor] = useState<AccentColor>('lime');

  const handleSignOut = async () => {
    setSigningOut(true);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
    router.refresh();
  };

  const handleAddCustomNutrient = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = newLabel.trim();
    if (!label) return;
    const key = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const target = Number(newTarget) || 0;
    const nextList: CustomNutrientDefinition[] = [
      ...(preferences.custom_nutrients ?? []).filter((n) => n.key !== key),
      { key, label, unit: newUnit.trim() || 'g', target, color: newColor },
    ];
    await updatePreferences({ custom_nutrients: nextList });
    setNewLabel('');
  };

  const handleRemoveCustomNutrient = async (key: string) => {
    const nextList = (preferences.custom_nutrients ?? []).filter((n) => n.key !== key);
    await updatePreferences({ custom_nutrients: nextList });
  };

  const displayEnergyTarget =
    preferences.primary_energy_unit === 'kj'
      ? Math.round(kcalToKj(preferences.daily_energy_target_kcal))
      : Math.round(preferences.daily_energy_target_kcal);

  return (
    <AppShell
      title="Settings"
      subtitle="Units · Nutrition · Account"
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

        {/* Global Unit Customisation Engine */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-mono uppercase tracking-wider text-[#8E8E98]">
              Global Unit Engine
            </h2>
            <span className="text-[11px] font-mono text-[#00E5FF]">1 kcal = 4.184 kJ</span>
          </div>

          {/* Mass Units */}
          <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-[#F5F5F7]">Mass Visibility</span>
              <UnitDisplay type="mass" value={100} className="text-[13px]" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => toggleMassUnit('kg')}
                className={`h-10 px-3 rounded-xl border text-[13px] font-mono font-medium flex items-center justify-between transition-colors ${
                  preferences.show_kg
                    ? 'bg-[#00E5FF]/12 border-[#00E5FF]/45 text-[#00E5FF]'
                    : 'bg-[#141418] border-white/[0.07] text-[#8E8E98]'
                }`}
              >
                <span>kg</span>
                <span className="text-[10px] uppercase">
                  {preferences.show_kg ? 'Visible' : 'Hidden'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => toggleMassUnit('lbs')}
                className={`h-10 px-3 rounded-xl border text-[13px] font-mono font-medium flex items-center justify-between transition-colors ${
                  preferences.show_lbs
                    ? 'bg-[#00E5FF]/12 border-[#00E5FF]/45 text-[#00E5FF]'
                    : 'bg-[#141418] border-white/[0.07] text-[#8E8E98]'
                }`}
              >
                <span>lbs</span>
                <span className="text-[10px] uppercase">
                  {preferences.show_lbs ? 'Visible' : 'Hidden'}
                </span>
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
              <span className="text-[13px] font-medium text-[#F5F5F7]">Energy Visibility</span>
              <UnitDisplay type="energy" value={2400} className="text-[13px]" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => toggleEnergyUnit('kcal')}
                className={`h-10 px-3 rounded-xl border text-[13px] font-mono font-medium flex items-center justify-between transition-colors ${
                  preferences.show_kcal
                    ? 'bg-[#B8FF3B]/12 border-[#B8FF3B]/45 text-[#B8FF3B]'
                    : 'bg-[#141418] border-white/[0.07] text-[#8E8E98]'
                }`}
              >
                <span>kcal</span>
                <span className="text-[10px] uppercase">
                  {preferences.show_kcal ? 'Visible' : 'Hidden'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => toggleEnergyUnit('kj')}
                className={`h-10 px-3 rounded-xl border text-[13px] font-mono font-medium flex items-center justify-between transition-colors ${
                  preferences.show_kj
                    ? 'bg-[#B8FF3B]/12 border-[#B8FF3B]/45 text-[#B8FF3B]'
                    : 'bg-[#141418] border-white/[0.07] text-[#8E8E98]'
                }`}
              >
                <span>kJ</span>
                <span className="text-[10px] uppercase">
                  {preferences.show_kj ? 'Visible' : 'Hidden'}
                </span>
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

        {/* Nutrition Mode & Daily Targets */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-4">
          <h2 className="text-[13px] font-mono uppercase tracking-wider text-[#8E8E98]">
            Nutrition Configuration
          </h2>

          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'overall_macros', label: 'Overall Macros' },
                { id: 'meal_plan', label: 'Meal Plan' },
              ] as { id: NutritionMode; label: string }[]
            ).map((opt) => {
              const active = preferences.nutrition_mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updatePreferences({ nutrition_mode: opt.id })}
                  className={`h-10 rounded-xl border text-[13px] font-medium transition-colors ${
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

        {/* Custom Macro / Micro Definitions */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3">
          <h2 className="text-[13px] font-mono uppercase tracking-wider text-[#8E8E98]">
            Custom Trackers (Macros / Micros)
          </h2>

          {(preferences.custom_nutrients ?? []).length > 0 && (
            <div className="space-y-2">
              {preferences.custom_nutrients.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0A0A0C] border border-white/[0.07]"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{
                        backgroundColor:
                          item.color === 'cyan'
                            ? '#00E5FF'
                            : item.color === 'lime'
                            ? '#B8FF3B'
                            : item.color === 'coral'
                            ? '#FF5A5F'
                            : '#9D6BFF',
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

          <form onSubmit={handleAddCustomNutrient} className="grid grid-cols-12 gap-2">
            <input
              type="text"
              placeholder="Fiber, Creatine, Sodium…"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="col-span-5 h-10 px-3 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E98]/50 focus:outline-none focus:border-[#00E5FF]/50"
            />
            <input
              type="number"
              inputMode="decimal"
              placeholder="Target"
              value={newTarget}
              onChange={(e) => setNewTarget(e.target.value)}
              className="col-span-3 h-10 px-3 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] font-mono text-[#F5F5F7] focus:outline-none focus:border-[#00E5FF]/50"
            />
            <input
              type="text"
              placeholder="g / mg"
              value={newUnit}
              onChange={(e) => setNewUnit(e.target.value)}
              className="col-span-2 h-10 px-2.5 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] font-mono text-[#F5F5F7] focus:outline-none focus:border-[#00E5FF]/50"
            />
            <button
              type="submit"
              onClick={() =>
                setNewColor(
                  NUTRIENT_COLORS[
                    (preferences.custom_nutrients?.length ?? 0) % NUTRIENT_COLORS.length
                  ]
                )
              }
              aria-label="Add custom tracker"
              className="col-span-2 h-10 rounded-xl bg-[#1C1C22] border border-white/[0.10] text-[#00E5FF] flex items-center justify-center hover:border-[#00E5FF]/40"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>
        </section>

        {/* Account Isolation & Sign Out */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-[#8E8E98]">
              Authenticated User
            </div>
            <div className="text-[15px] font-mono font-medium text-[#F5F5F7] mt-0.5">
              @{profile?.username ?? 'athlete'}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="h-10 px-4 rounded-xl bg-[#FF5A5F]/12 border border-[#FF5A5F]/35 text-[#FF5A5F] text-[13px] font-medium inline-flex items-center gap-2 hover:bg-[#FF5A5F]/20 transition-colors disabled:opacity-50"
          >
            <LogOut className="w-4 h-4" />
            <span>{signingOut ? 'Signing out…' : 'Sign Out'}</span>
          </button>
        </section>
      </div>
    </AppShell>
  );
}
