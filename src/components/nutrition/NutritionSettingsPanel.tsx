'use client';

import React, { useState } from 'react';
import { Calendar, Edit3, Plus, Trash2, X } from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import {
  generateMacroProfileId,
  getResolvedMacroTargets,
  normalizeMacroSchedule,
} from '@/lib/nutrition';
import { getTodayIsoDate } from '@/lib/schedule';
import { formatNumber, kcalToKj, kjToKcal } from '@/lib/units';
import type {
  AccentColor,
  CustomNutrientDefinition,
  MacroProfile,
  NutritionMode,
} from '@/types/database';

const COLOR_OPTIONS: { id: AccentColor; label: string; hex: string }[] = [
  { id: 'cyan', label: 'Cyan', hex: '#00E5FF' },
  { id: 'lime', label: 'Lime', hex: '#B8FF3B' },
  { id: 'coral', label: 'Coral', hex: '#FF5A5F' },
  { id: 'violet', label: 'Violet', hex: '#9D6BFF' },
];

const WEEKDAYS: { key: string; short: string }[] = [
  { key: '1', short: 'Mon' },
  { key: '2', short: 'Tue' },
  { key: '3', short: 'Wed' },
  { key: '4', short: 'Thu' },
  { key: '5', short: 'Fri' },
  { key: '6', short: 'Sat' },
  { key: '0', short: 'Sun' },
];

export function accentHex(color: AccentColor | null | undefined): string {
  return COLOR_OPTIONS.find((c) => c.id === color)?.hex ?? '#00E5FF';
}

export function NutritionSettingsPanel() {
  const { preferences, updatePreferences } = usePreferences();

  const todayIso = getTodayIsoDate();
  const schedule = normalizeMacroSchedule(preferences.macro_schedule);
  const resolvedToday = getResolvedMacroTargets(preferences, todayIso);

  const isKj = preferences.primary_energy_unit === 'kj';
  const displayEnergyTarget = isKj
    ? Math.round(kcalToKj(preferences.daily_energy_target_kcal))
    : Math.round(preferences.daily_energy_target_kcal);

  // Day Profile Editor state
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [profileFormOpen, setProfileFormOpen] = useState(false);
  const [pName, setPName] = useState('');
  const [pColor, setPColor] = useState<AccentColor>('lime');
  const [pEnergy, setPEnergy] = useState('');
  const [pProtein, setPProtein] = useState('');
  const [pCarbs, setPCarbs] = useState('');
  const [pFat, setPFat] = useState('');
  const [pCustomTargets, setPCustomTargets] = useState<Record<string, string>>({});

  // Custom tracked nutrient form state
  const [newLabel, setNewLabel] = useState('');
  const [newUnit, setNewUnit] = useState('g');
  const [newTarget, setNewTarget] = useState('35');
  const [newColor, setNewColor] = useState<AccentColor>('cyan');

  const fiberTracked = (preferences.custom_nutrients ?? []).some((n) => n.key === 'fiber');

  const openNewProfile = (preset?: {
    name: string;
    color: AccentColor;
    energyMult: number;
    proteinMult: number;
    carbsMult: number;
    fatMult: number;
  }) => {
    const baseKcal = Number(preferences.daily_energy_target_kcal) || 2400;
    const baseP = Number(preferences.daily_protein_target_g) || 180;
    const baseC = Number(preferences.daily_carbs_target_g) || 250;
    const baseF = Number(preferences.daily_fat_target_g) || 70;

    const kcal = Math.round(baseKcal * (preset?.energyMult ?? 1.15));
    const displayE = isKj ? Math.round(kcalToKj(kcal)) : kcal;

    setEditingProfileId(null);
    setPName(preset?.name ?? '');
    setPColor(preset?.color ?? 'lime');
    setPEnergy(String(displayE));
    setPProtein(String(Math.round(baseP * (preset?.proteinMult ?? 1))));
    setPCarbs(String(Math.round(baseC * (preset?.carbsMult ?? 1.4))));
    setPFat(String(Math.round(baseF * (preset?.fatMult ?? 0.85))));
    setPCustomTargets(
      Object.fromEntries(
        (preferences.custom_nutrients ?? []).map((n) => [n.key, String(n.target)])
      )
    );
    setProfileFormOpen(true);
  };

  const openEditProfile = (prof: MacroProfile) => {
    setEditingProfileId(prof.id);
    setPName(prof.name);
    setPColor(prof.color);
    setPEnergy(String(isKj ? Math.round(kcalToKj(prof.energy_kcal)) : Math.round(prof.energy_kcal)));
    setPProtein(String(prof.protein_g));
    setPCarbs(String(prof.carbs_g));
    setPFat(String(prof.fat_g));
    setPCustomTargets(
      Object.fromEntries(
        (preferences.custom_nutrients ?? []).map((n) => [
          n.key,
          String(prof.custom_targets?.[n.key] ?? n.target),
        ])
      )
    );
    setProfileFormOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = pName.trim();
    if (!cleanName) return;

    const rawEnergy = Math.max(0, Number(pEnergy) || 0);
    const baseKcal = isKj ? kjToKcal(rawEnergy) : rawEnergy;

    const customTargets: Record<string, number> = {};
    for (const def of preferences.custom_nutrients ?? []) {
      const val = Number(pCustomTargets[def.key]);
      if (Number.isFinite(val) && val >= 0 && (pCustomTargets[def.key] ?? '').trim() !== '') {
        customTargets[def.key] = val;
      }
    }

    const nextProfile: MacroProfile = {
      id: editingProfileId ?? generateMacroProfileId(),
      name: cleanName,
      color: pColor,
      energy_kcal: Number(baseKcal.toFixed(2)),
      protein_g: Math.max(0, Number(pProtein) || 0),
      carbs_g: Math.max(0, Number(pCarbs) || 0),
      fat_g: Math.max(0, Number(pFat) || 0),
      custom_targets: customTargets,
    };

    const nextProfiles = editingProfileId
      ? schedule.profiles.map((p) => (p.id === editingProfileId ? nextProfile : p))
      : [...schedule.profiles, nextProfile];

    await updatePreferences({
      macro_schedule: {
        ...schedule,
        profiles: nextProfiles,
      },
    });
    setProfileFormOpen(false);
    setEditingProfileId(null);
  };

  const handleDeleteProfile = async (id: string) => {
    const nextProfiles = schedule.profiles.filter((p) => p.id !== id);
    const nextWeekdays: Record<string, string> = {};
    for (const [day, pId] of Object.entries(schedule.weekday_profile_ids)) {
      if (pId !== id) nextWeekdays[day] = pId;
    }
    const nextDates: Record<string, string> = {};
    for (const [dt, pId] of Object.entries(schedule.date_profile_ids)) {
      if (pId !== id) nextDates[dt] = pId;
    }

    await updatePreferences({
      macro_schedule: {
        profiles: nextProfiles,
        weekday_profile_ids: nextWeekdays,
        date_profile_ids: nextDates,
      },
    });
  };

  const handleSetWeekdayProfile = async (weekdayKey: string, profileId: string) => {
    const nextWeekdays = { ...schedule.weekday_profile_ids };
    if (!profileId) {
      delete nextWeekdays[weekdayKey];
    } else {
      nextWeekdays[weekdayKey] = profileId;
    }
    await updatePreferences({
      macro_schedule: {
        ...schedule,
        weekday_profile_ids: nextWeekdays,
      },
    });
  };

  const handleSetTodayOverride = async (profileId: string | null) => {
    const nextDates = { ...schedule.date_profile_ids };
    if (!profileId) {
      delete nextDates[todayIso];
    } else {
      nextDates[todayIso] = profileId;
    }
    await updatePreferences({
      macro_schedule: {
        ...schedule,
        date_profile_ids: nextDates,
      },
    });
  };

  const handleToggleFiber = async () => {
    const current = preferences.custom_nutrients ?? [];
    if (fiberTracked) {
      await updatePreferences({
        custom_nutrients: current.filter((n) => n.key !== 'fiber'),
      });
    } else {
      await updatePreferences({
        custom_nutrients: [
          ...current,
          { key: 'fiber', label: 'Fibre', unit: 'g', target: 35, color: 'lime' },
        ],
      });
    }
  };

  const handleAddCustomNutrient = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = newLabel.trim();
    if (!cleanLabel) return;
    const key = cleanLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!key) return;

    const existing = preferences.custom_nutrients ?? [];
    if (existing.some((n) => n.key === key)) return;

    const item: CustomNutrientDefinition = {
      key,
      label: cleanLabel,
      unit: newUnit.trim() || 'g',
      target: Math.max(0, Number(newTarget) || 0),
      color: newColor,
    };

    await updatePreferences({ custom_nutrients: [...existing, item] });
    setNewLabel('');
  };

  const handleRemoveCustomNutrient = async (key: string) => {
    await updatePreferences({
      custom_nutrients: (preferences.custom_nutrients ?? []).filter((n) => n.key !== key),
    });
  };

  return (
    <div className="space-y-4">
      {/* 1. Nutrition Mode & Default Daily Targets */}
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

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[#8E8E98]">
              Default Daily Targets
            </span>
            <span className="text-[10px] font-mono text-[#8E8E98]">
              Used on unscheduled days
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3">
              <label className="block text-[10px] font-mono uppercase text-[#8E8E98] mb-1">
                Energy ({isKj ? 'kJ' : 'kcal'})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                inputMode="numeric"
                value={displayEnergyTarget}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value) || 0);
                  const baseKcal = isKj ? kjToKcal(val) : val;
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
                step="any"
                min="0"
                inputMode="decimal"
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
                step="any"
                min="0"
                inputMode="decimal"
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
                step="any"
                min="0"
                inputMode="decimal"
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
        </div>
      </section>

      {/* 2. Day-Specific Macro Profiles & Weekly Schedule */}
      <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#B8FF3B]" />
            <h2 className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
              Day-Specific Macro Profiles
            </h2>
          </div>
          <button
            type="button"
            onClick={() => openNewProfile()}
            className="h-8 px-3 rounded-lg bg-[#B8FF3B] text-[#0A0A0C] text-[12px] font-semibold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Day</span>
          </button>
        </div>

        {/* Quick starter presets if none exist yet */}
        {schedule.profiles.length === 0 && !profileFormOpen && (
          <div className="rounded-xl bg-[#0A0A0C] border border-dashed border-white/[0.12] p-3 space-y-2.5">
            <p className="text-[12px] text-[#8E8E98]">
              Create custom macro targets for specific days (e.g. Carb Load, Rest Day, Refeed) and assign them to days of the week or today.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  openNewProfile({
                    name: 'Carb Load',
                    color: 'lime',
                    energyMult: 1.2,
                    proteinMult: 0.95,
                    carbsMult: 1.6,
                    fatMult: 0.75,
                  })
                }
                className="h-8 px-3 rounded-lg bg-[#141418] border border-[#B8FF3B]/35 text-[11px] font-mono text-[#B8FF3B]"
              >
                + Carb Load Preset
              </button>
              <button
                type="button"
                onClick={() =>
                  openNewProfile({
                    name: 'Rest Day',
                    color: 'violet',
                    energyMult: 0.85,
                    proteinMult: 1.0,
                    carbsMult: 0.65,
                    fatMult: 1.15,
                  })
                }
                className="h-8 px-3 rounded-lg bg-[#141418] border border-[#9D6BFF]/35 text-[11px] font-mono text-[#9D6BFF]"
              >
                + Rest Day Preset
              </button>
            </div>
          </div>
        )}

        {/* Profile Form */}
        {profileFormOpen && (
          <form
            onSubmit={handleSaveProfile}
            className="rounded-xl bg-[#0A0A0C] border border-[#00E5FF]/35 p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-mono uppercase text-[#00E5FF]">
                {editingProfileId ? 'Edit Day Profile' : 'New Day Profile'}
              </span>
              <button
                type="button"
                onClick={() => setProfileFormOpen(false)}
                className="text-[#8E8E98]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="Name (e.g. Carb Load, Rest Day)"
                className="flex-1 h-10 px-3 rounded-xl bg-[#141418] border border-white/[0.08] text-[13px] text-[#F5F5F7] focus:outline-none focus:border-[#00E5FF]"
              />
              <div className="flex items-center gap-1">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setPColor(c.id)}
                    aria-label={`Profile accent ${c.id}`}
                    className={`w-8 h-10 rounded-lg border flex items-center justify-center ${
                      pColor === c.id
                        ? 'border-white/60 bg-[#141418]'
                        : 'border-white/[0.06] bg-[#141418]/40'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.hex }} />
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-2.5">
                <label className="block text-[10px] font-mono uppercase text-[#8E8E98]">
                  Energy ({isKj ? 'kJ' : 'kcal'})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={pEnergy}
                  onChange={(e) => setPEnergy(e.target.value)}
                  className="w-full bg-transparent text-[14px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                />
              </div>
              <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-2.5">
                <label className="block text-[10px] font-mono uppercase text-[#00E5FF]">
                  Protein (g)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={pProtein}
                  onChange={(e) => setPProtein(e.target.value)}
                  className="w-full bg-transparent text-[14px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                />
              </div>
              <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-2.5">
                <label className="block text-[10px] font-mono uppercase text-[#B8FF3B]">
                  Carbs (g)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={pCarbs}
                  onChange={(e) => setPCarbs(e.target.value)}
                  className="w-full bg-transparent text-[14px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                />
              </div>
              <div className="rounded-xl bg-[#141418] border border-white/[0.07] p-2.5">
                <label className="block text-[10px] font-mono uppercase text-[#FF5A5F]">
                  Fat (g)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={pFat}
                  onChange={(e) => setPFat(e.target.value)}
                  className="w-full bg-transparent text-[14px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                />
              </div>
            </div>

            {(preferences.custom_nutrients ?? []).length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {preferences.custom_nutrients.map((def) => (
                  <div
                    key={def.key}
                    className="rounded-xl bg-[#141418] border border-white/[0.07] p-2.5"
                  >
                    <label className="block text-[10px] font-mono uppercase text-[#8E8E98]">
                      {def.label} ({def.unit})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={pCustomTargets[def.key] ?? ''}
                      onChange={(e) =>
                        setPCustomTargets((prev) => ({
                          ...prev,
                          [def.key]: e.target.value,
                        }))
                      }
                      className="w-full bg-transparent text-[13px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}

            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-[#B8FF3B] text-[#0A0A0C] text-[13px] font-semibold"
            >
              {editingProfileId ? 'Save Day Profile' : 'Create Day Profile'}
            </button>
          </form>
        )}

        {/* Saved Day Profiles List */}
        {schedule.profiles.length > 0 && (
          <div className="space-y-2">
            {schedule.profiles.map((prof) => {
              const displayE = isKj
                ? `${Math.round(kcalToKj(prof.energy_kcal))} kJ`
                : `${Math.round(prof.energy_kcal)} kcal`;
              return (
                <div
                  key={prof.id}
                  className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: accentHex(prof.color) }}
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#F5F5F7] truncate">
                        {prof.name}
                      </div>
                      <div className="text-[11px] font-mono text-[#8E8E98] truncate tabular-nums">
                        {displayE} · P {prof.protein_g}g · C {prof.carbs_g}g · F {prof.fat_g}g
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditProfile(prof)}
                      aria-label={`Edit ${prof.name}`}
                      className="p-1.5 text-[#8E8E98] hover:text-[#F5F5F7]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProfile(prof.id)}
                      aria-label={`Delete ${prof.name}`}
                      className="p-1.5 text-[#8E8E98] hover:text-[#FF5A5F]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Today Quick Override */}
            <div className="pt-1 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#8E8E98]">
                  Active Today ({todayIso})
                </span>
                {resolvedToday.isDateOverride && (
                  <button
                    type="button"
                    onClick={() => handleSetTodayOverride(null)}
                    className="text-[10px] font-mono text-[#00E5FF]"
                  >
                    Clear Override
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSetTodayOverride(null)}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-mono ${
                    !resolvedToday.profileId
                      ? 'bg-[#00E5FF]/15 border-[#00E5FF]/50 text-[#00E5FF]'
                      : 'bg-[#0A0A0C] border-white/[0.07] text-[#8E8E98]'
                  }`}
                >
                  Default
                </button>
                {schedule.profiles.map((prof) => {
                  const active = resolvedToday.profileId === prof.id;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => handleSetTodayOverride(prof.id)}
                      className={`h-8 px-3 rounded-lg border text-[11px] font-mono inline-flex items-center gap-1.5 ${
                        active
                          ? 'bg-[#141418] border-white/40 text-[#F5F5F7]'
                          : 'bg-[#0A0A0C] border-white/[0.07] text-[#8E8E98]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: accentHex(prof.color) }}
                      />
                      <span>{prof.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Weekly Day-of-Week Schedule */}
            <div className="pt-1 space-y-1.5">
              <span className="block text-[11px] font-mono uppercase tracking-wider text-[#8E8E98]">
                Weekly Day Schedule
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {WEEKDAYS.map((wd) => (
                  <div
                    key={wd.key}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#0A0A0C] border border-white/[0.07] px-3 py-1.5"
                  >
                    <span className="text-[12px] font-mono text-[#F5F5F7]">{wd.short}</span>
                    <select
                      aria-label={`${wd.short} macro profile`}
                      value={schedule.weekday_profile_ids[wd.key] ?? ''}
                      onChange={(e) => handleSetWeekdayProfile(wd.key, e.target.value)}
                      className="h-7 px-2 rounded-lg bg-[#141418] border border-white/[0.08] text-[11px] font-mono text-[#F5F5F7] focus:outline-none"
                    >
                      <option value="">Default</option>
                      {schedule.profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 3. Fibre Quick Toggle + Custom Tracked Nutrients */}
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
                    style={{ backgroundColor: accentHex(item.color) }}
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
              step="any"
              min="0"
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
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.hex }} />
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
  );
}
