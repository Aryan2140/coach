'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import {
  addDaysIso,
  computeEndDate,
  computePhaseProgress,
  diffDaysIso,
  getEffectivePhaseTargets,
} from '@/lib/nutritionCoach';
import { getTodayIsoDate } from '@/lib/schedule';
import { createClient } from '@/lib/supabase/client';
import type {
  NutritionPhase,
  NutritionPhaseType,
  QueuedNextPhase,
} from '@/types/database';

function getPhaseCacheKey(userId: string): string {
  return `coach_nutrition_phases_v1_${userId}`;
}

interface CachedPhaseBundle {
  activePhase: NutritionPhase | null;
  templates: NutritionPhase[];
}

function readPhaseCache(userId: string): CachedPhaseBundle | null {
  if (typeof window === 'undefined' || !userId) return null;
  try {
    const raw = window.localStorage.getItem(getPhaseCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPhaseBundle;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      activePhase: parsed.activePhase ?? null,
      templates: Array.isArray(parsed.templates) ? parsed.templates : [],
    };
  } catch {
    return null;
  }
}

function writePhaseCache(userId: string, bundle: CachedPhaseBundle): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(getPhaseCacheKey(userId), JSON.stringify(bundle));
  } catch {
    // ignore quota errors
  }
}

export interface SaveNewPhaseInput {
  name: string;
  phase_type: NutritionPhaseType;
  duration_weeks: number;
  target_kcal: number;
  target_protein_g: number;
  target_carbs_g: number;
  target_fat_g: number;
  ramp_step_kcal?: number | null;
  ramp_target_kcal?: number | null;
  queued_next_phase?: QueuedNextPhase | null;
  saveAsTemplate?: boolean;
}

export function useNutritionPhase(userId: string) {
  const { preferences, updatePreferences } = usePreferences();
  const todayIso = getTodayIsoDate();

  const [bundle, setBundle] = useState<CachedPhaseBundle>(() => {
    const cached = readPhaseCache(userId);
    return cached ?? { activePhase: null, templates: [] };
  });
  const [busy, setBusy] = useState(false);

  const persistBundle = useCallback(
    (next: CachedPhaseBundle) => {
      setBundle(next);
      writePhaseCache(userId, next);
    },
    [userId]
  );

  const syncTargetsToPreferences = useCallback(
    async (phase: NutritionPhase) => {
      const effective = getEffectivePhaseTargets(phase, getTodayIsoDate());
      if (
        Math.round(preferences.daily_energy_target_kcal) === effective.kcal &&
        Math.round(preferences.daily_protein_target_g) === effective.protein_g &&
        Math.round(preferences.daily_carbs_target_g) === effective.carbs_g &&
        Math.round(preferences.daily_fat_target_g) === effective.fat_g
      ) {
        return;
      }
      await updatePreferences({
        daily_energy_target_kcal: effective.kcal,
        daily_protein_target_g: effective.protein_g,
        daily_carbs_target_g: effective.carbs_g,
        daily_fat_target_g: effective.fat_g,
      });
    },
    [
      preferences.daily_carbs_target_g,
      preferences.daily_energy_target_kcal,
      preferences.daily_fat_target_g,
      preferences.daily_protein_target_g,
      updatePreferences,
    ]
  );

  // Background fetch from Supabase
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const load = async () => {
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from('nutrition_phases')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(40);
        if (error || !data || cancelled) return;

        const rows = data as NutritionPhase[];
        const active =
          rows.find(
            (r) => !r.is_template && (r.status === 'active' || r.status === 'paused')
          ) ?? null;
        const templates = rows.filter((r) => Boolean(r.is_template));

        const nextBundle = { activePhase: active, templates };
        setBundle(nextBundle);
        writePhaseCache(userId, nextBundle);

        // Auto-apply weekly Maintenance Ramp targets if active ramp week advanced
        if (active && active.status === 'active' && active.phase_type === 'maintenance_ramp') {
          const progress = computePhaseProgress(active, getTodayIsoDate());
          if (!progress.isEnded) {
            await syncTargetsToPreferences(active);
          }
        }
      } catch {
        // ignore offline errors
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [userId, syncTargetsToPreferences]);

  const startPhase = useCallback(
    async (input: SaveNewPhaseInput) => {
      if (!userId) return;
      setBusy(true);
      try {
        const supabase = createClient();
        const startIso = getTodayIsoDate();
        const weeks = Math.max(1, Math.min(52, Math.round(input.duration_weeks)));
        const endIso = computeEndDate(startIso, weeks);

        // Complete any existing active/paused phase
        await supabase
          .from('nutrition_phases')
          .update({ status: 'completed' })
          .eq('user_id', userId)
          .eq('is_template', false)
          .in('status', ['active', 'paused']);

        const rowPayload = {
          user_id: userId,
          name: input.name.trim() || 'Custom Phase',
          phase_type: input.phase_type,
          start_date: startIso,
          duration_weeks: weeks,
          end_date: endIso,
          status: 'active' as const,
          paused_at: null,
          target_kcal: Math.max(800, Math.min(10000, Math.round(input.target_kcal))),
          target_protein_g: Math.max(0, Math.round(input.target_protein_g)),
          target_carbs_g: Math.max(0, Math.round(input.target_carbs_g)),
          target_fat_g: Math.max(0, Math.round(input.target_fat_g)),
          ramp_step_kcal: input.ramp_step_kcal ?? null,
          ramp_target_kcal: input.ramp_target_kcal ?? null,
          queued_next_phase: input.queued_next_phase ?? null,
          is_template: false,
        };

        const { data, error } = await supabase
          .from('nutrition_phases')
          .insert(rowPayload)
          .select('*')
          .single<NutritionPhase>();

        if (error || !data) {
          throw new Error(error?.message || 'Failed to save nutrition phase.');
        }

        let nextTemplates = bundle.templates;
        if (input.saveAsTemplate) {
          const { data: tplData } = await supabase
            .from('nutrition_phases')
            .insert({
              ...rowPayload,
              status: 'completed',
              is_template: true,
            })
            .select('*')
            .single<NutritionPhase>();
          if (tplData) {
            nextTemplates = [tplData, ...bundle.templates];
          }
        }

        persistBundle({ activePhase: data, templates: nextTemplates });
        await syncTargetsToPreferences(data);
      } finally {
        setBusy(false);
      }
    },
    [bundle.templates, persistBundle, syncTargetsToPreferences, userId]
  );

  const togglePausePhase = useCallback(async () => {
    const phase = bundle.activePhase;
    if (!userId || !phase) return;
    setBusy(true);
    try {
      const supabase = createClient();
      const nowIso = new Date().toISOString();
      let patch: Partial<NutritionPhase>;

      if (phase.status === 'active') {
        patch = { status: 'paused', paused_at: nowIso };
      } else {
        // Shift end_date forward by paused days so remaining time is preserved
        const pausedDays = phase.paused_at
          ? Math.max(0, diffDaysIso(phase.paused_at.slice(0, 10), getTodayIsoDate()))
          : 0;
        patch = {
          status: 'active',
          paused_at: null,
          end_date: addDaysIso(phase.end_date, pausedDays),
        };
      }

      const { data, error } = await supabase
        .from('nutrition_phases')
        .update(patch)
        .eq('id', phase.id)
        .eq('user_id', userId)
        .select('*')
        .single<NutritionPhase>();

      if (error || !data) throw new Error(error?.message || 'Failed to update phase.');
      persistBundle({ ...bundle, activePhase: data });
    } finally {
      setBusy(false);
    }
  }, [bundle, persistBundle, userId]);

  const extendPhaseWeeks = useCallback(
    async (deltaWeeks: number) => {
      const phase = bundle.activePhase;
      if (!userId || !phase) return;
      const nextWeeks = Math.max(1, Math.min(52, phase.duration_weeks + deltaWeeks));
      if (nextWeeks === phase.duration_weeks) return;

      setBusy(true);
      try {
        const supabase = createClient();
        const nextEndDate = addDaysIso(phase.end_date, (nextWeeks - phase.duration_weeks) * 7);
        const { data, error } = await supabase
          .from('nutrition_phases')
          .update({
            duration_weeks: nextWeeks,
            end_date: nextEndDate,
            status: 'active',
            paused_at: null,
          })
          .eq('id', phase.id)
          .eq('user_id', userId)
          .select('*')
          .single<NutritionPhase>();

        if (error || !data) throw new Error(error?.message || 'Failed to extend phase.');
        persistBundle({ ...bundle, activePhase: data });
      } finally {
        setBusy(false);
      }
    },
    [bundle, persistBundle, userId]
  );

  const updatePhaseTargets = useCallback(
    async (patch: {
      name?: string;
      target_kcal: number;
      target_protein_g: number;
      target_carbs_g: number;
      target_fat_g: number;
    }) => {
      const phase = bundle.activePhase;
      if (!userId || !phase) return;
      setBusy(true);
      try {
        const supabase = createClient();
        const { data, error } = await supabase
          .from('nutrition_phases')
          .update({
            ...(patch.name !== undefined ? { name: patch.name.trim() || phase.name } : {}),
            target_kcal: Math.max(800, Math.min(10000, Math.round(patch.target_kcal))),
            target_protein_g: Math.max(0, Math.round(patch.target_protein_g)),
            target_carbs_g: Math.max(0, Math.round(patch.target_carbs_g)),
            target_fat_g: Math.max(0, Math.round(patch.target_fat_g)),
          })
          .eq('id', phase.id)
          .eq('user_id', userId)
          .select('*')
          .single<NutritionPhase>();

        if (error || !data) throw new Error(error?.message || 'Failed to update targets.');
        persistBundle({ ...bundle, activePhase: data });
        await syncTargetsToPreferences(data);
      } finally {
        setBusy(false);
      }
    },
    [bundle, persistBundle, syncTargetsToPreferences, userId]
  );

  const startQueuedPhase = useCallback(async () => {
    const queued = bundle.activePhase?.queued_next_phase;
    if (!queued) return;
    await startPhase({
      name: queued.name,
      phase_type: queued.phase_type,
      duration_weeks: queued.duration_weeks,
      target_kcal: queued.target_kcal,
      target_protein_g: queued.target_protein_g,
      target_carbs_g: queued.target_carbs_g,
      target_fat_g: queued.target_fat_g,
    });
  }, [bundle.activePhase?.queued_next_phase, startPhase]);

  const activePhase = bundle.activePhase;
  const progress = activePhase ? computePhaseProgress(activePhase, todayIso) : null;

  return {
    activePhase,
    templates: bundle.templates,
    progress,
    busy,
    todayIso,
    startPhase,
    togglePausePhase,
    extendPhaseWeeks,
    updatePhaseTargets,
    startQueuedPhase,
  };
}
