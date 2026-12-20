import type { ProgressTimeframe } from '@/lib/progressAnalytics';
import type { BodyweightLog, NutritionLog } from '@/types/database';

const KCAL_PER_KG_BODYWEIGHT = 7700;
const MIN_FULL_NUTRITION_DAY_KCAL = 600;

export interface BodyweightPoint {
  date: string;
  rawKg: number;
  avg7Kg: number;
}

export interface BodyweightTrendSummary {
  points: BodyweightPoint[];
  latestRawKg: number | null;
  latestAvg7Kg: number | null;
  weeklyChangeKg: number | null;
  weeklyChangePct: number | null;
  totalEntries: number;
}

export type AdaptiveTdeeConfidence = 'insufficient' | 'low' | 'medium' | 'high';

export interface AdaptiveTdeeResult {
  estimatedTdeeKcal: number | null;
  avgDailyIntakeKcal: number | null;
  weightDeltaKg: number | null;
  dailyEnergyImbalanceKcal: number | null;
  windowDays: number;
  weighInDays: number;
  nutritionDays: number;
  confidence: AdaptiveTdeeConfidence;
  deltaVsTargetKcal: number | null;
  explanation: string;
}

function parseIsoDayMs(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map((n) => Number.parseInt(n, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return 0;
  return Date.UTC(y, m - 1, d);
}

function daysBetweenIso(startIso: string, endIso: string): number {
  const diff = parseIsoDayMs(endIso) - parseIsoDayMs(startIso);
  return Math.round(diff / 86_400_000);
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const ms = parseIsoDayMs(iso);
  if (!ms) return iso;
  const d = new Date(ms + deltaDays * 86_400_000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function timeframeCutoffIso(todayIso: string, timeframe: ProgressTimeframe): string | null {
  if (timeframe === 'All') return null;
  const days = timeframe === '4W' ? 28 : timeframe === '12W' ? 84 : 180;
  return shiftIsoDate(todayIso, -days);
}

function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/**
 * Normalizes bodyweight logs to one entry per date (sorted ascending) and
 * computes a true 7-calendar-day rolling average for each logged point.
 */
export function computeSmoothedBodyweightSeries(
  logs: Pick<BodyweightLog, 'logged_date' | 'weight_kg'>[]
): BodyweightPoint[] {
  const byDate = new Map<string, number>();
  for (const row of logs) {
    const date = row.logged_date?.slice(0, 10);
    const weight = Number(row.weight_kg);
    if (!date || !Number.isFinite(weight) || weight <= 0) continue;
    byDate.set(date, weight);
  }

  const sorted = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const points: BodyweightPoint[] = [];

  for (let i = 0; i < sorted.length; i += 1) {
    const [date, rawKg] = sorted[i];
    const cutoffMs = parseIsoDayMs(date) - 6 * 86_400_000;
    let sum = 0;
    let count = 0;
    for (let j = i; j >= 0; j -= 1) {
      const [prevDate, prevKg] = sorted[j];
      if (parseIsoDayMs(prevDate) < cutoffMs) break;
      sum += prevKg;
      count += 1;
    }
    const avg7Kg = count > 0 ? sum / count : rawKg;
    points.push({
      date,
      rawKg: roundTo(rawKg, 2),
      avg7Kg: roundTo(avg7Kg, 2),
    });
  }

  return points;
}

export function buildBodyweightTrend(
  logs: Pick<BodyweightLog, 'logged_date' | 'weight_kg'>[],
  timeframe: ProgressTimeframe,
  todayIso: string
): BodyweightTrendSummary {
  const allPoints = computeSmoothedBodyweightSeries(logs);
  const cutoff = timeframeCutoffIso(todayIso, timeframe);
  const points = cutoff
    ? allPoints.filter((pt) => pt.date >= cutoff)
    : allPoints;

  const latest = allPoints.length > 0 ? allPoints[allPoints.length - 1] : null;
  let weeklyChangeKg: number | null = null;
  let weeklyChangePct: number | null = null;

  if (latest && allPoints.length >= 2) {
    // Compare latest 7d average to a point 7-28 days earlier (preferring ~14d)
    const targetIso = shiftIsoDate(latest.date, -14);
    const windowStartIso = shiftIsoDate(latest.date, -28);
    const windowEndIso = shiftIsoDate(latest.date, -6);

    const candidates = allPoints.filter(
      (pt) => pt.date >= windowStartIso && pt.date <= windowEndIso
    );

    if (candidates.length > 0) {
      let best = candidates[0];
      let bestDist = Math.abs(daysBetweenIso(best.date, targetIso));
      for (const c of candidates) {
        const dist = Math.abs(daysBetweenIso(c.date, targetIso));
        if (dist < bestDist) {
          best = c;
          bestDist = dist;
        }
      }
      const span = daysBetweenIso(best.date, latest.date);
      if (span >= 6 && best.avg7Kg > 0) {
        const rate = ((latest.avg7Kg - best.avg7Kg) / span) * 7;
        weeklyChangeKg = roundTo(rate, 2);
        weeklyChangePct = roundTo((rate / best.avg7Kg) * 100, 2);
      }
    }
  }

  return {
    points,
    latestRawKg: latest?.rawKg ?? null,
    latestAvg7Kg: latest?.avg7Kg ?? null,
    weeklyChangeKg,
    weeklyChangePct,
    totalEntries: allPoints.length,
  };
}

/**
 * Estimates real-world maintenance energy expenditure (Adaptive TDEE) from
 * 14-28 days of paired logged calorie intake and 7-day smoothed bodyweight trend.
 *
 * Formula: TDEE = AvgDailyIntake - ((DeltaWeightKg * 7700) / SpanDays)
 */
export function computeAdaptiveTdee({
  bodyweightLogs,
  nutritionLogs,
  currentTargetKcal,
  todayIso,
  lookbackDays = 28,
}: {
  bodyweightLogs: Pick<BodyweightLog, 'logged_date' | 'weight_kg'>[];
  nutritionLogs: Pick<NutritionLog, 'logged_date' | 'energy_kcal'>[];
  currentTargetKcal: number | null;
  todayIso: string;
  lookbackDays?: number;
}): AdaptiveTdeeResult {
  const allSmoothed = computeSmoothedBodyweightSeries(bodyweightLogs);
  const windowCutoffIso = shiftIsoDate(todayIso, -lookbackDays);
  const windowWeights = allSmoothed.filter(
    (pt) => pt.date >= windowCutoffIso && pt.date <= todayIso
  );

  // Aggregate nutrition intake by day within the lookback window
  const dailyKcalMap = new Map<string, number>();
  for (const log of nutritionLogs) {
    const date = log.logged_date?.slice(0, 10);
    const kcal = Number(log.energy_kcal);
    if (!date || !Number.isFinite(kcal) || kcal <= 0) continue;
    if (date < windowCutoffIso || date > todayIso) continue;
    dailyKcalMap.set(date, (dailyKcalMap.get(date) ?? 0) + kcal);
  }

  if (windowWeights.length < 4) {
    return {
      estimatedTdeeKcal: null,
      avgDailyIntakeKcal: null,
      weightDeltaKg: null,
      dailyEnergyImbalanceKcal: null,
      windowDays: 0,
      weighInDays: windowWeights.length,
      nutritionDays: [...dailyKcalMap.values()].filter((v) => v >= MIN_FULL_NUTRITION_DAY_KCAL).length,
      confidence: 'insufficient',
      deltaVsTargetKcal: null,
      explanation: `Log at least 4 weigh-ins over 10+ days (${windowWeights.length}/4 logged in the last ${lookbackDays}d) to unlock Adaptive TDEE.`,
    };
  }

  const startPoint = windowWeights[0];
  const endPoint = windowWeights[windowWeights.length - 1];
  const spanDays = daysBetweenIso(startPoint.date, endPoint.date);

  const validNutritionDays: number[] = [];
  for (const [date, kcal] of dailyKcalMap.entries()) {
    if (
      date >= startPoint.date &&
      date <= endPoint.date &&
      kcal >= MIN_FULL_NUTRITION_DAY_KCAL
    ) {
      validNutritionDays.push(kcal);
    }
  }

  if (spanDays < 10 || validNutritionDays.length < 7) {
    return {
      estimatedTdeeKcal: null,
      avgDailyIntakeKcal:
        validNutritionDays.length > 0
          ? Math.round(
              validNutritionDays.reduce((s, v) => s + v, 0) / validNutritionDays.length
            )
          : null,
      weightDeltaKg: roundTo(endPoint.avg7Kg - startPoint.avg7Kg, 2),
      dailyEnergyImbalanceKcal: null,
      windowDays: spanDays,
      weighInDays: windowWeights.length,
      nutritionDays: validNutritionDays.length,
      confidence: 'insufficient',
      deltaVsTargetKcal: null,
      explanation:
        spanDays < 10
          ? `Need at least 10 days between weigh-ins (${spanDays}d so far) to smooth out water fluctuations.`
          : `Need at least 7 full nutrition days logged during your weigh-in window (${validNutritionDays.length}/7 logged).`,
    };
  }

  const avgDailyIntakeKcal = Math.round(
    validNutritionDays.reduce((sum, v) => sum + v, 0) / validNutritionDays.length
  );
  const weightDeltaKg = roundTo(endPoint.avg7Kg - startPoint.avg7Kg, 2);
  const dailyEnergyImbalanceKcal = Math.round(
    (weightDeltaKg * KCAL_PER_KG_BODYWEIGHT) / spanDays
  );

  const rawTdee = avgDailyIntakeKcal - dailyEnergyImbalanceKcal;
  const estimatedTdeeKcal = Math.max(1000, Math.min(7500, Math.round(rawTdee / 10) * 10));

  let confidence: AdaptiveTdeeConfidence = 'low';
  if (spanDays >= 21 && windowWeights.length >= 12 && validNutritionDays.length >= 18) {
    confidence = 'high';
  } else if (spanDays >= 14 && windowWeights.length >= 6 && validNutritionDays.length >= 10) {
    confidence = 'medium';
  }

  const deltaVsTargetKcal =
    currentTargetKcal != null && Number.isFinite(currentTargetKcal)
      ? Math.round(estimatedTdeeKcal - currentTargetKcal)
      : null;

  const weightDirection =
    Math.abs(weightDeltaKg) < 0.05
      ? 'held steady'
      : weightDeltaKg > 0
      ? `gained ${weightDeltaKg.toFixed(2)} kg`
      : `lost ${Math.abs(weightDeltaKg).toFixed(2)} kg`;

  const explanation = `Over ${spanDays} days (${windowWeights.length} weigh-ins, ${validNutritionDays.length} nutrition days), your 7-day trend ${weightDirection} on ~${avgDailyIntakeKcal} kcal/day.`;

  return {
    estimatedTdeeKcal,
    avgDailyIntakeKcal,
    weightDeltaKg,
    dailyEnergyImbalanceKcal,
    windowDays: spanDays,
    weighInDays: windowWeights.length,
    nutritionDays: validNutritionDays.length,
    confidence,
    deltaVsTargetKcal,
    explanation,
  };
}
