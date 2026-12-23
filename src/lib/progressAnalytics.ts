import { addDaysIso } from './nutritionCoach';
import type { ExerciseSessionHistory } from './progressionEngine';
import type { CardioLog, Exercise, NutritionLog } from '../types/database';

export type ProgressTimeframe = '4W' | '12W' | '6M' | 'All';

/* ------------------------------------------------------------------ */
/* Bounded LRU memoization by date range + log revision fingerprint    */
/* ------------------------------------------------------------------ */

const ANALYTICS_MEMO_LIMIT = 40;

function memoGet<T>(cache: Map<string, T>, key: string): T | undefined {
  const hit = cache.get(key);
  if (hit === undefined) return undefined;
  cache.delete(key);
  cache.set(key, hit);
  return hit;
}

function memoSet<T>(cache: Map<string, T>, key: string, value: T): T {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  while (cache.size > ANALYTICS_MEMO_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  return value;
}

function fingerprintSessions(sessions: ExerciseSessionHistory[]): string {
  const len = sessions.length;
  if (len === 0) return '0';
  let totalSets = 0;
  for (let i = 0; i < len; i++) totalSets += sessions[i].sets.length;
  const first = sessions[0];
  const last = sessions[len - 1];
  return `${len}:${totalSets}:${first.workoutLogId}:${first.startedAt}:${last.workoutLogId}:${last.startedAt}`;
}

function fingerprintHistoryMap(
  historyByExercise: Record<string, ExerciseSessionHistory[]>
): string {
  const keys = Object.keys(historyByExercise);
  if (keys.length === 0) return '0';
  let sessionCount = 0;
  let setCount = 0;
  let latest = '';
  for (let i = 0; i < keys.length; i++) {
    const list = historyByExercise[keys[i]];
    sessionCount += list.length;
    for (let j = 0; j < list.length; j++) {
      setCount += list[j].sets.length;
      if (list[j].startedAt > latest) latest = list[j].startedAt;
    }
  }
  return `${keys.length}:${sessionCount}:${setCount}:${latest}`;
}

function fingerprintNutritionLogs(
  logs: Pick<NutritionLog, 'logged_date' | 'energy_kcal' | 'protein_g'>[]
): string {
  const len = logs.length;
  if (len === 0) return '0';
  let kcalSum = 0;
  let proteinSum = 0;
  for (let i = 0; i < len; i++) {
    kcalSum += Number(logs[i].energy_kcal) || 0;
    proteinSum += Number(logs[i].protein_g) || 0;
  }
  return `${len}:${logs[0].logged_date}:${logs[len - 1].logged_date}:${Math.round(kcalSum)}:${Math.round(proteinSum)}`;
}

function fingerprintCardioLogs(logs: Pick<CardioLog, 'logged_at'>[]): string {
  const len = logs.length;
  if (len === 0) return '0';
  return `${len}:${logs[0].logged_at}:${logs[len - 1].logged_at}`;
}

const strengthSeriesMemo = new Map<string, StrengthDataPoint[]>();
const nutritionStrengthMemo = new Map<string, WeeklyCorrelationPoint[]>();
const weeklyMuscleSetsMemo = new Map<string, MuscleSetCount[]>();
const cardioTrendsMemo = new Map<
  string,
  {
    weekly: CardioWeeklyTrend[];
    treadmillPoints: TreadmillPoint[];
    totalMinutes: number;
    totalKcal: number;
  }
>();
const consistencyGridMemo = new Map<string, ConsistencyDay[]>();
const prBoardMemo = new Map<string, ExercisePRRow[]>();
const volumeLandmarksMemo = new Map<string, MuscleVolumeLandmark[]>();
const muscleBalanceMemo = new Map<string, MuscleBalanceSummary>();
const repRangeMemo = new Map<string, RepRangeDistribution>();
const overloadVelocityMemo = new Map<string, OverloadVelocitySummary>();
const macroAdherenceMemo = new Map<string, MacroAdherenceSummary>();

export function clearProgressAnalyticsCache(): void {
  strengthSeriesMemo.clear();
  nutritionStrengthMemo.clear();
  weeklyMuscleSetsMemo.clear();
  cardioTrendsMemo.clear();
  consistencyGridMemo.clear();
  prBoardMemo.clear();
  volumeLandmarksMemo.clear();
  muscleBalanceMemo.clear();
  repRangeMemo.clear();
  overloadVelocityMemo.clear();
  macroAdherenceMemo.clear();
}

export function getTimeframeStartIso(
  timeframe: ProgressTimeframe,
  todayIso: string
): string | null {
  switch (timeframe) {
    case '4W':
      return addDaysIso(todayIso, -27);
    case '12W':
      return addDaysIso(todayIso, -83);
    case '6M':
      return addDaysIso(todayIso, -181);
    case 'All':
      return null;
  }
}

export function getWeekStartIso(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return dateIso;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return dt.toISOString().slice(0, 10);
}

export function computeEpleyE1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

/* ------------------------------------------------------------------ */
/* 1. Strength Progression Series                                      */
/* ------------------------------------------------------------------ */

export interface StrengthDataPoint {
  workoutLogId: string;
  dateIso: string;
  topWeightKg: number;
  e1rmKg: number;
  bestRepsAtTop: number;
  marker: 'load_up' | 'plateau' | null;
}

export function buildStrengthSeries(
  sessions: ExerciseSessionHistory[],
  timeframe: ProgressTimeframe,
  todayIso: string
): StrengthDataPoint[] {
  const cacheKey = `${timeframe}|${todayIso}|${fingerprintSessions(sessions)}`;
  const cached = memoGet(strengthSeriesMemo, cacheKey);
  if (cached) return cached;

  const cutoff = getTimeframeStartIso(timeframe, todayIso);
  const chronological = [...sessions].sort(
    (a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime()
  );

  const rawPoints: Omit<StrengthDataPoint, 'marker'>[] = [];
  for (const sess of chronological) {
    const dateIso = sess.startedAt.slice(0, 10);
    if (cutoff && dateIso < cutoff) continue;

    const clean = sess.sets.filter((s) => !s.isWarmup && !s.isEstimated && s.reps > 0);
    if (clean.length === 0) continue;

    let topWeightKg = 0;
    let bestRepsAtTop = 0;
    let e1rmKg = 0;

    for (const s of clean) {
      const w = Number(s.weightKg) || 0;
      const r = Math.round(Number(s.reps) || 0);
      if (w > topWeightKg + 0.0005) {
        topWeightKg = w;
        bestRepsAtTop = r;
      } else if (Math.abs(w - topWeightKg) <= 0.0005 && r > bestRepsAtTop) {
        bestRepsAtTop = r;
      }
      const est = computeEpleyE1RM(w, r);
      if (est > e1rmKg) e1rmKg = est;
    }

    rawPoints.push({
      workoutLogId: sess.workoutLogId,
      dateIso,
      topWeightKg: Math.round(topWeightKg * 100) / 100,
      e1rmKg,
      bestRepsAtTop,
    });
  }

  let flatStreak = 0;
  const result: StrengthDataPoint[] = rawPoints.map((pt, idx) => {
    if (idx === 0) {
      return { ...pt, marker: null };
    }
    const prev = rawPoints[idx - 1];
    if (pt.topWeightKg > prev.topWeightKg + 0.01) {
      flatStreak = 0;
      return { ...pt, marker: 'load_up' };
    }
    if (pt.e1rmKg <= prev.e1rmKg + 0.25) {
      flatStreak += 1;
      if (flatStreak >= 2) {
        return { ...pt, marker: 'plateau' };
      }
    } else {
      flatStreak = 0;
    }
    return { ...pt, marker: null };
  });
  return memoSet(strengthSeriesMemo, cacheKey, result);
}

/* ------------------------------------------------------------------ */
/* 2. Weekly Nutrition vs Strength Correlation                         */
/* ------------------------------------------------------------------ */

export interface WeeklyCorrelationPoint {
  weekStartIso: string;
  label: string;
  avgKcal: number;
  avgProteinG: number;
  loggedNutritionDays: number;
  strengthIndex: number | null; // 100 = baseline week
  workoutSessions: number;
}

function formatShortWeekLabel(iso: string): string {
  const [, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(m) || !Number.isFinite(d)) return iso;
  return `${m}/${d}`;
}

export function buildNutritionStrengthWeekly(input: {
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  nutritionLogs: Pick<NutritionLog, 'logged_date' | 'energy_kcal' | 'protein_g'>[];
  timeframe: ProgressTimeframe;
  todayIso: string;
}): WeeklyCorrelationPoint[] {
  const cacheKey = `${input.timeframe}|${input.todayIso}|${fingerprintHistoryMap(input.historyByExercise)}|${fingerprintNutritionLogs(input.nutritionLogs)}`;
  const cached = memoGet(nutritionStrengthMemo, cacheKey);
  if (cached) return cached;

  const cutoff = getTimeframeStartIso(input.timeframe, input.todayIso);

  // 1) Daily nutrition totals -> weekly averages
  const dailyNutrition = new Map<string, { kcal: number; protein: number }>();
  for (const log of input.nutritionLogs) {
    if (cutoff && log.logged_date < cutoff) continue;
    if (log.logged_date > input.todayIso) continue;
    const prev = dailyNutrition.get(log.logged_date) ?? { kcal: 0, protein: 0 };
    prev.kcal += Number(log.energy_kcal) || 0;
    prev.protein += Number(log.protein_g) || 0;
    dailyNutrition.set(log.logged_date, prev);
  }

  const nutritionByWeek = new Map<
    string,
    { kcalSum: number; proteinSum: number; days: number }
  >();
  for (const [dateIso, totals] of dailyNutrition.entries()) {
    if (totals.kcal <= 0 && totals.protein <= 0) continue;
    const wk = getWeekStartIso(dateIso);
    const prev = nutritionByWeek.get(wk) ?? { kcalSum: 0, proteinSum: 0, days: 0 };
    prev.kcalSum += totals.kcal;
    prev.proteinSum += totals.protein;
    prev.days += 1;
    nutritionByWeek.set(wk, prev);
  }

  // 2) Weekly best e1RM per exercise -> normalized strength index (100 = first observed week per exercise)
  const exerciseWeeklyBest = new Map<string, Map<string, number>>();
  const sessionsByWeek = new Map<string, Set<string>>();

  for (const [exId, sessions] of Object.entries(input.historyByExercise)) {
    for (const sess of sessions) {
      const dateIso = sess.startedAt.slice(0, 10);
      if (cutoff && dateIso < cutoff) continue;
      if (dateIso > input.todayIso) continue;
      const clean = sess.sets.filter((s) => !s.isWarmup && !s.isEstimated && s.reps > 0);
      if (clean.length === 0) continue;

      const wk = getWeekStartIso(dateIso);
      const sessSet = sessionsByWeek.get(wk) ?? new Set<string>();
      sessSet.add(sess.workoutLogId);
      sessionsByWeek.set(wk, sessSet);

      let best = 0;
      for (const s of clean) {
        const est = computeEpleyE1RM(Number(s.weightKg) || 0, Math.round(Number(s.reps) || 0));
        if (est > best) best = est;
      }
      if (best > 0) {
        const byWk = exerciseWeeklyBest.get(exId) ?? new Map<string, number>();
        const prev = byWk.get(wk) ?? 0;
        if (best > prev) byWk.set(wk, best);
        exerciseWeeklyBest.set(exId, byWk);
      }
    }
  }

  // Compute baseline e1RM per exercise (earliest week in window)
  const baselineByEx = new Map<string, number>();
  for (const [exId, byWk] of exerciseWeeklyBest.entries()) {
    const earliestWk = [...byWk.keys()].sort()[0];
    if (earliestWk) {
      const val = byWk.get(earliestWk) ?? 0;
      if (val > 0) baselineByEx.set(exId, val);
    }
  }

  const allWeeks = new Set<string>([
    ...nutritionByWeek.keys(),
    ...sessionsByWeek.keys(),
  ]);

  const sortedWeeks = [...allWeeks].sort();
  const result = sortedWeeks.map((wk) => {
    const nut = nutritionByWeek.get(wk);
    const ratios: number[] = [];
    for (const [exId, byWk] of exerciseWeeklyBest.entries()) {
      const best = byWk.get(wk);
      const base = baselineByEx.get(exId);
      if (best && base && base > 0) {
        ratios.push((best / base) * 100);
      }
    }
    const strengthIndex =
      ratios.length > 0
        ? Math.round((ratios.reduce((a, b) => a + b, 0) / ratios.length) * 10) / 10
        : null;

    return {
      weekStartIso: wk,
      label: formatShortWeekLabel(wk),
      avgKcal: nut && nut.days > 0 ? Math.round(nut.kcalSum / nut.days) : 0,
      avgProteinG: nut && nut.days > 0 ? Math.round(nut.proteinSum / nut.days) : 0,
      loggedNutritionDays: nut?.days ?? 0,
      strengthIndex,
      workoutSessions: sessionsByWeek.get(wk)?.size ?? 0,
    };
  });
  return memoSet(nutritionStrengthMemo, cacheKey, result);
}

/* ------------------------------------------------------------------ */
/* 3. Weekly Hard Sets by Muscle Group                                 */
/* ------------------------------------------------------------------ */

export interface MuscleSetCount {
  muscle: string;
  sets: number;
}

export function buildWeeklyMuscleSets(input: {
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  exercises: Pick<Exercise, 'id' | 'primary_muscle'>[];
  todayIso: string;
}): MuscleSetCount[] {
  const cacheKey = `${input.todayIso}|${input.exercises.length}|${fingerprintHistoryMap(input.historyByExercise)}`;
  const cached = memoGet(weeklyMuscleSetsMemo, cacheKey);
  if (cached) return cached;

  const weekStart = getWeekStartIso(input.todayIso);
  const muscleByEx = new Map(input.exercises.map((e) => [e.id, e.primary_muscle || 'Other']));
  const counts = new Map<string, number>();

  for (const [exId, sessions] of Object.entries(input.historyByExercise)) {
    const muscle = muscleByEx.get(exId) ?? 'Other';
    for (const sess of sessions) {
      const dateIso = sess.startedAt.slice(0, 10);
      if (dateIso < weekStart || dateIso > input.todayIso) continue;
      const workingCount = sess.sets.filter((s) => !s.isWarmup && s.reps > 0).length;
      if (workingCount > 0) {
        counts.set(muscle, (counts.get(muscle) ?? 0) + workingCount);
      }
    }
  }

  const result = [...counts.entries()]
    .map(([muscle, sets]) => ({ muscle, sets }))
    .sort((a, b) => b.sets - a.sets || a.muscle.localeCompare(b.muscle));
  return memoSet(weeklyMuscleSetsMemo, cacheKey, result);
}

/* ------------------------------------------------------------------ */
/* 4. Optional: Cardio Trends                                          */
/* ------------------------------------------------------------------ */

export interface CardioWeeklyTrend {
  weekStartIso: string;
  label: string;
  minutes: number;
  energyKcal: number;
  sessions: number;
}

export interface TreadmillPoint {
  dateIso: string;
  inclinePercent: number;
  speedKmh: number;
}

export function buildCardioTrends(input: {
  cardioLogs: CardioLog[];
  timeframe: ProgressTimeframe;
  todayIso: string;
}): {
  weekly: CardioWeeklyTrend[];
  treadmillPoints: TreadmillPoint[];
  totalMinutes: number;
  totalKcal: number;
} {
  const cacheKey = `${input.timeframe}|${input.todayIso}|${fingerprintCardioLogs(input.cardioLogs)}`;
  const cached = memoGet(cardioTrendsMemo, cacheKey);
  if (cached) return cached;

  const cutoff = getTimeframeStartIso(input.timeframe, input.todayIso);
  const byWeek = new Map<string, { seconds: number; kcal: number; sessions: number }>();
  const treadmillPoints: TreadmillPoint[] = [];

  const filtered = [...input.cardioLogs]
    .filter((l) => {
      const d = l.logged_at.slice(0, 10);
      if (cutoff && d < cutoff) return false;
      return d <= input.todayIso;
    })
    .sort((a, b) => a.logged_at.localeCompare(b.logged_at));

  let totalSeconds = 0;
  let totalKcal = 0;

  for (const log of filtered) {
    const dateIso = log.logged_at.slice(0, 10);
    const wk = getWeekStartIso(dateIso);
    const prev = byWeek.get(wk) ?? { seconds: 0, kcal: 0, sessions: 0 };
    const sec = Number(log.duration_seconds) || 0;
    const kcal = Number(log.estimated_kcal) || 0;
    prev.seconds += sec;
    prev.kcal += kcal;
    prev.sessions += 1;
    byWeek.set(wk, prev);
    totalSeconds += sec;
    totalKcal += kcal;

    if (
      log.modality === 'treadmill' &&
      (log.incline_percent != null || log.speed_kmh != null)
    ) {
      treadmillPoints.push({
        dateIso,
        inclinePercent: Number(log.incline_percent ?? 0),
        speedKmh: Number(log.speed_kmh ?? 0),
      });
    }
  }

  const weekly = [...byWeek.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([wk, v]) => ({
      weekStartIso: wk,
      label: formatShortWeekLabel(wk),
      minutes: Math.round(v.seconds / 60),
      energyKcal: Math.round(v.kcal),
      sessions: v.sessions,
    }));

  const result = {
    weekly,
    treadmillPoints: treadmillPoints.slice(-12),
    totalMinutes: Math.round(totalSeconds / 60),
    totalKcal: Math.round(totalKcal),
  };
  return memoSet(cardioTrendsMemo, cacheKey, result);
}

/* ------------------------------------------------------------------ */
/* 5. Optional: 4-Week Consistency Grid (28 Days)                      */
/* ------------------------------------------------------------------ */

export interface ConsistencyDay {
  dateIso: string;
  hasWorkout: boolean;
  hasCardio: boolean;
  hitMacros: boolean;
}

export function buildConsistencyGrid(input: {
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  cardioLogs: Pick<CardioLog, 'logged_at'>[];
  nutritionLogs: Pick<NutritionLog, 'logged_date' | 'energy_kcal' | 'protein_g'>[];
  targetKcal: number;
  targetProteinG: number;
  todayIso: string;
}): ConsistencyDay[] {
  const cacheKey = `${input.todayIso}|${input.targetKcal}|${input.targetProteinG}|${fingerprintHistoryMap(input.historyByExercise)}|${fingerprintCardioLogs(input.cardioLogs)}|${fingerprintNutritionLogs(input.nutritionLogs)}`;
  const cached = memoGet(consistencyGridMemo, cacheKey);
  if (cached) return cached;

  const startIso = addDaysIso(input.todayIso, -27);

  const workoutDays = new Set<string>();
  for (const sessions of Object.values(input.historyByExercise)) {
    for (const sess of sessions) {
      const d = sess.startedAt.slice(0, 10);
      if (d >= startIso && d <= input.todayIso) {
        if (sess.sets.some((s) => !s.isWarmup && s.reps > 0)) {
          workoutDays.add(d);
        }
      }
    }
  }

  const cardioDays = new Set<string>();
  for (const log of input.cardioLogs) {
    const d = log.logged_at.slice(0, 10);
    if (d >= startIso && d <= input.todayIso) {
      cardioDays.add(d);
    }
  }

  const nutByDay = new Map<string, { kcal: number; protein: number }>();
  for (const log of input.nutritionLogs) {
    if (log.logged_date < startIso || log.logged_date > input.todayIso) continue;
    const prev = nutByDay.get(log.logged_date) ?? { kcal: 0, protein: 0 };
    prev.kcal += Number(log.energy_kcal) || 0;
    prev.protein += Number(log.protein_g) || 0;
    nutByDay.set(log.logged_date, prev);
  }

  const days: ConsistencyDay[] = [];
  for (let i = 0; i < 28; i++) {
    const dateIso = addDaysIso(startIso, i);
    const nut = nutByDay.get(dateIso);
    const hitProtein =
      nut != null && input.targetProteinG > 0 && nut.protein >= input.targetProteinG * 0.85;
    const hitEnergy =
      nut != null &&
      input.targetKcal > 0 &&
      nut.kcal >= input.targetKcal * 0.85 &&
      nut.kcal <= input.targetKcal * 1.15;

    days.push({
      dateIso,
      hasWorkout: workoutDays.has(dateIso),
      hasCardio: cardioDays.has(dateIso),
      hitMacros: Boolean(hitProtein || hitEnergy),
    });
  }

  return memoSet(consistencyGridMemo, cacheKey, days);
}

/* ------------------------------------------------------------------ */
/* 6. Personal Records Board (e1RM + heaviest working set)             */
/* ------------------------------------------------------------------ */

export interface ExercisePRRow {
  exerciseId: string;
  exerciseName: string;
  primaryMuscle: string;
  bestE1rmKg: number;
  heaviestWeightKg: number;
  heaviestReps: number;
  bestDateIso: string;
  isRecentPr: boolean;
}

function estimateE1rmKg(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + Math.min(reps, 30) / 30);
}

export function buildExercisePRBoard(input: {
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  exercises: Pick<Exercise, 'id' | 'name' | 'primary_muscle'>[];
  timeframe: ProgressTimeframe;
  todayIso: string;
}): ExercisePRRow[] {
  const cacheKey = `${input.timeframe}|${input.todayIso}|${input.exercises.length}|${fingerprintHistoryMap(input.historyByExercise)}`;
  const cached = memoGet(prBoardMemo, cacheKey);
  if (cached) return cached;

  const startIso = getTimeframeStartIso(input.timeframe, input.todayIso);
  const recentCutoffIso = addDaysIso(input.todayIso, -13);
  const exById = new Map(input.exercises.map((e) => [e.id, e]));
  const rows: ExercisePRRow[] = [];

  for (const [exerciseId, sessions] of Object.entries(input.historyByExercise)) {
    const meta = exById.get(exerciseId);
    if (!meta || sessions.length === 0) continue;

    let bestE1rmKg = 0;
    let bestDateIso = '';
    let heaviestWeightKg = 0;
    let heaviestReps = 0;

    for (const sess of sessions) {
      const dateIso = sess.startedAt.slice(0, 10);
      if (startIso && dateIso < startIso) continue;
      for (const s of sess.sets) {
        if (s.isWarmup || s.isEstimated) continue;
        const w = Number(s.weightKg) || 0;
        const r = Math.round(Number(s.reps) || 0);
        if (w <= 0 || r <= 0) continue;

        const e1rm = estimateE1rmKg(w, r);
        if (e1rm > bestE1rmKg + 0.0005 || (Math.abs(e1rm - bestE1rmKg) <= 0.0005 && dateIso > bestDateIso)) {
          bestE1rmKg = e1rm;
          bestDateIso = dateIso;
        }
        if (w > heaviestWeightKg + 0.0005 || (Math.abs(w - heaviestWeightKg) <= 0.0005 && r > heaviestReps)) {
          heaviestWeightKg = w;
          heaviestReps = r;
        }
      }
    }

    if (bestE1rmKg > 0 && bestDateIso) {
      rows.push({
        exerciseId,
        exerciseName: meta.name,
        primaryMuscle: meta.primary_muscle || 'Other',
        bestE1rmKg: Math.round(bestE1rmKg * 10) / 10,
        heaviestWeightKg: Math.round(heaviestWeightKg * 10) / 10,
        heaviestReps,
        bestDateIso,
        isRecentPr: bestDateIso >= recentCutoffIso && bestDateIso <= input.todayIso,
      });
    }
  }

  rows.sort((a, b) => {
    if (a.isRecentPr !== b.isRecentPr) return a.isRecentPr ? -1 : 1;
    if (b.bestDateIso !== a.bestDateIso) return b.bestDateIso.localeCompare(a.bestDateIso);
    return b.bestE1rmKg - a.bestE1rmKg;
  });

  return memoSet(prBoardMemo, cacheKey, rows);
}

/* ------------------------------------------------------------------ */
/* 7. Volume Landmarks (MEV / MAV / MRV) per Muscle Group             */
/* ------------------------------------------------------------------ */

export type VolumeLandmarkStatus = 'below_mev' | 'optimal' | 'high' | 'over_mrv';

export interface MuscleVolumeLandmark {
  muscle: string;
  effectiveSets: number;
  directSets: number;
  fractionalSets: number;
  mev: number;
  mavLow: number;
  mavHigh: number;
  mrv: number;
  status: VolumeLandmarkStatus;
}

const DEFAULT_MEV = 6;
const DEFAULT_MAV_LOW = 10;
const DEFAULT_MAV_HIGH = 18;
const DEFAULT_MRV = 20;

export function buildMuscleVolumeLandmarks(input: {
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  exercises: Pick<Exercise, 'id' | 'primary_muscle' | 'secondary_muscles'>[];
  todayIso: string;
}): MuscleVolumeLandmark[] {
  const weekStartIso = getWeekStartIso(input.todayIso);
  const cacheKey = `${weekStartIso}|${input.exercises.length}|${fingerprintHistoryMap(input.historyByExercise)}`;
  const cached = memoGet(volumeLandmarksMemo, cacheKey);
  if (cached) return cached;

  const exById = new Map(input.exercises.map((e) => [e.id, e]));
  const tally = new Map<string, { direct: number; fractional: number }>();

  const ensure = (muscle: string) => {
    const key = muscle.trim();
    if (!key) return null;
    let entry = tally.get(key);
    if (!entry) {
      entry = { direct: 0, fractional: 0 };
      tally.set(key, entry);
    }
    return entry;
  };

  for (const [exerciseId, sessions] of Object.entries(input.historyByExercise)) {
    const meta = exById.get(exerciseId);
    if (!meta) continue;
    for (const sess of sessions) {
      const dateIso = sess.startedAt.slice(0, 10);
      if (dateIso < weekStartIso || dateIso > input.todayIso) continue;
      const workingSetCount = sess.sets.filter((s) => !s.isWarmup && s.reps > 0).length;
      if (workingSetCount <= 0) continue;

      const primary = ensure(meta.primary_muscle || 'Other');
      if (primary) primary.direct += workingSetCount;

      if (Array.isArray(meta.secondary_muscles)) {
        for (const sec of meta.secondary_muscles) {
          if (!sec || sec.toLowerCase() === (meta.primary_muscle || '').toLowerCase()) continue;
          const secEntry = ensure(sec);
          if (secEntry) secEntry.fractional += workingSetCount * 0.5;
        }
      }
    }
  }

  const out: MuscleVolumeLandmark[] = [...tally.entries()]
    .map(([muscle, counts]) => {
      const effectiveSets = Math.round((counts.direct + counts.fractional) * 10) / 10;
      const status: VolumeLandmarkStatus =
        effectiveSets > DEFAULT_MRV
          ? 'over_mrv'
          : effectiveSets > DEFAULT_MAV_HIGH
          ? 'high'
          : effectiveSets >= DEFAULT_MEV
          ? 'optimal'
          : 'below_mev';
      return {
        muscle,
        effectiveSets,
        directSets: counts.direct,
        fractionalSets: Math.round(counts.fractional * 10) / 10,
        mev: DEFAULT_MEV,
        mavLow: DEFAULT_MAV_LOW,
        mavHigh: DEFAULT_MAV_HIGH,
        mrv: DEFAULT_MRV,
        status,
      };
    })
    .sort((a, b) => b.effectiveSets - a.effectiveSets || a.muscle.localeCompare(b.muscle));

  return memoSet(volumeLandmarksMemo, cacheKey, out);
}

/* ------------------------------------------------------------------ */
/* 8. Push / Pull, Upper / Lower & Quads / Posterior Balance           */
/* ------------------------------------------------------------------ */

export interface BalancePair {
  id: 'push_pull' | 'upper_lower' | 'quad_posterior';
  label: string;
  leftLabel: string;
  rightLabel: string;
  leftSets: number;
  rightSets: number;
  ratioLabel: string;
  statusLabel: string;
  leftPercent: number;
}

export interface MuscleBalanceSummary {
  totalWorkingSets: number;
  pairs: BalancePair[];
}

function makeBalancePair(
  id: BalancePair['id'],
  label: string,
  leftLabel: string,
  rightLabel: string,
  leftSets: number,
  rightSets: number
): BalancePair {
  const total = leftSets + rightSets;
  const leftPercent = total > 0 ? Math.round((leftSets / total) * 100) : 50;
  let ratioLabel = '—';
  let statusLabel = 'No sets yet';

  if (total > 0) {
    if (rightSets === 0) {
      ratioLabel = `${leftSets}:0`;
      statusLabel = `${leftLabel}-heavy`;
    } else if (leftSets === 0) {
      ratioLabel = `0:${rightSets}`;
      statusLabel = `${rightLabel}-heavy`;
    } else {
      const ratio = leftSets / rightSets;
      ratioLabel = `${ratio.toFixed(2)}:1`;
      if (ratio >= 0.75 && ratio <= 1.35) {
        statusLabel = 'Balanced';
      } else if (ratio > 1.35) {
        statusLabel = `${leftLabel}-biased`;
      } else {
        statusLabel = `${rightLabel}-biased`;
      }
    }
  }

  return { id, label, leftLabel, rightLabel, leftSets, rightSets, ratioLabel, statusLabel, leftPercent };
}

export function buildMuscleBalanceSummary(input: {
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  exercises: Pick<Exercise, 'id' | 'primary_muscle' | 'movement_pattern'>[];
  timeframe: ProgressTimeframe;
  todayIso: string;
}): MuscleBalanceSummary {
  const cacheKey = `${input.timeframe}|${input.todayIso}|${input.exercises.length}|${fingerprintHistoryMap(input.historyByExercise)}`;
  const cached = memoGet(muscleBalanceMemo, cacheKey);
  if (cached) return cached;

  const startIso = getTimeframeStartIso(input.timeframe, input.todayIso);
  const exById = new Map(input.exercises.map((e) => [e.id, e]));

  let push = 0;
  let pull = 0;
  let upper = 0;
  let lower = 0;
  let quads = 0;
  let posterior = 0;
  let totalWorkingSets = 0;

  for (const [exerciseId, sessions] of Object.entries(input.historyByExercise)) {
    const meta = exById.get(exerciseId);
    if (!meta) continue;

    let setCount = 0;
    for (const sess of sessions) {
      const dateIso = sess.startedAt.slice(0, 10);
      if (startIso && dateIso < startIso) continue;
      setCount += sess.sets.filter((s) => !s.isWarmup && s.reps > 0).length;
    }
    if (setCount <= 0) continue;
    totalWorkingSets += setCount;

    const muscle = (meta.primary_muscle || '').toLowerCase();
    const pattern = (meta.movement_pattern || '').toLowerCase();

    if (
      muscle.includes('chest') ||
      muscle.includes('shoulder') ||
      muscle.includes('delt') ||
      muscle.includes('tricep') ||
      pattern.includes('push') ||
      pattern.includes('press')
    ) {
      push += setCount;
    } else if (
      muscle.includes('back') ||
      muscle.includes('lat') ||
      muscle.includes('bicep') ||
      muscle.includes('trap') ||
      muscle.includes('rear') ||
      pattern.includes('pull') ||
      pattern.includes('row')
    ) {
      pull += setCount;
    }

    if (
      muscle.includes('quad') ||
      muscle.includes('hamstring') ||
      muscle.includes('glute') ||
      muscle.includes('calf') ||
      muscle.includes('calves') ||
      muscle.includes('leg') ||
      muscle.includes('adductor') ||
      muscle.includes('abductor')
    ) {
      lower += setCount;
    } else if (
      muscle.includes('chest') ||
      muscle.includes('back') ||
      muscle.includes('lat') ||
      muscle.includes('shoulder') ||
      muscle.includes('delt') ||
      muscle.includes('bicep') ||
      muscle.includes('tricep') ||
      muscle.includes('forearm') ||
      muscle.includes('trap')
    ) {
      upper += setCount;
    }

    if (muscle.includes('quad')) {
      quads += setCount;
    } else if (
      muscle.includes('hamstring') ||
      muscle.includes('glute') ||
      muscle.includes('calf') ||
      muscle.includes('calves')
    ) {
      posterior += setCount;
    }
  }

  const summary: MuscleBalanceSummary = {
    totalWorkingSets,
    pairs: [
      makeBalancePair('push_pull', 'Push vs Pull', 'Push', 'Pull', push, pull),
      makeBalancePair('upper_lower', 'Upper vs Lower', 'Upper', 'Lower', upper, lower),
      makeBalancePair('quad_posterior', 'Quads vs Posterior', 'Quads', 'Posterior', quads, posterior),
    ],
  };

  return memoSet(muscleBalanceMemo, cacheKey, summary);
}

/* ------------------------------------------------------------------ */
/* 9. Rep-Range Distribution & Tonnage                                 */
/* ------------------------------------------------------------------ */

export interface RepRangeBucket {
  id: 'strength' | 'hypertrophy' | 'endurance';
  label: string;
  rangeLabel: string;
  sets: number;
  percent: number;
  tonnageKg: number;
}

export interface RepRangeDistribution {
  totalSets: number;
  totalTonnageKg: number;
  avgWeeklyTonnageKg: number;
  buckets: RepRangeBucket[];
}

export function buildRepRangeDistribution(input: {
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  timeframe: ProgressTimeframe;
  todayIso: string;
}): RepRangeDistribution {
  const cacheKey = `${input.timeframe}|${input.todayIso}|${fingerprintHistoryMap(input.historyByExercise)}`;
  const cached = memoGet(repRangeMemo, cacheKey);
  if (cached) return cached;

  const startIso = getTimeframeStartIso(input.timeframe, input.todayIso);
  let strengthSets = 0;
  let strengthTonnage = 0;
  let hypSets = 0;
  let hypTonnage = 0;
  let endSets = 0;
  let endTonnage = 0;
  const activeWeeks = new Set<string>();

  for (const sessions of Object.values(input.historyByExercise)) {
    for (const sess of sessions) {
      const dateIso = sess.startedAt.slice(0, 10);
      if (startIso && dateIso < startIso) continue;
      const weekKey = getWeekStartIso(dateIso);
      let hadWorkingSet = false;
      for (const s of sess.sets) {
        if (s.isWarmup) continue;
        const r = Math.round(Number(s.reps) || 0);
        const w = Math.max(0, Number(s.weightKg) || 0);
        if (r <= 0) continue;
        hadWorkingSet = true;
        const tonnage = w * r;
        if (r <= 5) {
          strengthSets += 1;
          strengthTonnage += tonnage;
        } else if (r <= 12) {
          hypSets += 1;
          hypTonnage += tonnage;
        } else {
          endSets += 1;
          endTonnage += tonnage;
        }
      }
      if (hadWorkingSet) activeWeeks.add(weekKey);
    }
  }

  const totalSets = strengthSets + hypSets + endSets;
  const totalTonnageKg = Math.round(strengthTonnage + hypTonnage + endTonnage);
  const weekCount = Math.max(1, activeWeeks.size);
  const pct = (count: number) => (totalSets > 0 ? Math.round((count / totalSets) * 100) : 0);

  const dist: RepRangeDistribution = {
    totalSets,
    totalTonnageKg,
    avgWeeklyTonnageKg: totalSets > 0 ? Math.round(totalTonnageKg / weekCount) : 0,
    buckets: [
      {
        id: 'strength',
        label: 'Strength',
        rangeLabel: '1–5 reps',
        sets: strengthSets,
        percent: pct(strengthSets),
        tonnageKg: Math.round(strengthTonnage),
      },
      {
        id: 'hypertrophy',
        label: 'Hypertrophy',
        rangeLabel: '6–12 reps',
        sets: hypSets,
        percent: pct(hypSets),
        tonnageKg: Math.round(hypTonnage),
      },
      {
        id: 'endurance',
        label: 'Endurance',
        rangeLabel: '13+ reps',
        sets: endSets,
        percent: pct(endSets),
        tonnageKg: Math.round(endTonnage),
      },
    ],
  };

  return memoSet(repRangeMemo, cacheKey, dist);
}

/* ------------------------------------------------------------------ */
/* 10. Overload & Fatigue Index (Exercise Momentum Tracker)            */
/* ------------------------------------------------------------------ */

export type OverloadLiftStatus = 'progressing' | 'holding' | 'stalling';

export interface OverloadLiftEntry {
  exerciseId: string;
  exerciseName: string;
  status: OverloadLiftStatus;
  deltaPct: number;
  latestE1rmKg: number;
  sessionsCount: number;
}

export interface OverloadVelocitySummary {
  trackedLifts: number;
  progressingCount: number;
  holdingCount: number;
  stallingCount: number;
  momentumPct: number;
  readinessLabel: 'Strong Momentum' | 'Steady Progress' | 'Deload Watch' | 'Building Data';
  topGainers: OverloadLiftEntry[];
  stalledLifts: OverloadLiftEntry[];
}

export function buildOverloadVelocitySummary(params: {
  exercises: Pick<Exercise, 'id' | 'name'>[];
  historyByExercise: Record<string, ExerciseSessionHistory[]>;
  timeframe: ProgressTimeframe;
  todayIso: string;
}): OverloadVelocitySummary {
  const { exercises, historyByExercise, timeframe, todayIso } = params;
  const cacheKey = `${timeframe}|${todayIso}|${exercises.length}|${fingerprintHistoryMap(historyByExercise)}`;
  const cached = memoGet(overloadVelocityMemo, cacheKey);
  if (cached) return cached;

  const startIso = getTimeframeStartIso(timeframe, todayIso);
  const nameById = new Map(exercises.map((e) => [e.id, e.name]));

  const entries: OverloadLiftEntry[] = [];

  for (const [exerciseId, sessions] of Object.entries(historyByExercise)) {
    const validSessions: Array<{ dateIso: string; bestE1rmKg: number }> = [];
    for (const sess of sessions) {
      const dateIso = sess.startedAt.slice(0, 10);
      if (startIso && dateIso < startIso) continue;
      let best = 0;
      for (const s of sess.sets) {
        if (s.isWarmup || s.isEstimated) continue;
        const e1rm = estimateE1rmKg(Number(s.weightKg) || 0, Number(s.reps) || 0);
        if (e1rm > best) best = e1rm;
      }
      if (best > 0) {
        validSessions.push({ dateIso, bestE1rmKg: best });
      }
    }

    if (validSessions.length < 2) continue;
    validSessions.sort((a, b) => a.dateIso.localeCompare(b.dateIso));

    const latest = validSessions[validSessions.length - 1];
    // Compare latest session against baseline (mean of previous 1-2 sessions)
    const priorSlice = validSessions.slice(
      Math.max(0, validSessions.length - 3),
      validSessions.length - 1
    );
    const priorAvg =
      priorSlice.reduce((sum, s) => sum + s.bestE1rmKg, 0) / priorSlice.length;

    if (priorAvg <= 0) continue;
    const deltaPct = Math.round(((latest.bestE1rmKg - priorAvg) / priorAvg) * 1000) / 10;

    let status: OverloadLiftStatus = 'holding';
    if (deltaPct >= 1.2) {
      status = 'progressing';
    } else if (deltaPct <= -1.5 || (validSessions.length >= 3 && deltaPct <= 0.2)) {
      status = 'stalling';
    }

    entries.push({
      exerciseId,
      exerciseName: nameById.get(exerciseId) ?? 'Exercise',
      status,
      deltaPct,
      latestE1rmKg: Math.round(latest.bestE1rmKg * 10) / 10,
      sessionsCount: validSessions.length,
    });
  }

  const progressing = entries
    .filter((e) => e.status === 'progressing')
    .sort((a, b) => b.deltaPct - a.deltaPct);
  const holding = entries.filter((e) => e.status === 'holding');
  const stalling = entries
    .filter((e) => e.status === 'stalling')
    .sort((a, b) => a.deltaPct - b.deltaPct);

  const trackedLifts = entries.length;
  const momentumPct =
    trackedLifts > 0 ? Math.round(((progressing.length + holding.length * 0.5) / trackedLifts) * 100) : 0;

  let readinessLabel: OverloadVelocitySummary['readinessLabel'] = 'Building Data';
  if (trackedLifts >= 2) {
    const stallRatio = stalling.length / trackedLifts;
    if (stalling.length >= 2 && stallRatio >= 0.4) {
      readinessLabel = 'Deload Watch';
    } else if (progressing.length / trackedLifts >= 0.5) {
      readinessLabel = 'Strong Momentum';
    } else {
      readinessLabel = 'Steady Progress';
    }
  }

  const summary: OverloadVelocitySummary = {
    trackedLifts,
    progressingCount: progressing.length,
    holdingCount: holding.length,
    stallingCount: stalling.length,
    momentumPct,
    readinessLabel,
    topGainers: progressing.slice(0, 4),
    stalledLifts: stalling.slice(0, 4),
  };

  return memoSet(overloadVelocityMemo, cacheKey, summary);
}

/* ------------------------------------------------------------------ */
/* 11. Macro & Protein Adherence (Fuel Quality Tracker)                */
/* ------------------------------------------------------------------ */

export interface MacroAdherenceSummary {
  loggedDays: number;
  avgKcal: number;
  avgProteinG: number;
  avgCarbsG: number;
  avgFatG: number;
  proteinPerKgBw: number | null;
  proteinHitRatePct: number;
  calorieHitRatePct: number;
  kcalDeltaVsTarget: number;
}

export function buildMacroAdherenceSummary(params: {
  nutritionLogs: Pick<
    NutritionLog,
    'logged_date' | 'energy_kcal' | 'protein_g' | 'carbs_g' | 'fat_g'
  >[];
  targetKcal: number;
  targetProteinG: number;
  latestBodyweightKg: number | null;
  timeframe: ProgressTimeframe;
  todayIso: string;
}): MacroAdherenceSummary {
  const {
    nutritionLogs,
    targetKcal,
    targetProteinG,
    latestBodyweightKg,
    timeframe,
    todayIso,
  } = params;
  const cacheKey = `${timeframe}|${todayIso}|${Math.round(targetKcal)}|${Math.round(targetProteinG)}|${latestBodyweightKg ?? 'none'}|${fingerprintNutritionLogs(nutritionLogs)}`;
  const cached = memoGet(macroAdherenceMemo, cacheKey);
  if (cached) return cached;

  const startIso = getTimeframeStartIso(timeframe, todayIso);
  const byDay = new Map<
    string,
    { kcal: number; protein: number; carbs: number; fat: number }
  >();

  for (const log of nutritionLogs) {
    const dateIso = log.logged_date.slice(0, 10);
    if (startIso && dateIso < startIso) continue;
    if (dateIso > todayIso) continue;
    const prev = byDay.get(dateIso) ?? { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    prev.kcal += Number(log.energy_kcal) || 0;
    prev.protein += Number(log.protein_g) || 0;
    prev.carbs += Number(log.carbs_g) || 0;
    prev.fat += Number(log.fat_g) || 0;
    byDay.set(dateIso, prev);
  }

  // Exclude trivial partial days (< 400 kcal) so averages reflect actual logged days
  const fullDays = [...byDay.values()].filter((d) => d.kcal >= 400);
  const loggedDays = fullDays.length;

  if (loggedDays === 0) {
    const empty: MacroAdherenceSummary = {
      loggedDays: 0,
      avgKcal: 0,
      avgProteinG: 0,
      avgCarbsG: 0,
      avgFatG: 0,
      proteinPerKgBw: null,
      proteinHitRatePct: 0,
      calorieHitRatePct: 0,
      kcalDeltaVsTarget: 0,
    };
    return memoSet(macroAdherenceMemo, cacheKey, empty);
  }

  let sumKcal = 0;
  let sumPro = 0;
  let sumCarb = 0;
  let sumFat = 0;
  let proteinHitDays = 0;
  let calorieHitDays = 0;

  for (const d of fullDays) {
    sumKcal += d.kcal;
    sumPro += d.protein;
    sumCarb += d.carbs;
    sumFat += d.fat;
    if (targetProteinG > 0 && d.protein >= targetProteinG * 0.9) {
      proteinHitDays += 1;
    }
    if (
      targetKcal > 0 &&
      d.kcal >= targetKcal * 0.9 &&
      d.kcal <= targetKcal * 1.1
    ) {
      calorieHitDays += 1;
    }
  }

  const avgKcal = Math.round(sumKcal / loggedDays);
  const avgProteinG = Math.round(sumPro / loggedDays);
  const avgCarbsG = Math.round(sumCarb / loggedDays);
  const avgFatG = Math.round(sumFat / loggedDays);
  const proteinPerKgBw =
    latestBodyweightKg && latestBodyweightKg > 0
      ? Math.round((avgProteinG / latestBodyweightKg) * 100) / 100
      : null;

  const summary: MacroAdherenceSummary = {
    loggedDays,
    avgKcal,
    avgProteinG,
    avgCarbsG,
    avgFatG,
    proteinPerKgBw,
    proteinHitRatePct: Math.round((proteinHitDays / loggedDays) * 100),
    calorieHitRatePct: Math.round((calorieHitDays / loggedDays) * 100),
    kcalDeltaVsTarget: Math.round(avgKcal - targetKcal),
  };

  return memoSet(macroAdherenceMemo, cacheKey, summary);
}
