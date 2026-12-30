'use client';

import React, { useMemo, useState } from 'react';
import { Calculator, Check } from 'lucide-react';
import { MacroInputsGrid } from '@/components/nutrition/MacroInputsGrid';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { NumericInput } from '@/components/ui/NumericInput';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import {
  displayEnergyFromKcal,
  kcalFromDisplayEnergy,
} from '@/lib/macroHelpers';
import {
  ACTIVITY_LEVEL_OPTIONS,
  calculateTdeeMacros,
  DEFAULT_ACTIVITY_LEVEL,
  DEFAULT_AGE_YEARS,
  DEFAULT_HEIGHT_CM,
  DEFAULT_MUSCLE_MASS_LEVEL,
  DEFAULT_SEX,
  DEFAULT_TDEE_GOAL,
  feetInchesToCm,
  MUSCLE_MASS_OPTIONS,
  normalizeWeightToKg,
  TDEE_GOAL_OPTIONS,
  type ActivityLevel,
  type BiologicalSex,
  type MuscleMassLevel,
  type TdeeGoal,
} from '@/lib/tdeeCalculator';
import type { SaveNewPhaseInput } from '@/lib/useNutritionPhase';

export function TdeeSetupModal({
  isOpen,
  onClose,
  onSaved,
  onStartPhase,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
  onStartPhase?: (input: SaveNewPhaseInput) => Promise<void>;
}) {
  const { preferences, updatePreferences } = usePreferences();
  const massUnit = preferences.primary_mass_unit;
  const energyUnit = preferences.primary_energy_unit;

  const [sex, setSex] = useState<BiologicalSex>(DEFAULT_SEX);
  const [ageInput, setAgeInput] = useState<number>(DEFAULT_AGE_YEARS);
  const [weightInput, setWeightInput] = useState<number>(() =>
    massUnit === 'lbs' ? 165 : 75
  );
  const [heightCmInput, setHeightCmInput] = useState<number>(DEFAULT_HEIGHT_CM);
  const [heightFeetInput, setHeightFeetInput] = useState<number>(5);
  const [heightInchesInput, setHeightInchesInput] = useState<number>(9);
  const [muscleMass, setMuscleMass] = useState<MuscleMassLevel>(
    DEFAULT_MUSCLE_MASS_LEVEL
  );
  const [activity, setActivity] = useState<ActivityLevel>(DEFAULT_ACTIVITY_LEVEL);
  const [goal, setGoal] = useState<TdeeGoal>(DEFAULT_TDEE_GOAL);
  const [alsoStartPhase, setAlsoStartPhase] = useState(false);

  const calculated = useMemo(() => {
    const weightKg = normalizeWeightToKg(weightInput, massUnit);
    const heightCm =
      massUnit === 'lbs'
        ? feetInchesToCm(heightFeetInput, heightInchesInput)
        : heightCmInput;
    return calculateTdeeMacros({
      weightKg,
      heightCm,
      ageYears: ageInput,
      sex,
      muscleMassLevel: muscleMass,
      activityLevel: activity,
      goal,
    });
  }, [
    activity,
    ageInput,
    goal,
    heightCmInput,
    heightFeetInput,
    heightInchesInput,
    massUnit,
    muscleMass,
    sex,
    weightInput,
  ]);

  const [overrides, setOverrides] = useState<{
    energyDisplay?: number;
    protein?: number;
    carbs?: number;
    fat?: number;
    fibre?: number;
  }>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetOverrides = () => setOverrides({});

  const effectiveEnergyDisplay =
    overrides.energyDisplay ??
    displayEnergyFromKcal(calculated.kcal, energyUnit);
  const effectiveKcal = Math.round(
    kcalFromDisplayEnergy(effectiveEnergyDisplay, energyUnit)
  );
  const effectiveProtein = overrides.protein ?? calculated.protein_g;
  const effectiveCarbs = overrides.carbs ?? calculated.carbs_g;
  const effectiveFat = overrides.fat ?? calculated.fat_g;
  const effectiveFibre = overrides.fibre ?? calculated.fibre_g;

  const selectedMuscle =
    MUSCLE_MASS_OPTIONS.find((m) => m.id === muscleMass) ??
    MUSCLE_MASS_OPTIONS[1];
  const selectedGoal =
    TDEE_GOAL_OPTIONS.find((g) => g.id === goal) ?? TDEE_GOAL_OPTIONS[0];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const existingCustom = preferences.custom_nutrients ?? [];
      const hasFibre = existingCustom.some(
        (c) => c.key.toLowerCase() === 'fibre' || c.key.toLowerCase() === 'fiber'
      );
      const nextCustom = hasFibre
        ? existingCustom.map((c) =>
            c.key.toLowerCase() === 'fibre' || c.key.toLowerCase() === 'fiber'
              ? { ...c, target: effectiveFibre }
              : c
          )
        : [
            ...existingCustom,
            {
              key: 'fibre',
              label: 'Fibre',
              unit: 'g',
              target: effectiveFibre,
              color: 'emerald' as const,
            },
          ];

      await updatePreferences({
        daily_energy_target_kcal: effectiveKcal,
        daily_protein_target_g: effectiveProtein,
        daily_carbs_target_g: effectiveCarbs,
        daily_fat_target_g: effectiveFat,
        custom_nutrients: nextCustom,
      });

      if (alsoStartPhase && onStartPhase) {
        await onStartPhase({
          name: selectedGoal.label,
          phase_type: selectedGoal.phaseType,
          duration_weeks: selectedGoal.defaultWeeks,
          target_kcal: effectiveKcal,
          target_protein_g: effectiveProtein,
          target_carbs_g: effectiveCarbs,
          target_fat_g: effectiveFat,
        });
      }

      onSaved?.();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save macro targets.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Set Up Your Macros"
      icon={<Calculator className="w-4 h-4 text-accent shrink-0" />}
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSave} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger"
          >
            {error}
          </div>
        )}

        {/* 1. Sex, Age, Weight & Height */}
        <div className="space-y-2">
          <div
            role="radiogroup"
            aria-label="Biological sex"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-control border border-line"
          >
            {(
              [
                { id: 'male', label: 'Male' },
                { id: 'female', label: 'Female' },
              ] as const
            ).map((opt) => {
              const active = sex === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setSex(opt.id);
                    resetOverrides();
                  }}
                  className={`h-8 rounded-lg text-[12px] transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active
                      ? 'bg-surface border border-accent/40 text-accent font-semibold'
                      : 'border border-transparent text-muted font-medium hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-control border border-line px-3 h-12">
              <label
                htmlFor="tdee-body-weight"
                className="text-[12px] font-medium text-ink shrink-0"
              >
                Weight ({massUnit})
              </label>
              <NumericInput
                id="tdee-body-weight"
                aria-label={`Body weight in ${massUnit}`}
                min={massUnit === 'lbs' ? 66 : 30}
                max={massUnit === 'lbs' ? 660 : 300}
                decimals={1}
                value={weightInput}
                fallback={massUnit === 'lbs' ? 165 : 75}
                onLiveChange={(v) => {
                  setWeightInput(v);
                  resetOverrides();
                }}
                onCommit={(v) => {
                  setWeightInput(v);
                  resetOverrides();
                }}
                className="w-20 h-8 rounded-lg bg-surface border border-line px-2 text-right text-[13px] font-semibold text-ink tabular-nums focus:outline-none focus:border-accent"
              />
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-control border border-line px-3 h-12">
              <label
                htmlFor="tdee-age"
                className="text-[12px] font-medium text-ink shrink-0"
              >
                Age
              </label>
              <NumericInput
                id="tdee-age"
                aria-label="Age in years"
                integer
                min={13}
                max={100}
                value={ageInput}
                fallback={DEFAULT_AGE_YEARS}
                onLiveChange={(v) => {
                  setAgeInput(v);
                  resetOverrides();
                }}
                onCommit={(v) => {
                  setAgeInput(v);
                  resetOverrides();
                }}
                className="w-20 h-8 rounded-lg bg-surface border border-line px-2 text-right text-[13px] font-semibold text-ink tabular-nums focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          {massUnit === 'lbs' ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-control border border-line px-3 h-12">
              <span className="text-[12px] font-medium text-ink shrink-0">
                Height (ft / in)
              </span>
              <div className="flex items-center gap-1.5">
                <NumericInput
                  id="tdee-height-ft"
                  aria-label="Height feet"
                  integer
                  min={4}
                  max={8}
                  value={heightFeetInput}
                  fallback={5}
                  onLiveChange={(v) => {
                    setHeightFeetInput(v);
                    resetOverrides();
                  }}
                  onCommit={(v) => {
                    setHeightFeetInput(v);
                    resetOverrides();
                  }}
                  className="w-14 h-8 rounded-lg bg-surface border border-line px-2 text-right text-[13px] font-semibold text-ink tabular-nums focus:outline-none focus:border-accent"
                />
                <span className="text-[11px] text-muted">ft</span>
                <NumericInput
                  id="tdee-height-in"
                  aria-label="Height inches"
                  integer
                  min={0}
                  max={11}
                  value={heightInchesInput}
                  fallback={9}
                  onLiveChange={(v) => {
                    setHeightInchesInput(v);
                    resetOverrides();
                  }}
                  onCommit={(v) => {
                    setHeightInchesInput(v);
                    resetOverrides();
                  }}
                  className="w-14 h-8 rounded-lg bg-surface border border-line px-2 text-right text-[13px] font-semibold text-ink tabular-nums focus:outline-none focus:border-accent"
                />
                <span className="text-[11px] text-muted">in</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-control border border-line px-3 h-12">
              <label
                htmlFor="tdee-height-cm"
                className="text-[12px] font-medium text-ink shrink-0"
              >
                Height (cm)
              </label>
              <NumericInput
                id="tdee-height-cm"
                aria-label="Height in centimeters"
                integer
                min={120}
                max={250}
                value={heightCmInput}
                fallback={DEFAULT_HEIGHT_CM}
                onLiveChange={(v) => {
                  setHeightCmInput(v);
                  resetOverrides();
                }}
                onCommit={(v) => {
                  setHeightCmInput(v);
                  resetOverrides();
                }}
                className="w-24 h-8 rounded-lg bg-surface border border-line px-2 text-right text-[13px] font-semibold text-ink tabular-nums focus:outline-none focus:border-accent"
              />
            </div>
          )}
        </div>

        {/* 2. Muscle Mass Level */}
        <div className="space-y-1.5">
          <span className="block text-[12px] font-medium text-muted">
            Muscle Mass Level
          </span>
          <div
            role="radiogroup"
            aria-label="Muscle mass level"
            className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-control border border-line"
          >
            {MUSCLE_MASS_OPTIONS.map((opt) => {
              const active = muscleMass === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setMuscleMass(opt.id);
                    resetOverrides();
                  }}
                  className={`h-9 rounded-lg text-[12px] transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active
                      ? 'bg-surface border border-accent/40 text-accent font-semibold'
                      : 'border border-transparent text-muted font-medium hover:text-ink'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-muted px-0.5">
            {selectedMuscle.label}: {selectedMuscle.helper}
          </p>
        </div>

        {/* 3. Activity Level */}
        <div className="space-y-1.5">
          <span className="block text-[12px] font-medium text-muted">
            Activity Level
          </span>
          <div
            role="radiogroup"
            aria-label="Activity level"
            className="grid grid-cols-2 gap-1.5"
          >
            {ACTIVITY_LEVEL_OPTIONS.map((opt) => {
              const active = activity === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setActivity(opt.id);
                    resetOverrides();
                  }}
                  className={`text-left rounded-xl border px-3 py-2 transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active
                      ? 'bg-accent-tint border-accent/40 text-ink'
                      : 'bg-control border-line text-muted hover:text-ink hover:border-line-strong'
                  }`}
                >
                  <div
                    className={`text-[12px] font-semibold ${
                      active ? 'text-accent' : 'text-ink'
                    }`}
                  >
                    {opt.label}
                  </div>
                  <div className="text-[11px] text-muted leading-tight mt-0.5">
                    {opt.helper}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Starting Goal */}
        <div className="space-y-1.5">
          <span className="block text-[12px] font-medium text-muted">
            Starting Goal
          </span>
          <div
            role="radiogroup"
            aria-label="Starting goal"
            className="flex flex-wrap gap-1.5"
          >
            {TDEE_GOAL_OPTIONS.map((opt) => {
              const active = goal === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setGoal(opt.id);
                    resetOverrides();
                  }}
                  className={`h-9 px-3 rounded-xl border text-[12px] transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active
                      ? 'bg-accent-tint border-accent text-accent font-semibold'
                      : 'bg-control border-line text-muted font-medium hover:text-ink hover:border-line-strong'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5. Live Preview & Manual Fine-Tuning */}
        <div className="rounded-2xl bg-control border border-line p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
            <span className="font-semibold text-ink">
              Daily Target Preview
            </span>
            <span className="text-muted">
              BMR{' '}
              <UnitDisplay
                type="energy"
                value={calculated.rmrKcal}
                primaryClassName="text-ink font-medium tabular-nums"
                secondaryClassName="hidden"
              />{' '}
              · TDEE{' '}
              <UnitDisplay
                type="energy"
                value={calculated.tdeeKcal}
                primaryClassName="text-accent font-semibold tabular-nums"
                secondaryClassName="hidden"
              />
            </span>
          </div>

          <MacroInputsGrid
            idPrefix="tdee-preview"
            ariaLabelPrefix="TDEE Target"
            primaryEnergyUnit={energyUnit}
            energy={effectiveEnergyDisplay}
            onEnergyChange={(v) =>
              setOverrides((prev) => ({ ...prev, energyDisplay: v }))
            }
            protein={effectiveProtein}
            onProteinChange={(v) =>
              setOverrides((prev) => ({ ...prev, protein: v }))
            }
            carbs={effectiveCarbs}
            onCarbsChange={(v) =>
              setOverrides((prev) => ({ ...prev, carbs: v }))
            }
            fat={effectiveFat}
            onFatChange={(v) => setOverrides((prev) => ({ ...prev, fat: v }))}
            columnsClassName="grid-cols-2 sm:grid-cols-4"
          />

          <div className="flex items-center justify-between gap-3 rounded-xl bg-surface border border-line px-3 h-10">
            <label
              htmlFor="tdee-fibre"
              className="text-[12px] font-medium text-muted"
            >
              Fibre Target (g)
            </label>
            <NumericInput
              id="tdee-fibre"
              aria-label="Fibre target in grams"
              integer
              min={10}
              max={120}
              value={effectiveFibre}
              fallback={calculated.fibre_g}
              onLiveChange={(v) =>
                setOverrides((prev) => ({ ...prev, fibre: v }))
              }
              onCommit={(v) => setOverrides((prev) => ({ ...prev, fibre: v }))}
              className="w-20 bg-transparent text-right text-[13px] font-semibold text-ink tabular-nums focus:outline-none"
            />
          </div>
        </div>

        {onStartPhase && (
          <label className="flex items-center gap-2.5 px-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={alsoStartPhase}
              onChange={(e) => setAlsoStartPhase(e.target.checked)}
              className="w-4 h-4 rounded border-line accent-[var(--accent-cyan)]"
            />
            <span className="text-[12px] text-muted">
              Start a {selectedGoal.defaultWeeks}-week{' '}
              <strong className="text-ink font-medium">
                {selectedGoal.label}
              </strong>{' '}
              nutrition phase with these targets
            </span>
          </label>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full h-12 rounded-xl bg-accent text-on-accent text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.99] transition-transform touch-manipulation disabled:opacity-60"
        >
          <Check className="w-4 h-4" aria-hidden="true" />
          <span>{saving ? 'Saving…' : 'Save Targets'}</span>
        </button>
      </form>
    </ModalSheet>
  );
}
