'use client';

import React, { useState } from 'react';
import { Calendar, Edit3, Plus, Trash2, X } from 'lucide-react';
import { MacroInputsGrid } from '@/components/nutrition/MacroInputsGrid';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { OverflowMenu } from '@/components/ui/OverflowMenu';
import { ACCENT_OPTIONS, accentColorVar } from '@/lib/accentColors';
import {
  displayEnergyFromKcal,
  kcalFromDisplayEnergy,
  sanitizeMicrosRecord,
} from '@/lib/macroHelpers';
import {
  generateMacroProfileId,
  getResolvedMacroTargets,
  normalizeMacroSchedule,
} from '@/lib/nutrition';
import { getTodayIsoDate } from '@/lib/schedule';
import { kcalToKj } from '@/lib/units';
import type { AccentColor, MacroProfile } from '@/types/database';

const WEEKDAYS: { key: string; short: string }[] = [
  { key: '1', short: 'Mon' },
  { key: '2', short: 'Tue' },
  { key: '3', short: 'Wed' },
  { key: '4', short: 'Thu' },
  { key: '5', short: 'Fri' },
  { key: '6', short: 'Sat' },
  { key: '0', short: 'Sun' },
];

export function MacroProfilesSection() {
  const { preferences, updatePreferences } = usePreferences();

  const todayIso = getTodayIsoDate();
  const schedule = normalizeMacroSchedule(preferences.macro_schedule);
  const resolvedToday = getResolvedMacroTargets(preferences, todayIso);
  const isKj = preferences.primary_energy_unit === 'kj';

  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [profileFormOpen, setProfileFormOpen] = useState(false);
  const [pName, setPName] = useState('');
  const [pColor, setPColor] = useState<AccentColor>('lime');
  const [pEnergy, setPEnergy] = useState(2400);
  const [pProtein, setPProtein] = useState(180);
  const [pCarbs, setPCarbs] = useState(250);
  const [pFat, setPFat] = useState(70);
  const [pCustomTargets, setPCustomTargets] = useState<Record<string, number>>({});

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
    setEditingProfileId(null);
    setPName(preset?.name ?? '');
    setPColor(preset?.color ?? 'lime');
    setPEnergy(displayEnergyFromKcal(kcal, preferences.primary_energy_unit));
    setPProtein(Math.round(baseP * (preset?.proteinMult ?? 1)));
    setPCarbs(Math.round(baseC * (preset?.carbsMult ?? 1.4)));
    setPFat(Math.round(baseF * (preset?.fatMult ?? 0.85)));
    setPCustomTargets(
      Object.fromEntries((preferences.custom_nutrients ?? []).map((n) => [n.key, n.target]))
    );
    setProfileFormOpen(true);
  };

  const openEditProfile = (prof: MacroProfile) => {
    setEditingProfileId(prof.id);
    setPName(prof.name);
    setPColor(prof.color);
    setPEnergy(displayEnergyFromKcal(prof.energy_kcal, preferences.primary_energy_unit));
    setPProtein(Number(prof.protein_g) || 0);
    setPCarbs(Number(prof.carbs_g) || 0);
    setPFat(Number(prof.fat_g) || 0);
    setPCustomTargets(
      Object.fromEntries(
        (preferences.custom_nutrients ?? []).map((n) => [
          n.key,
          Number(prof.custom_targets?.[n.key] ?? n.target),
        ])
      )
    );
    setProfileFormOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = pName.trim();
    if (!cleanName) return;

    const baseKcal = kcalFromDisplayEnergy(pEnergy, preferences.primary_energy_unit);
    const customTargets = sanitizeMicrosRecord(
      pCustomTargets,
      preferences.custom_nutrients ?? [],
      true
    );

    const nextProfile: MacroProfile = {
      id: editingProfileId ?? generateMacroProfileId(),
      name: cleanName,
      color: pColor,
      energy_kcal: baseKcal,
      protein_g: Math.max(0, pProtein || 0),
      carbs_g: Math.max(0, pCarbs || 0),
      fat_g: Math.max(0, pFat || 0),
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

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-muted">
          {schedule.profiles.length} day profile{schedule.profiles.length === 1 ? '' : 's'}
        </span>
        <button
          type="button"
          onClick={() => openNewProfile()}
          className="min-h-12 px-3.5 rounded-xl bg-positive text-on-positive text-[13px] font-semibold inline-flex items-center gap-1.5 transition-transform active:scale-95"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Day</span>
        </button>
      </div>

      {schedule.profiles.length === 0 && !profileFormOpen && (
        <div className="rounded-xl bg-canvas border border-dashed border-line-strong p-3 space-y-2">
          <p className="text-[12px] text-muted">
            Quick presets:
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
              className="min-h-12 px-3.5 rounded-xl bg-surface border border-positive/35 text-[12px] font-medium text-positive transition-transform active:scale-95"
            >
              + Carb Load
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
              className="min-h-12 px-3.5 rounded-xl bg-surface border border-secondary/35 text-[12px] font-medium text-secondary transition-transform active:scale-95"
            >
              + Rest Day
            </button>
          </div>
        </div>
      )}

      {profileFormOpen && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-xl bg-canvas border border-accent/35 p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold text-accent">
              {editingProfileId ? 'Edit Day Profile' : 'New Day Profile'}
            </span>
            <button
              type="button"
              onClick={() => setProfileFormOpen(false)}
              className="text-muted hover:text-ink"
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
              className="flex-1 h-12 px-3.5 rounded-xl bg-surface border border-line text-[14px] text-ink focus:outline-none focus:border-accent"
            />
            <div className="flex items-center gap-1">
              {ACCENT_OPTIONS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setPColor(c.id)}
                  aria-label={`Profile accent ${c.id}`}
                  className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-transform active:scale-95 ${
                    pColor === c.id
                      ? 'border-line-strong bg-surface ring-1 ring-ink/30'
                      : 'border-line bg-surface/50'
                  }`}
                >
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.cssVar }} />
                </button>
              ))}
            </div>
          </div>

          <MacroInputsGrid
            primaryEnergyUnit={preferences.primary_energy_unit}
            energy={pEnergy}
            onEnergyChange={setPEnergy}
            protein={pProtein}
            onProteinChange={setPProtein}
            carbs={pCarbs}
            onCarbsChange={setPCarbs}
            fat={pFat}
            onFatChange={setPFat}
            customNutrients={preferences.custom_nutrients ?? []}
            microValues={pCustomTargets}
            onMicroChange={(k, v) =>
              setPCustomTargets((prev) => ({ ...prev, [k]: v }))
            }
            useCustomTargetsFallback
            cardClassName="bg-surface"
            columnsClassName="grid-cols-2 sm:grid-cols-4"
            ariaLabelPrefix="Day profile"
            energyMax={200000}
          />

          <button
            type="submit"
            className="w-full h-12 rounded-xl bg-positive text-on-positive text-[14px] font-semibold transition-transform active:scale-95"
          >
            {editingProfileId ? 'Save Day Profile' : 'Create Day Profile'}
          </button>
        </form>
      )}

      {schedule.profiles.length > 0 && (
        <div className="space-y-2.5">
          {schedule.profiles.map((prof) => {
            const displayE = isKj
              ? `${Math.round(kcalToKj(prof.energy_kcal))} kJ`
              : `${Math.round(prof.energy_kcal)} kcal`;
            return (
              <div
                key={prof.id}
                className="rounded-xl bg-canvas border border-line px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: accentColorVar(prof.color) }}
                  />
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-ink truncate">
                      {prof.name}
                    </div>
                    <div className="text-[12px] text-muted truncate tabular-nums">
                      {displayE} · P {prof.protein_g}g · C {prof.carbs_g}g · F {prof.fat_g}g
                    </div>
                  </div>
                </div>
                <OverflowMenu
                  ariaLabel={`Actions for ${prof.name}`}
                  buttonClassName="w-12 h-12 rounded-xl bg-surface border border-line flex items-center justify-center text-muted hover:text-ink transition-transform active:scale-95"
                  items={[
                    {
                      id: 'edit',
                      label: 'Edit Profile',
                      icon: <Edit3 className="w-3.5 h-3.5" />,
                      onSelect: () => openEditProfile(prof),
                    },
                    {
                      id: 'delete',
                      label: 'Delete Profile',
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      tone: 'danger',
                      onSelect: () => void handleDeleteProfile(prof.id),
                    },
                  ]}
                />
              </div>
            );
          })}

          <div className="pt-1 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold text-muted">
                Active Today ({todayIso})
              </span>
              {resolvedToday.isDateOverride && (
                <button
                  type="button"
                  onClick={() => handleSetTodayOverride(null)}
                  className="min-h-12 px-2.5 inline-flex items-center text-[12px] font-medium text-accent transition-transform active:scale-95"
                >
                  Clear Override
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleSetTodayOverride(null)}
                className={`min-h-12 px-3.5 rounded-xl border text-[12px] font-medium transition-transform active:scale-95 ${
                  !resolvedToday.profileId
                    ? 'bg-accent/15 border-accent/50 text-accent'
                    : 'bg-canvas border-line text-muted'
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
                    className={`min-h-12 px-3.5 rounded-xl border text-[12px] font-medium transition-transform active:scale-95 inline-flex items-center gap-1.5 ${
                      active
                        ? 'bg-surface border-line-strong text-ink font-semibold'
                        : 'bg-canvas border-line text-muted'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: accentColorVar(prof.color) }}
                    />
                    <span>{prof.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <CollapsibleSection
            title="Weekly Schedule"
            icon={<Calendar className="w-3.5 h-3.5 text-positive shrink-0" />}
            className="bg-canvas"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2">
              {WEEKDAYS.map((wd) => (
                <div
                  key={wd.key}
                  className="flex items-center justify-between gap-2 rounded-xl bg-surface border border-line px-3 py-2"
                >
                  <span className="text-[13px] font-medium text-ink">{wd.short}</span>
                  <select
                    aria-label={`${wd.short} macro profile`}
                    value={schedule.weekday_profile_ids[wd.key] ?? ''}
                    onChange={(e) => handleSetWeekdayProfile(wd.key, e.target.value)}
                    className="h-12 px-3 rounded-xl bg-canvas border border-line text-[13px] font-medium text-ink focus:outline-none"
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
          </CollapsibleSection>
        </div>
      )}
    </div>
  );
}
