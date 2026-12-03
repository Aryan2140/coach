'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Dumbbell, Flame, SlidersHorizontal, Sparkles } from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import {
  generateDailyPriorityGoal,
  type ExerciseSessionHistory,
} from '@/lib/progressionEngine';
import { formatRecurrenceSummary, getTodayIsoDate, isSplitScheduledOnDate } from '@/lib/schedule';
import type { NutritionLog, SetLog, Split, SplitExercise, WorkoutLog } from '@/types/database';

interface HomeViewProps {
  splits: Split[];
  splitExercises: (SplitExercise & { exercise_name?: string })[];
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  recentWorkouts: WorkoutLog[];
  recentSets: (SetLog & { exercise_name?: string })[];
  todayNutrition: NutritionLog[];
}

export function HomeView({
  splits,
  splitExercises,
  historyByExercise,
  recentWorkouts,
  recentSets,
  todayNutrition,
}: HomeViewProps) {
  const { preferences } = usePreferences();

  const todayIso = getTodayIsoDate();
  const scheduledToday = useMemo(
    () => splits.filter((s) => isSplitScheduledOnDate(s, todayIso)),
    [splits, todayIso]
  );

  const dailyGoal = useMemo(() => {
    const items = scheduledToday.flatMap((split) =>
      splitExercises
        .filter((se) => se.split_id === split.id && se.is_active)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((se) => ({
          config: {
            exerciseId: se.exercise_id,
            exerciseName: se.exercise_name ?? 'Exercise',
            targetSets: se.target_sets,
            repMin: se.rep_min,
            repMax: se.rep_max,
            weightStepKg: Number(se.weight_step_kg),
          },
          sessions: historyByExercise[se.exercise_id] ?? [],
        }))
    );

    return generateDailyPriorityGoal(items, preferences);
  }, [historyByExercise, preferences, scheduledToday, splitExercises]);

  const totalKcal = todayNutrition.reduce((acc, item) => acc + Number(item.energy_kcal || 0), 0);
  const totalProtein = todayNutrition.reduce((acc, item) => acc + Number(item.protein_g || 0), 0);
  const totalCarbs = todayNutrition.reduce((acc, item) => acc + Number(item.carbs_g || 0), 0);
  const totalFat = todayNutrition.reduce((acc, item) => acc + Number(item.fat_g || 0), 0);

  const energyPct =
    preferences.daily_energy_target_kcal > 0
      ? Math.min(100, Math.round((totalKcal / preferences.daily_energy_target_kcal) * 100))
      : 0;

  return (
    <AppShell
      title="Today"
      subtitle={new Date().toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      })}
      rightSlot={
        <Link
          href="/settings"
          aria-label="Unit Settings"
          className="w-8 h-8 rounded-lg bg-[#141418] border border-white/[0.08] flex items-center justify-center text-[#8E8E98] hover:text-[#F5F5F7]"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </Link>
      }
    >
      <div className="space-y-4">
        {/* Daily Priority Goal Card */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#00E5FF]" />
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#00E5FF]">
                Daily Priority Goal
              </span>
            </div>
            <Link
              href="/workout"
              className="inline-flex items-center gap-1 text-[11px] font-mono text-[#8E8E98] hover:text-[#00E5FF]"
            >
              <span>Train</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <p className="text-[14px] font-medium text-[#F5F5F7] leading-snug">
            {dailyGoal.headline}
          </p>
        </section>

        {/* Daily Fuel Snapshot */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#FF5A5F]" />
              <span className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
                Energy & Macros
              </span>
            </div>
            <Link
              href="/nutrition"
              className="inline-flex items-center gap-1 text-[11px] font-mono text-[#00E5FF] hover:underline"
            >
              <span>Open</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <UnitDisplay
              type="energy"
              value={totalKcal}
              primaryClassName="text-2xl font-mono font-semibold text-[#F5F5F7] tabular-nums"
              secondaryClassName="text-sm font-mono text-[#8E8E98] tabular-nums"
            />
            <span className="text-[12px] font-mono text-[#8E8E98]">
              / <UnitDisplay type="energy" value={preferences.daily_energy_target_kcal} className="text-[12px]" />
            </span>
          </div>

          <div className="h-1.5 rounded-full bg-[#0A0A0C] overflow-hidden border border-white/[0.05]">
            <div
              className="h-full rounded-full bg-[#B8FF3B] transition-all duration-300"
              style={{ width: `${energyPct}%` }}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            {[
              {
                label: 'Protein',
                val: totalProtein,
                target: preferences.daily_protein_target_g,
                color: '#00E5FF',
              },
              {
                label: 'Carbs',
                val: totalCarbs,
                target: preferences.daily_carbs_target_g,
                color: '#B8FF3B',
              },
              {
                label: 'Fat',
                val: totalFat,
                target: preferences.daily_fat_target_g,
                color: '#FF5A5F',
              },
            ].map((m) => {
              const pct = m.target > 0 ? Math.min(100, Math.round((m.val / m.target) * 100)) : 0;
              return (
                <div
                  key={m.label}
                  className="rounded-xl bg-[#0A0A0C] border border-white/[0.06] p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#8E8E98]">
                    <span>{m.label}</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="text-[13px] font-mono font-semibold text-[#F5F5F7] tabular-nums">
                    {Math.round(m.val)}
                    <span className="text-[#8E8E98] text-[11px] font-normal">/{Math.round(m.target)}g</span>
                  </div>
                  <div className="h-1 rounded-full bg-[#141418] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: m.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Active Training Splits */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Dumbbell className="w-4 h-4 text-[#00E5FF]" />
              <span className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
                Training Splits ({splits.length})
              </span>
            </div>
            <Link
              href="/workout"
              className="inline-flex items-center gap-1 text-[11px] font-mono text-[#00E5FF] hover:underline"
            >
              <span>Workout</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {splits.length === 0 ? (
            <div className="rounded-xl bg-[#0A0A0C] border border-dashed border-white/[0.10] p-4 flex items-center justify-between gap-3">
              <span className="text-[13px] text-[#8E8E98]">No splits configured yet.</span>
              <Link
                href="/workout?action=new-split"
                className="px-3 py-1.5 rounded-lg bg-[#9D6BFF]/15 border border-[#9D6BFF]/40 text-[#9D6BFF] text-[12px] font-medium shrink-0"
              >
                + New Split
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {splits.slice(0, 4).map((split) => {
                const isToday = isSplitScheduledOnDate(split, todayIso);
                return (
                  <Link
                    key={split.id}
                    href="/workout"
                    className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] p-3 flex items-center justify-between hover:border-white/[0.15] transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] font-medium text-[#F5F5F7]">
                          {split.name}
                        </span>
                        {isToday && (
                          <span className="px-1.5 py-0.5 rounded bg-[#00E5FF]/15 text-[#00E5FF] text-[9px] font-mono uppercase">
                            Today
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-[#8E8E98] mt-0.5">
                        {formatRecurrenceSummary(split)}
                      </div>
                    </div>
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{
                        backgroundColor:
                          split.accent_color === 'cyan'
                            ? '#00E5FF'
                            : split.accent_color === 'lime'
                            ? '#B8FF3B'
                            : split.accent_color === 'coral'
                            ? '#FF5A5F'
                            : '#9D6BFF',
                      }}
                    />
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Sets */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
              Recent Sets ({recentWorkouts.length} sessions)
            </span>
            <Link
              href="/workout?action=unscheduled"
              className="text-[11px] font-mono text-[#00E5FF] hover:underline"
            >
              + Quick Log
            </Link>
          </div>

          {recentSets.length === 0 ? (
            <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.06] px-3.5 py-3 text-[12px] font-mono text-[#8E8E98] flex items-center justify-between">
              <span>No sets logged yet.</span>
              <UnitDisplay type="mass" value={60} className="text-[12px] opacity-60" />
            </div>
          ) : (
            <div className="space-y-2">
              {recentSets.slice(0, 5).map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl bg-[#0A0A0C] border border-white/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[#F5F5F7] truncate">
                      {s.exercise_name ?? 'Exercise'}
                    </div>
                    <div className="text-[11px] font-mono text-[#8E8E98]">
                      Set {s.set_number} · {s.reps} reps
                      {s.is_estimated ? ' · EST' : ''}
                    </div>
                  </div>
                  <UnitDisplay type="mass" value={Number(s.weight_kg)} className="text-[13px] shrink-0" />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
