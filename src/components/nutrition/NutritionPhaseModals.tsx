'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { NumericInput } from '@/components/ui/NumericInput';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { displayEnergyFromKcal, kcalFromDisplayEnergy } from '@/lib/macroHelpers';
import {
  NUTRITION_PHASE_PRESETS,
  buildMaintenanceRampPlan,
  buildPresetTargets,
  buildQueuedPhaseFromPreset,
  computePhaseProgress,
  estimateMaintenanceFromPhase,
  getEffectivePhaseTargets,
  type MacroTargetsTuple,
  type NutritionPhasePreset,
} from '@/lib/nutritionCoach';
import type { SaveNewPhaseInput } from '@/lib/useNutritionPhase';
import type {
  NutritionPhase,
  NutritionPhaseType,
  QueuedNextPhase,
} from '@/types/database';

/* ------------------------------------------------------------------ */
/* 1. Phase Setup / Custom Plan Modal                                  */
/* ------------------------------------------------------------------ */

export function PhaseSetupModal({
  isOpen,
  onClose,
  templates,
  busy,
  onSave,
}: {
  isOpen: boolean;
  onClose: () => void;
  templates: NutritionPhase[];
  busy: boolean;
  onSave: (input: SaveNewPhaseInput) => Promise<void>;
}) {
  const { preferences } = usePreferences();
  const baseMaintenance: MacroTargetsTuple = useMemo(
    () => ({
      kcal: Math.round(preferences.daily_energy_target_kcal || 2400),
      protein_g: Math.round(preferences.daily_protein_target_g || 180),
      carbs_g: Math.round(preferences.daily_carbs_target_g || 250),
      fat_g: Math.round(preferences.daily_fat_target_g || 70),
    }),
    [
      preferences.daily_carbs_target_g,
      preferences.daily_energy_target_kcal,
      preferences.daily_fat_target_g,
      preferences.daily_protein_target_g,
    ]
  );

  const [selectedType, setSelectedType] = useState<NutritionPhaseType>('cut');
  const [name, setName] = useState('Cut');
  const [durationWeeks, setDurationWeeks] = useState(10);
  const [targetKcal, setTargetKcal] = useState(() =>
    buildPresetTargets(NUTRITION_PHASE_PRESETS[2], baseMaintenance).kcal
  );
  const [proteinG, setProteinG] = useState(baseMaintenance.protein_g);
  const [carbsG, setCarbsG] = useState(() =>
    buildPresetTargets(NUTRITION_PHASE_PRESETS[2], baseMaintenance).carbs_g
  );
  const [fatG, setFatG] = useState(() =>
    buildPresetTargets(NUTRITION_PHASE_PRESETS[2], baseMaintenance).fat_g
  );
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyPreset = (preset: NutritionPhasePreset) => {
    const t = buildPresetTargets(preset, baseMaintenance);
    setSelectedType(preset.id);
    setName(preset.name);
    setDurationWeeks(preset.defaultWeeks);
    setTargetKcal(t.kcal);
    setProteinG(t.protein_g);
    setCarbsG(t.carbs_g);
    setFatG(t.fat_g);
    setSaveAsTemplate(false);
  };

  const applyTemplate = (tpl: NutritionPhase) => {
    setSelectedType(tpl.phase_type);
    setName(tpl.name);
    setDurationWeeks(tpl.duration_weeks);
    setTargetKcal(tpl.target_kcal);
    setProteinG(tpl.target_protein_g);
    setCarbsG(tpl.target_carbs_g);
    setFatG(tpl.target_fat_g);
    setSaveAsTemplate(false);
  };

  const handleStartCustom = () => {
    setSelectedType('custom');
    setName('Custom Plan');
    setDurationWeeks(8);
    setTargetKcal(baseMaintenance.kcal);
    setProteinG(baseMaintenance.protein_g);
    setCarbsG(baseMaintenance.carbs_g);
    setFatG(baseMaintenance.fat_g);
    setSaveAsTemplate(true);
  };

  const energyUnit = preferences.primary_energy_unit;
  const displayEnergy = displayEnergyFromKcal(targetKcal, energyUnit);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Plan name is required.');
      return;
    }
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        phase_type: selectedType,
        duration_weeks: Math.max(1, Math.min(52, Math.round(durationWeeks))),
        target_kcal: targetKcal,
        target_protein_g: proteinG,
        target_carbs_g: carbsG,
        target_fat_g: fatG,
        saveAsTemplate,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start phase.');
    }
  };

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Nutrition Phase"
      subtitle="Choose a preset or build a custom block"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {error && (
          <div className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
            {error}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Presets
            </span>
            <button
              type="button"
              onClick={handleStartCustom}
              className={`min-h-[36px] px-2.5 rounded-lg text-[12px] font-semibold border transition-colors ${
                selectedType === 'custom'
                  ? 'bg-accent-soft border-accent text-accent'
                  : 'bg-elevated border-line text-ink hover:border-line-strong'
              }`}
            >
              + Custom Plan
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {NUTRITION_PHASE_PRESETS.map((preset) => {
              const active = selectedType === preset.id && name === preset.name;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors ${
                    active
                      ? 'bg-accent-soft border-accent text-ink'
                      : 'bg-elevated border-line text-muted hover:text-ink hover:border-line-strong'
                  }`}
                >
                  <div className="text-[13px] font-semibold text-ink">
                    {preset.name}
                  </div>
                  <div className="text-[11px] text-muted tabular-nums">
                    {preset.defaultWeeks}w
                    {preset.kcalDeltaFromMaintenance !== 0
                      ? ` · ${preset.kcalDeltaFromMaintenance > 0 ? '+' : ''}${preset.kcalDeltaFromMaintenance} kcal`
                      : ' · base'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {templates.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted block">
              Saved Custom Plans
            </span>
            <div className="flex flex-wrap gap-1.5">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="min-h-[40px] px-3 rounded-xl border border-line bg-elevated text-[12px] font-medium text-ink hover:border-accent tabular-nums"
                >
                  {tpl.name} · {tpl.duration_weeks}w
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2.5">
          <div className="col-span-2">
            <label className="block text-[11px] font-medium text-muted mb-1">
              Plan Name
            </label>
            <input
              type="text"
              maxLength={48}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-12 rounded-xl border border-line bg-elevated px-3 text-[14px] text-ink focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-muted mb-1">
              Weeks (1-52)
            </label>
            <NumericInput
              integer
              min={1}
              max={52}
              fallback={8}
              value={durationWeeks}
              onCommit={setDurationWeeks}
              onLiveChange={setDurationWeeks}
              aria-label="Duration in weeks"
              className="w-full h-12 rounded-xl border border-line bg-elevated px-3 text-[14px] text-ink tabular-nums focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div>
            <label className="block text-[11px] font-medium text-muted mb-1">
              Energy ({energyUnit})
            </label>
            <NumericInput
              integer
              min={800}
              max={42000}
              fallback={displayEnergy}
              value={displayEnergy}
              onCommit={(v) => setTargetKcal(kcalFromDisplayEnergy(v, energyUnit))}
              onLiveChange={(v) => setTargetKcal(kcalFromDisplayEnergy(v, energyUnit))}
              aria-label="Daily energy target"
              className="w-full h-12 rounded-xl border border-line bg-elevated px-2.5 text-[14px] text-ink tabular-nums focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-muted mb-1">
              Protein (g)
            </label>
            <NumericInput
              integer
              min={0}
              max={600}
              fallback={180}
              value={proteinG}
              onCommit={setProteinG}
              onLiveChange={setProteinG}
              aria-label="Protein target"
              className="w-full h-12 rounded-xl border border-line bg-elevated px-2.5 text-[14px] text-ink tabular-nums focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-muted mb-1">
              Carbs (g)
            </label>
            <NumericInput
              integer
              min={0}
              max={1500}
              fallback={220}
              value={carbsG}
              onCommit={setCarbsG}
              onLiveChange={setCarbsG}
              aria-label="Carbs target"
              className="w-full h-12 rounded-xl border border-line bg-elevated px-2.5 text-[14px] text-ink tabular-nums focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-muted mb-1">
              Fat (g)
            </label>
            <NumericInput
              integer
              min={0}
              max={400}
              fallback={65}
              value={fatG}
              onCommit={setFatG}
              onLiveChange={setFatG}
              aria-label="Fat target"
              className="w-full h-12 rounded-xl border border-line bg-elevated px-2.5 text-[14px] text-ink tabular-nums focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        <label className="flex items-center justify-between gap-2 min-h-[44px] cursor-pointer">
          <span className="text-[12px] text-ink">
            Save as reusable custom preset
          </span>
          <input
            type="checkbox"
            checked={saveAsTemplate}
            onChange={(e) => setSaveAsTemplate(e.target.checked)}
            className="h-5 w-5 accent-[var(--accent)] rounded"
          />
        </label>

        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[48px] rounded-xl bg-accent text-on-accent text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 disabled:opacity-60"
        >
          <Check className="w-4 h-4" />
          <span>{busy ? 'Saving…' : `Start ${name.trim() || 'Phase'}`}</span>
        </button>
      </form>
    </ModalSheet>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Quick-Action Sheet (tapping Home countdown pill)                 */
/* ------------------------------------------------------------------ */

export function PhaseQuickActionSheet({
  isOpen,
  onClose,
  phase,
  todayIso,
  busy,
  onTogglePause,
  onAdjustWeeks,
  onUpdateTargets,
  onSwitchPhase,
  onOpenEndFlow,
}: {
  isOpen: boolean;
  onClose: () => void;
  phase: NutritionPhase | null;
  todayIso: string;
  busy: boolean;
  onTogglePause: () => Promise<void>;
  onAdjustWeeks: (deltaWeeks: number) => Promise<void>;
  onUpdateTargets: (patch: {
    target_kcal: number;
    target_protein_g: number;
    target_carbs_g: number;
    target_fat_g: number;
  }) => Promise<void>;
  onSwitchPhase: () => void;
  onOpenEndFlow: () => void;
}) {
  const { preferences } = usePreferences();
  const [editing, setEditing] = useState(false);
  const [kcalDraft, setKcalDraft] = useState(phase?.target_kcal ?? 2400);
  const [pDraft, setPDraft] = useState(phase?.target_protein_g ?? 180);
  const [cDraft, setCDraft] = useState(phase?.target_carbs_g ?? 250);
  const [fDraft, setFDraft] = useState(phase?.target_fat_g ?? 70);

  if (!phase) return null;

  const progress = computePhaseProgress(phase, todayIso);
  const effective = getEffectivePhaseTargets(phase, todayIso);
  const energyUnit = preferences.primary_energy_unit;

  const openEditor = () => {
    setKcalDraft(phase.target_kcal);
    setPDraft(phase.target_protein_g);
    setCDraft(phase.target_carbs_g);
    setFDraft(phase.target_fat_g);
    setEditing(true);
  };

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={() => {
        setEditing(false);
        onClose();
      }}
      title={phase.name}
      subtitle={
        phase.status === 'paused'
          ? `Paused · Week ${progress.currentWeek} of ${progress.totalWeeks}`
          : progress.isEnded
            ? 'Phase target date reached'
            : `${progress.remainingDays} days left · Week ${progress.currentWeek} of ${progress.totalWeeks}`
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl bg-elevated border border-line p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-[12px] text-muted tabular-nums">
            <span>
              {phase.start_date} to {phase.end_date}
            </span>
            <span className="font-semibold text-ink">
              {progress.percentComplete}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-surface overflow-hidden">
            <div
              className="h-full rounded-full bg-accent transition-all"
              style={{ width: `${progress.percentComplete}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[12px] tabular-nums pt-0.5">
            <span className="font-semibold text-ink">
              <UnitDisplay value={effective.kcal} type="energy" />
            </span>
            <span className="text-muted">
              P {effective.protein_g}g · C {effective.carbs_g}g · F {effective.fat_g}g
            </span>
          </div>
        </div>

        {!editing ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onTogglePause()}
                className="min-h-[48px] px-3 rounded-xl border border-line bg-elevated text-[13px] font-semibold text-ink inline-flex items-center justify-center gap-2 hover:border-line-strong disabled:opacity-60"
              >
                {phase.status === 'paused' ? (
                  <>
                    <Play className="w-4 h-4 text-accent" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-4 h-4 text-muted" />
                    <span>Pause Timer</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between rounded-xl border border-line bg-elevated px-1.5">
                <button
                  type="button"
                  disabled={busy || phase.duration_weeks <= 1}
                  aria-label="Reduce by 1 week"
                  onClick={() => void onAdjustWeeks(-1)}
                  className="min-h-[44px] min-w-[44px] rounded-lg inline-flex items-center justify-center text-ink hover:bg-surface disabled:opacity-40"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-[12px] font-semibold text-ink tabular-nums">
                  {phase.duration_weeks}w
                </span>
                <button
                  type="button"
                  disabled={busy || phase.duration_weeks >= 52}
                  aria-label="Extend by 1 week"
                  onClick={() => void onAdjustWeeks(1)}
                  className="min-h-[44px] min-w-[44px] rounded-lg inline-flex items-center justify-center text-ink hover:bg-surface disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={openEditor}
                className="min-h-[48px] px-3 rounded-xl border border-line bg-surface text-[13px] font-semibold text-ink hover:border-line-strong"
              >
                Edit Targets
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSwitchPhase();
                }}
                className="min-h-[48px] px-3 rounded-xl border border-accent/40 bg-accent-soft text-[13px] font-semibold text-accent hover:border-accent"
              >
                Switch Phase
              </button>
            </div>

            {progress.isEnded && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEndFlow();
                }}
                className="w-full min-h-[48px] rounded-xl bg-accent text-on-accent text-[13px] font-semibold inline-flex items-center justify-center gap-2"
              >
                <span>Complete Phase & Plan Next</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[11px] text-muted mb-1">
                  Energy ({energyUnit})
                </label>
                <NumericInput
                  integer
                  min={800}
                  max={42000}
                  value={displayEnergyFromKcal(kcalDraft, energyUnit)}
                  onCommit={(v) => setKcalDraft(kcalFromDisplayEnergy(v, energyUnit))}
                  onLiveChange={(v) => setKcalDraft(kcalFromDisplayEnergy(v, energyUnit))}
                  className="w-full h-11 rounded-xl border border-line bg-elevated px-2.5 text-[13px] text-ink tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">Protein</label>
                <NumericInput
                  integer
                  min={0}
                  max={600}
                  value={pDraft}
                  onCommit={setPDraft}
                  onLiveChange={setPDraft}
                  className="w-full h-11 rounded-xl border border-line bg-elevated px-2.5 text-[13px] text-ink tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">Carbs</label>
                <NumericInput
                  integer
                  min={0}
                  max={1500}
                  value={cDraft}
                  onCommit={setCDraft}
                  onLiveChange={setCDraft}
                  className="w-full h-11 rounded-xl border border-line bg-elevated px-2.5 text-[13px] text-ink tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted mb-1">Fat</label>
                <NumericInput
                  integer
                  min={0}
                  max={400}
                  value={fDraft}
                  onCommit={setFDraft}
                  onLiveChange={setFDraft}
                  className="w-full h-11 rounded-xl border border-line bg-elevated px-2.5 text-[13px] text-ink tabular-nums"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="flex-1 min-h-[48px] rounded-xl border border-line bg-elevated text-[13px] font-medium text-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onUpdateTargets({
                    target_kcal: kcalDraft,
                    target_protein_g: pDraft,
                    target_carbs_g: cDraft,
                    target_fat_g: fDraft,
                  });
                  setEditing(false);
                }}
                className="flex-1 min-h-[48px] rounded-xl bg-accent text-on-accent text-[13px] font-semibold"
              >
                Save Targets
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalSheet>
  );
}

/* ------------------------------------------------------------------ */
/* 3. End-of-Phase & Maintenance Ramp Modal                            */
/* ------------------------------------------------------------------ */

export function EndOfPhaseModal({
  isOpen,
  onClose,
  phase,
  busy,
  onExtendWeeks,
  onSwitchToSetup,
  onStartRamp,
  onStartQueued,
}: {
  isOpen: boolean;
  onClose: () => void;
  phase: NutritionPhase | null;
  busy: boolean;
  onExtendWeeks: (weeks: number) => Promise<void>;
  onSwitchToSetup: () => void;
  onStartRamp: (input: SaveNewPhaseInput) => Promise<void>;
  onStartQueued: () => Promise<void>;
}) {
  const [step, setStep] = useState<'choices' | 'ramp'>('choices');
  const [customExtendWeeks, setCustomExtendWeeks] = useState(2);

  const estimatedMaintenance = phase ? estimateMaintenanceFromPhase(phase) : 2400;
  const [rampMaintenanceKcal, setRampMaintenanceKcal] = useState(estimatedMaintenance);
  const [rampStepKcal, setRampStepKcal] = useState(100);
  const [rampWeeks, setRampWeeks] = useState(4);
  const [queuedPresetId, setQueuedPresetId] = useState<string>('none');

  const rampPlan = useMemo(() => {
    if (!phase) return null;
    return buildMaintenanceRampPlan({
      currentKcal: phase.target_kcal,
      maintenanceKcal: rampMaintenanceKcal,
      proteinG: phase.target_protein_g,
      carbsG: phase.target_carbs_g,
      fatG: phase.target_fat_g,
      stepKcal: rampStepKcal,
      durationWeeks: rampWeeks,
    });
  }, [phase, rampMaintenanceKcal, rampStepKcal, rampWeeks]);

  if (!phase) return null;

  const openRampBuilder = () => {
    const est = estimateMaintenanceFromPhase(phase);
    const autoPlan = buildMaintenanceRampPlan({
      currentKcal: phase.target_kcal,
      maintenanceKcal: est,
      proteinG: phase.target_protein_g,
      carbsG: phase.target_carbs_g,
      fatG: phase.target_fat_g,
      stepKcal: 100,
    });
    setRampMaintenanceKcal(est);
    setRampStepKcal(Math.abs(autoPlan.stepKcal) || 100);
    setRampWeeks(autoPlan.durationWeeks);
    setQueuedPresetId('none');
    setStep('ramp');
  };

  const handleConfirmRamp = async () => {
    if (!rampPlan) return;
    let queued: QueuedNextPhase | null = null;
    const preset = NUTRITION_PHASE_PRESETS.find((p) => p.id === queuedPresetId);
    if (preset) {
      const lastWeek = rampPlan.weeks[rampPlan.weeks.length - 1];
      queued = buildQueuedPhaseFromPreset(preset, {
        kcal: lastWeek.kcal,
        protein_g: lastWeek.protein_g,
        carbs_g: lastWeek.carbs_g,
        fat_g: lastWeek.fat_g,
      });
    }

    await onStartRamp({
      name: 'Maintenance Ramp',
      phase_type: 'maintenance_ramp',
      duration_weeks: rampPlan.durationWeeks,
      target_kcal: phase.target_kcal,
      target_protein_g: phase.target_protein_g,
      target_carbs_g: phase.target_carbs_g,
      target_fat_g: phase.target_fat_g,
      ramp_step_kcal: rampPlan.stepKcal,
      ramp_target_kcal: rampPlan.targetMaintenanceKcal,
      queued_next_phase: queued,
    });
    setStep('choices');
    onClose();
  };

  return (
    <ModalSheet
      isOpen={isOpen}
      onClose={() => {
        setStep('choices');
        onClose();
      }}
      title={step === 'ramp' ? 'Maintenance Ramp' : `${phase.name} Complete`}
      subtitle={
        step === 'ramp'
          ? 'Gradual weekly calorie readjustment'
          : `You completed ${phase.duration_weeks} weeks. Choose your next step.`
      }
    >
      {step === 'choices' ? (
        <div className="space-y-3">
          {phase.queued_next_phase && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                await onStartQueued();
                onClose();
              }}
              className="w-full rounded-xl border border-accent bg-accent-soft p-3.5 text-left flex items-center justify-between gap-2"
            >
              <div>
                <p className="text-[13px] font-semibold text-accent">
                  Start Queued Phase: {phase.queued_next_phase.name}
                </p>
                <p className="text-[12px] text-muted tabular-nums">
                  {phase.queued_next_phase.duration_weeks}w ·{' '}
                  <UnitDisplay
                    value={phase.queued_next_phase.target_kcal}
                    type="energy"
                  />
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-accent shrink-0" />
            </button>
          )}

          {/* Choice 1: Continue Current Phase */}
          <div className="rounded-xl border border-line bg-elevated p-3.5 space-y-2.5">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-accent" />
              <span className="text-[13px] font-semibold text-ink">
                Continue {phase.name}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onExtendWeeks(2);
                  onClose();
                }}
                className="min-h-[44px] px-3 rounded-xl border border-line bg-surface text-[12px] font-semibold text-ink hover:border-accent"
              >
                +2w
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onExtendWeeks(4);
                  onClose();
                }}
                className="min-h-[44px] px-3 rounded-xl border border-line bg-surface text-[12px] font-semibold text-ink hover:border-accent"
              >
                +4w
              </button>
              <NumericInput
                integer
                min={1}
                max={26}
                value={customExtendWeeks}
                onCommit={setCustomExtendWeeks}
                onLiveChange={setCustomExtendWeeks}
                aria-label="Custom extension weeks"
                className="w-16 h-11 rounded-xl border border-line bg-surface px-2 text-center text-[13px] text-ink tabular-nums"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  await onExtendWeeks(customExtendWeeks);
                  onClose();
                }}
                className="flex-1 min-h-[44px] px-3 rounded-xl bg-surface border border-line text-[12px] font-semibold text-accent hover:border-accent"
              >
                Extend
              </button>
            </div>
          </div>

          {/* Choice 2: Move to Maintenance Ramp */}
          <button
            type="button"
            onClick={openRampBuilder}
            className="w-full rounded-xl border border-line bg-elevated p-3.5 text-left flex items-center justify-between gap-3 hover:border-accent transition-colors"
          >
            <div className="flex items-start gap-2.5">
              <TrendingUp className="w-4 h-4 text-positive mt-0.5 shrink-0" />
              <div>
                <p className="text-[13px] font-semibold text-ink">
                  Move to Maintenance Ramp
                </p>
                <p className="text-[12px] text-muted">
                  Step calories gradually each week while holding protein steady
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-muted shrink-0" />
          </button>

          {/* Choice 3: Switch to Another Plan */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onSwitchToSetup();
            }}
            className="w-full rounded-xl border border-line bg-elevated p-3.5 text-left flex items-center justify-between gap-3 hover:border-accent transition-colors"
          >
            <div className="flex items-start gap-2.5">
              <RefreshCw className="w-4 h-4 text-accent mt-0.5 shrink-0" />
              <div>
                <p className="text-[13px] font-semibold text-ink">
                  Switch to Another Plan
                </p>
                <p className="text-[12px] text-muted">
                  Pick a preset or create a custom plan and timeframe
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-muted shrink-0" />
          </button>
        </div>
      ) : (
        <div className="space-y-3.5">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-muted mb-1">
                Maint. (kcal)
              </label>
              <NumericInput
                integer
                min={1000}
                max={6000}
                value={rampMaintenanceKcal}
                onCommit={setRampMaintenanceKcal}
                onLiveChange={setRampMaintenanceKcal}
                className="w-full h-11 rounded-xl border border-line bg-elevated px-2.5 text-[13px] text-ink tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-muted mb-1">
                Step (kcal/wk)
              </label>
              <NumericInput
                integer
                min={25}
                max={300}
                value={rampStepKcal}
                onCommit={setRampStepKcal}
                onLiveChange={setRampStepKcal}
                className="w-full h-11 rounded-xl border border-line bg-elevated px-2.5 text-[13px] text-ink tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] text-muted mb-1">
                Weeks
              </label>
              <NumericInput
                integer
                min={1}
                max={12}
                value={rampWeeks}
                onCommit={setRampWeeks}
                onLiveChange={setRampWeeks}
                className="w-full h-11 rounded-xl border border-line bg-elevated px-2.5 text-[13px] text-ink tabular-nums"
              />
            </div>
          </div>

          {rampPlan && (
            <div className="rounded-xl border border-line bg-elevated p-3 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                Week-by-Week Ramp Preview
              </p>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {rampPlan.weeks.map((w) => (
                  <div
                    key={w.week}
                    className="flex items-center justify-between text-[12px] tabular-nums"
                  >
                    <span className="font-medium text-ink">Week {w.week}</span>
                    <span className="font-semibold text-accent">
                      <UnitDisplay value={w.kcal} type="energy" />
                    </span>
                    <span className="text-muted">
                      P {w.protein_g} · C {w.carbs_g} · F {w.fat_g}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-muted mb-1">
              Queue Next Phase After Ramp (optional)
            </label>
            <select
              value={queuedPresetId}
              onChange={(e) => setQueuedPresetId(e.target.value)}
              className="w-full h-11 rounded-xl border border-line bg-elevated px-3 text-[13px] text-ink focus:outline-none focus:border-accent"
            >
              <option value="none">None (decide when ramp ends)</option>
              {NUTRITION_PHASE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.defaultWeeks}w)
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setStep('choices')}
              className="min-h-[48px] px-4 rounded-xl border border-line bg-elevated text-[13px] font-medium text-muted"
            >
              Back
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmRamp()}
              className="flex-1 min-h-[48px] rounded-xl bg-accent text-on-accent text-[13px] font-semibold disabled:opacity-60"
            >
              {busy ? 'Starting…' : 'Start Maintenance Ramp'}
            </button>
          </div>
        </div>
      )}
    </ModalSheet>
  );
}
