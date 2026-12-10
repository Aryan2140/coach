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

export function clearProgressAnalyticsCache(): void {
  strengthSeriesMemo.clear();
  nutritionStrengthMemo.clear();
  weeklyMuscleSetsMemo.clear();
  cardioTrendsMemo.clear();
  consistencyGridMemo.clear();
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
