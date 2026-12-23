import {
  buildBodyweightTrend,
  computeAdaptiveTdee,
} from './bodyweightAnalytics';
import { addDaysIso, computePhaseProgress } from './nutritionCoach';
import {
  buildMacroAdherenceSummary,
  buildMuscleVolumeLandmarks,
  buildOverloadVelocitySummary,
  type ConsistencyDay,
} from './progressAnalytics';
import type { ExerciseSessionHistory } from './progressionEngine';
import type {
  BodyweightLog,
  Exercise,
  NutritionLog,
  NutritionPhase,
} from '../types/database';

export type WeeklyFeedbackVerdict =
  | 'on_track'
  | 'adjust'
  | 'deload_watch'
  | 'need_data';

export type FeedbackItemTone = 'good' | 'tweak' | 'focus';

export type FeedbackCategory =
  | 'nutrition'
  | 'protein'
  | 'volume'
  | 'recovery'
  | 'consistency';

export interface WeeklyFeedbackItem {
  id: string;
  category: FeedbackCategory;
  tone: FeedbackItemTone;
  title: string;
  action: string;
  rationale: string;
  suggestedKcalTarget?: number;
}

export interface SundayCheckInSchedule {
  isSunday: boolean;
  lastSundayIso: string;
  nextSundayIso: string;
  daysUntilSunday: number;
  label: string;
}

export interface WeeklyFeedbackSignals {
  weightRateLabel: string;
  proteinLabel: string;
  liftsLabel: string;
}

export interface WeeklyFeedbackReport {
  schedule: SundayCheckInSchedule;
  verdict: WeeklyFeedbackVerdict;
  verdictTitle: string;
  verdictSummary: string;
  signals: WeeklyFeedbackSignals;
  primaryItem: WeeklyFeedbackItem | null;
  secondaryItems: WeeklyFeedbackItem[];
  items: WeeklyFeedbackItem[];
  recommendedCaloriesKcal: number | null;
  suggestDeload: boolean;
  contextSummaryForAi: string;
}

function parseIsoDateUtc(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return new Date();
  }
  return new Date(Date.UTC(y, m - 1, d));
}

export function getSundayCheckInSchedule(todayIso: string): SundayCheckInSchedule {
  const dt = parseIsoDateUtc(todayIso);
  const dow = dt.getUTCDay(); // 0 = Sunday
  const isSunday = dow === 0;
  const lastSundayIso = addDaysIso(todayIso, -dow);
  const daysUntilSunday = isSunday ? 0 : 7 - dow;
  const nextSundayIso = isSunday ? todayIso : addDaysIso(todayIso, daysUntilSunday);

  const label = isSunday
    ? `Sunday Check-In (${todayIso})`
    : `Weekly Review (next Sunday check-in in ${daysUntilSunday}d)`;

  return {
    isSunday,
    lastSundayIso,
    nextSundayIso,
    daysUntilSunday,
    label,
  };
}

/**
 * Generates an evidence-based weekly Sunday check-in and coaching feedback report
 * combining bodyweight trends, Adaptive TDEE, active nutrition phase goals,
 * protein adequacy (g/kg), hypertrophy volume landmarks (MEV/MAV/MRV),
 * progressive overload momentum, and consistency.
 */
export function buildWeeklyFeedbackReport(params: {
  todayIso: string;
  activePhase: NutritionPhase | null;
  targetKcal: number;
  targetProteinG: number;
  bodyweightLogs: Pick<BodyweightLog, 'logged_date' | 'weight_kg'>[];
  nutritionLogs: Pick<
    NutritionLog,
    'logged_date' | 'energy_kcal' | 'protein_g' | 'carbs_g' | 'fat_g'
  >[];
  exercises: Exercise[];
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  consistencyDays: ConsistencyDay[];
}): WeeklyFeedbackReport {
  const {
    todayIso,
    activePhase,
    targetKcal,
    targetProteinG,
    bodyweightLogs,
    nutritionLogs,
    exercises,
    historyByExercise,
    consistencyDays,
  } = params;

  const schedule = getSundayCheckInSchedule(todayIso);
  const bwTrend = buildBodyweightTrend(bodyweightLogs, '4W', todayIso);
  const tdee = computeAdaptiveTdee({
    bodyweightLogs,
    nutritionLogs,
    currentTargetKcal: targetKcal,
    todayIso,
  });
  const macroAdherence = buildMacroAdherenceSummary({
    nutritionLogs,
    targetKcal,
    targetProteinG,
    latestBodyweightKg: bwTrend.latestAvg7Kg,
    timeframe: '4W',
    todayIso,
  });
  const overload = buildOverloadVelocitySummary({
    exercises,
    historyByExercise,
    timeframe: '4W',
    todayIso,
  });
  const landmarks = buildMuscleVolumeLandmarks({
    exercises,
    historyByExercise,
    todayIso,
  });

  const last7Days = consistencyDays.slice(-7);
  const activeDaysLast7 = last7Days.filter(
    (d) => d.hasWorkout || d.hasCardio || d.hitMacros
  ).length;
  const workoutsLast7 = last7Days.filter((d) => d.hasWorkout).length;
  const activeDays28 = consistencyDays.filter(
    (d) => d.hasWorkout || d.hasCardio || d.hitMacros
  ).length;

  const items: WeeklyFeedbackItem[] = [];
  let recommendedCaloriesKcal: number | null = null;
  let suggestDeload = false;

  const hasNutritionData = macroAdherence.loggedDays >= 4;
  const hasWeightTrend = bwTrend.weeklyChangePct !== null && bwTrend.latestAvg7Kg !== null;
  const phaseType =
    activePhase && activePhase.status === 'active'
      ? activePhase.phase_type
      : null;

  /* 1. Energy Balance & Weight Rate vs Active Phase */
  if (phaseType === 'deload') {
    items.push({
      id: 'nutrition-deload',
      category: 'nutrition',
      tone: 'good',
      title: 'Deload Week Fueling',
      action: 'Hold maintenance calories and keep protein steady while weights stay at 85%.',
      rationale:
        'Eating at maintenance during a deload accelerates glycogen replenishment and systemic fatigue clearance.',
    });
  } else if (hasWeightTrend && bwTrend.weeklyChangePct !== null) {
    const ratePct = bwTrend.weeklyChangePct;
    const baseKcal = Math.round(
      macroAdherence.loggedDays >= 5 ? macroAdherence.avgKcal : targetKcal
    );

    if (phaseType === 'cut' || phaseType === 'mini_cut') {
      const minLoss = phaseType === 'mini_cut' ? -1.25 : -1.0;
      const maxLoss = phaseType === 'mini_cut' ? -0.55 : -0.35;

      if (ratePct > maxLoss) {
        const nextKcal = Math.max(1200, Math.round((baseKcal - 175) / 25) * 25);
        recommendedCaloriesKcal = nextKcal;
        items.push({
          id: 'nutrition-cut-slow',
          category: 'nutrition',
          tone: 'tweak',
          title: 'Fat Loss Rate Below Target',
          action: `Trim ~150 to 200 kcal/day (to ~${nextKcal} kcal) or add 15 min daily low-impact cardio.`,
          rationale: `7-day trend is ${ratePct > 0 ? '+' : ''}${ratePct.toFixed(2)}%/wk. Evidence supports 0.5 to 1.0% bodyweight loss/wk to preserve muscle.`,
          suggestedKcalTarget: nextKcal,
        });
      } else if (ratePct < minLoss) {
        const nextKcal = Math.round((baseKcal + 150) / 25) * 25;
        recommendedCaloriesKcal = nextKcal;
        items.push({
          id: 'nutrition-cut-fast',
          category: 'nutrition',
          tone: 'focus',
          title: 'Losing Weight Faster Than Ideal',
          action: `Add ~150 kcal/day from carbs (to ~${nextKcal} kcal) to protect lean mass and training output.`,
          rationale: `Trend is ${ratePct.toFixed(2)}%/wk. Dropping faster than ~1.0%/wk increases lean tissue loss and fatigue risk.`,
          suggestedKcalTarget: nextKcal,
        });
      } else {
        items.push({
          id: 'nutrition-cut-good',
          category: 'nutrition',
          tone: 'good',
          title: 'Cut Pace Is Dialed In',
          action: 'Keep current calories and macro targets unchanged this week.',
          rationale: `Averaging ${ratePct.toFixed(2)}%/wk, right inside the 0.5 to 1.0%/wk lean-mass-sparing zone.`,
        });
      }
    } else if (phaseType === 'lean_bulk') {
      if (ratePct < 0.1) {
        const nextKcal = Math.round((baseKcal + 175) / 25) * 25;
        recommendedCaloriesKcal = nextKcal;
        items.push({
          id: 'nutrition-bulk-slow',
          category: 'nutrition',
          tone: 'tweak',
          title: 'Lean Bulk Weight Trend Flat',
          action: `Add ~150 to 200 kcal/day (to ~${nextKcal} kcal), primarily from carbohydrates around training.`,
          rationale: `Trend is ${ratePct > 0 ? '+' : ''}${ratePct.toFixed(2)}%/wk. Aim for +0.2 to +0.5%/wk to support hypertrophy without spinning wheels.`,
          suggestedKcalTarget: nextKcal,
        });
      } else if (ratePct > 0.65) {
        const nextKcal = Math.max(1400, Math.round((baseKcal - 150) / 25) * 25);
        recommendedCaloriesKcal = nextKcal;
        items.push({
          id: 'nutrition-bulk-fast',
          category: 'nutrition',
          tone: 'tweak',
          title: 'Surplus Running Slightly Hot',
          action: `Pull back ~150 kcal/day (to ~${nextKcal} kcal) to keep gains lean.`,
          rationale: `Gaining +${ratePct.toFixed(2)}%/wk. Exceeding ~0.5%/wk adds more body fat without extra muscle growth.`,
          suggestedKcalTarget: nextKcal,
        });
      } else {
        items.push({
          id: 'nutrition-bulk-good',
          category: 'nutrition',
          tone: 'good',
          title: 'Lean Bulk Rate On Target',
          action: 'Hold current calories steady and focus on progressive overload.',
          rationale: `Gaining +${ratePct.toFixed(2)}%/wk, squarely in the +0.2 to +0.5%/wk lean hypertrophy zone.`,
        });
      }
    } else {
      // Maintenance, recomp, ramp, custom, or no active phase
      if (tdee.estimatedTdeeKcal !== null && tdee.deltaVsTargetKcal !== null && Math.abs(tdee.deltaVsTargetKcal) >= 150) {
        recommendedCaloriesKcal = tdee.estimatedTdeeKcal;
        items.push({
          id: 'nutrition-tdee-sync',
          category: 'nutrition',
          tone: 'tweak',
          title: 'Adaptive TDEE Differs From Target',
          action: `Consider updating maintenance calories toward ~${tdee.estimatedTdeeKcal} kcal (${tdee.deltaVsTargetKcal > 0 ? '+' : ''}${tdee.deltaVsTargetKcal} vs current).`,
          rationale: tdee.explanation,
          suggestedKcalTarget: tdee.estimatedTdeeKcal,
        });
      } else if (Math.abs(ratePct) <= 0.3) {
        items.push({
          id: 'nutrition-maint-good',
          category: 'nutrition',
          tone: 'good',
          title: 'Weight Holding Steady',
          action: 'Maintain your current energy intake.',
          rationale: `7-day trend is ${ratePct > 0 ? '+' : ''}${ratePct.toFixed(2)}%/wk, indicating stable energy balance.`,
        });
      }
    }
  } else if (hasNutritionData) {
    items.push({
      id: 'nutrition-need-bw',
      category: 'nutrition',
      tone: 'tweak',
      title: 'Log Morning Weigh-Ins For Calorie Adjustments',
      action: 'Log 3 to 4 weigh-ins per week under Body & Fuel to unlock automatic Sunday calorie tweaks.',
      rationale: 'Pairing 7-day average weight with logged intake is the most reliable way to dial in calories.',
    });
  }

  /* 2. Protein Adequacy (1.6 - 2.2 g/kg BW; higher in a cut) */
  if (hasNutritionData) {
    const isCutting = phaseType === 'cut' || phaseType === 'mini_cut';
    const minGPerKg = isCutting ? 1.9 : 1.6;
    const proteinPerKg = macroAdherence.proteinPerKgBw;

    if (proteinPerKg !== null && proteinPerKg < minGPerKg) {
      const targetRecommendedG = Math.round((bwTrend.latestAvg7Kg ?? 75) * minGPerKg);
      items.push({
        id: 'protein-low-gkg',
        category: 'protein',
        tone: 'focus',
        title: 'Protein Below Hypertrophy Optimal Zone',
        action: `Aim for at least ${targetRecommendedG}g/day (~${minGPerKg.toFixed(1)} g/kg bodyweight).`,
        rationale: `Current average is ${macroAdherence.avgProteinG}g (${proteinPerKg.toFixed(2)} g/kg). Meta-analyses support 1.6 to 2.2 g/kg daily (higher during a cut) to maximize muscle retention.`,
      });
    } else if (macroAdherence.proteinHitRatePct < 70 && targetProteinG > 0) {
      items.push({
        id: 'protein-consistency',
        category: 'protein',
        tone: 'tweak',
        title: 'Protein Consistency Dipping',
        action: `Anchor an extra 25 to 35g protein serving earlier in the day to hit ${targetProteinG}g more reliably.`,
        rationale: `You hit >= 90% of your protein goal on ${macroAdherence.proteinHitRatePct}% of logged days.`,
      });
    } else {
      items.push({
        id: 'protein-good',
        category: 'protein',
        tone: 'good',
        title: 'Protein Intake Dialed In',
        action: 'Keep your current protein distribution across meals.',
        rationale: proteinPerKg !== null
          ? `Averaging ${macroAdherence.avgProteinG}g/day (${proteinPerKg.toFixed(2)} g/kg), right inside the evidence-based hypertrophy range.`
          : `Averaging ${macroAdherence.avgProteinG}g/day with ${macroAdherence.proteinHitRatePct}% daily goal adherence.`,
      });
    }
  }

  /* 3. Progressive Overload & Deload Readiness */
  if (overload.trackedLifts >= 2) {
    if (overload.readinessLabel === 'Deload Watch' && phaseType !== 'deload') {
      suggestDeload = true;
      items.push({
        id: 'recovery-deload-watch',
        category: 'recovery',
        tone: 'focus',
        title: 'Fatigue / Deload Signal Detected',
        action: 'Consider running a 1-week Deload Week (maintenance calories + 85% working weights) via Nutrition Phases.',
        rationale: `${overload.stallingCount} of ${overload.trackedLifts} tracked lifts stalled or dipped recently. A brief deload dissipates fatigue while preserving hypertrophy.`,
      });
    } else if (overload.readinessLabel === 'Strong Momentum') {
      items.push({
        id: 'recovery-momentum-good',
        category: 'recovery',
        tone: 'good',
        title: 'Strong Progressive Overload',
        action: 'Stay the course. Keep pushing 1 to 2 reps from failure on key compounds.',
        rationale: `${overload.progressingCount} of ${overload.trackedLifts} tracked lifts improved e1RM recently.`,
      });
    }
  }

  /* 4. Hypertrophy Volume Landmarks (MEV / MAV / MRV) */
  const overMrv = landmarks.filter((m) => m.status === 'over_mrv');
  const underMev = landmarks.filter((m) => m.status === 'below_mev' && m.effectiveSets > 0);
  if (overMrv.length > 0) {
    const names = overMrv.slice(0, 2).map((m) => m.muscle).join(' and ');
    items.push({
      id: 'volume-over-mrv',
      category: 'volume',
      tone: 'tweak',
      title: `High Weekly Volume on ${names}`,
      action: `Watch joint recovery and consider trimming 2 to 4 weekly sets for ${names} if soreness lingers.`,
      rationale: 'Training past Maximum Recoverable Volume (>20 hard sets/wk) often yields diminishing hypertrophy returns and elevated fatigue.',
    });
  } else if (underMev.length > 0 && landmarks.length >= 3) {
    const names = underMev.slice(0, 2).map((m) => m.muscle).join(' and ');
    items.push({
      id: 'volume-under-mev',
      category: 'volume',
      tone: 'tweak',
      title: `Low Weekly Volume on ${names}`,
      action: `If ${names} are priority muscles, add 2 to 4 hard sets per week to reach Minimum Effective Volume.`,
      rationale: 'Most muscle groups respond best to 8 to 16 hard sets/week for steady hypertrophy.',
    });
  } else if (landmarks.some((m) => m.status === 'optimal' || m.status === 'high')) {
    items.push({
      id: 'volume-good',
      category: 'volume',
      tone: 'good',
      title: 'Weekly Set Volume In Growth Zone',
      action: 'Keep your current split volume steady.',
      rationale: 'Your trained muscle groups sit cleanly inside MEV to MAV without exceeding recoverable limits.',
    });
  }

  /* 5. Consistency Check */
  if (activeDaysLast7 >= 5) {
    items.push({
      id: 'consistency-good',
      category: 'consistency',
      tone: 'good',
      title: 'High Weekly Consistency',
      action: `${activeDaysLast7}/7 active days this week (${workoutsLast7} lifting sessions). Keep the routine locked in.`,
      rationale: 'Consistent execution week to week is the biggest driver of long-term muscle and physique progress.',
    });
  } else if (activeDays28 > 0 && activeDaysLast7 <= 2) {
    items.push({
      id: 'consistency-dip',
      category: 'consistency',
      tone: 'tweak',
      title: 'Lighter Week Logged',
      action: 'Use Short workout mode on busy days so you keep lifting momentum without burning out.',
      rationale: `${activeDaysLast7}/7 active days logged over the last 7 days. Even 2 to 3 focused sessions maintain strength and mass.`,
    });
  }

  /* Overall Verdict */
  const hasFocus = items.some((i) => i.tone === 'focus');
  const hasTweak = items.some((i) => i.tone === 'tweak');
  const hasAnyData =
    hasNutritionData ||
    hasWeightTrend ||
    overload.trackedLifts >= 2 ||
    activeDays28 >= 3;

  let verdict: WeeklyFeedbackVerdict = 'on_track';
  let verdictTitle = 'Everything Is Going Well';
  let verdictSummary =
    'Your training momentum, volume, and nutrition signals are aligned. Keep executing your current plan without making unnecessary changes.';

  if (!hasAnyData) {
    verdict = 'need_data';
    verdictTitle = 'Building Your Weekly Baseline';
    verdictSummary =
      'Log a few workouts, daily nutrition, and morning weigh-ins so your Sunday check-in can give tailored calorie and volume recommendations.';
  } else if (suggestDeload || hasFocus) {
    verdict = suggestDeload ? 'deload_watch' : 'adjust';
    verdictTitle = suggestDeload
      ? 'Recovery & Deload Watch'
      : 'Key Adjustment Suggested';
    verdictSummary = suggestDeload
      ? 'Multiple lifts are showing fatigue signs. Consider a 1-week Deload Week or tightening recovery before pushing load.'
      : 'One high-impact tweak below will bring your nutrition and recovery back into the optimal science-based range.';
  } else if (hasTweak) {
    verdict = 'adjust';
    verdictTitle = 'Mostly On Track, Small Tweaks Ready';
    verdictSummary =
      'Your foundation looks solid. Review the suggested adjustment below during your Sunday check-in.';
  }

  // Sort focus -> tweak -> good so highest priority shows first
  const priorityOrder: Record<FeedbackItemTone, number> = {
    focus: 0,
    tweak: 1,
    good: 2,
  };
  items.sort((a, b) => priorityOrder[a.tone] - priorityOrder[b.tone]);

  // Separate genuinely actionable items from "good" confirmations so the UI stays clean
  const actionableItems = items.filter((i) => i.tone !== 'good');
  const primaryItem = actionableItems[0] ?? null;
  const secondaryItems = actionableItems.slice(1, 3);

  const signals: WeeklyFeedbackSignals = {
    weightRateLabel:
      bwTrend.weeklyChangePct !== null
        ? `${bwTrend.weeklyChangePct > 0 ? '+' : ''}${bwTrend.weeklyChangePct.toFixed(1)}%/wk`
        : 'No trend',
    proteinLabel:
      macroAdherence.proteinPerKgBw !== null
        ? `${macroAdherence.proteinPerKgBw.toFixed(1)} g/kg`
        : macroAdherence.loggedDays > 0
        ? `${macroAdherence.proteinHitRatePct}% hit`
        : 'No logs',
    liftsLabel:
      overload.trackedLifts >= 2
        ? `${overload.progressingCount} up · ${overload.stallingCount} stalled`
        : 'Building',
  };

  // Build compact context snapshot for Gemini Q&A
  const phaseLine = activePhase
    ? `Active phase: ${activePhase.name} (${activePhase.phase_type}, week ${
        computePhaseProgress(activePhase, todayIso).currentWeek
      }/${activePhase.duration_weeks}, status ${activePhase.status}).`
    : 'Active phase: None.';
  const bwLine =
    bwTrend.latestAvg7Kg !== null
      ? `Bodyweight 7d avg: ${bwTrend.latestAvg7Kg} kg (weekly rate: ${
          bwTrend.weeklyChangeKg !== null ? `${bwTrend.weeklyChangeKg} kg/wk (${bwTrend.weeklyChangePct}%/wk)` : 'n/a'
        }).`
      : 'Bodyweight: No recent weigh-ins.';
  const tdeeLine =
    tdee.estimatedTdeeKcal !== null
      ? `Adaptive TDEE estimate: ${tdee.estimatedTdeeKcal} kcal (${tdee.confidence} confidence).`
      : 'Adaptive TDEE: Not enough paired weigh-in/nutrition days yet.';
  const nutLine = `Nutrition targets: ${Math.round(targetKcal)} kcal, ${Math.round(targetProteinG)}g protein. 4W avg logged (${macroAdherence.loggedDays}d): ${macroAdherence.avgKcal} kcal, ${macroAdherence.avgProteinG}g protein${
    macroAdherence.proteinPerKgBw ? ` (${macroAdherence.proteinPerKgBw} g/kg)` : ''
  }.`;
  const liftLine = `Overload velocity (4W): ${overload.readinessLabel} (${overload.progressingCount} progressing, ${overload.holdingCount} holding, ${overload.stallingCount} stalling out of ${overload.trackedLifts} tracked lifts).`;
  const volLine =
    landmarks.length > 0
      ? `Weekly muscle sets: ${landmarks
          .slice(0, 6)
          .map((m) => `${m.muscle} ${m.effectiveSets} (${m.status})`)
          .join(', ')}.`
      : 'Weekly muscle sets: None logged yet.';
  const consLine = `Consistency: ${activeDaysLast7}/7 active days this week (${workoutsLast7} workouts), ${activeDays28}/28 over 4 weeks.`;

  const contextSummaryForAi = [
    phaseLine,
    bwLine,
    tdeeLine,
    nutLine,
    liftLine,
    volLine,
    consLine,
  ].join('\n');

  return {
    schedule,
    verdict,
    verdictTitle,
    verdictSummary,
    signals,
    primaryItem,
    secondaryItems,
    items,
    recommendedCaloriesKcal,
    suggestDeload,
    contextSummaryForAi,
  };
}
