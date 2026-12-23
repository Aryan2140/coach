import assert from 'node:assert/strict';
import test from 'node:test';

import {
  GEMINI_DAILY_LIMIT,
  GEMINI_LOW_QUOTA_WARNING_THRESHOLD,
  getGeminiDailyQuotaStatus,
} from '../src/lib/geminiRateLimit.ts';
import {
  buildMacroAdherenceSummary,
  buildOverloadVelocitySummary,
  clearProgressAnalyticsCache,
} from '../src/lib/progressAnalytics.ts';
import {
  DEFAULT_PROGRESS_CHART_ORDER,
  PROGRESS_CHARTS_META,
} from '../src/lib/progressLayout.ts';
import {
  buildWeeklyFeedbackReport,
  getSundayCheckInSchedule,
} from '../src/lib/weeklyFeedbackEngine.ts';

test('PROGRESS_CHARTS_META partitions all charts cleanly into training and body tabs', () => {
  const trainingCharts = DEFAULT_PROGRESS_CHART_ORDER.filter(
    (id) => PROGRESS_CHARTS_META[id].tab === 'training'
  );
  const bodyCharts = DEFAULT_PROGRESS_CHART_ORDER.filter(
    (id) => PROGRESS_CHARTS_META[id].tab === 'body'
  );
  assert.equal(trainingCharts.length + bodyCharts.length, DEFAULT_PROGRESS_CHART_ORDER.length);
  assert.ok(trainingCharts.includes('consistency'));
  assert.ok(trainingCharts.includes('overload_velocity'));
  assert.ok(bodyCharts.includes('bodyweight_tdee'));
  assert.ok(bodyCharts.includes('macro_adherence'));
});

test('buildOverloadVelocitySummary detects strong momentum and deload watch signals', () => {
  clearProgressAnalyticsCache();
  const exercises = [
    { id: 'ex-bench', name: 'Bench Press' },
    { id: 'ex-squat', name: 'Back Squat' },
    { id: 'ex-row', name: 'Barbell Row' },
  ];

  // Progressing scenario
  const progressingHistory = {
    'ex-bench': [
      { workoutLogId: 'w1', startedAt: '2026-12-05T10:00:00Z', sets: [{ setNumber: 1, weightKg: 80, reps: 8, isEstimated: false }] },
      { workoutLogId: 'w2', startedAt: '2026-12-12T10:00:00Z', sets: [{ setNumber: 1, weightKg: 85, reps: 8, isEstimated: false }] },
    ],
    'ex-squat': [
      { workoutLogId: 'w1', startedAt: '2026-12-06T10:00:00Z', sets: [{ setNumber: 1, weightKg: 100, reps: 8, isEstimated: false }] },
      { workoutLogId: 'w2', startedAt: '2026-12-13T10:00:00Z', sets: [{ setNumber: 1, weightKg: 105, reps: 8, isEstimated: false }] },
    ],
  };

  const strong = buildOverloadVelocitySummary({
    exercises,
    historyByExercise: progressingHistory,
    timeframe: '4W',
    todayIso: '2026-12-20',
  });
  assert.equal(strong.readinessLabel, 'Strong Momentum');
  assert.equal(strong.progressingCount, 2);

  // Stalling / regressing scenario -> Deload Watch
  const stallingHistory = {
    'ex-bench': [
      { workoutLogId: 'w1', startedAt: '2026-12-01T10:00:00Z', sets: [{ setNumber: 1, weightKg: 90, reps: 8, isEstimated: false }] },
      { workoutLogId: 'w2', startedAt: '2026-12-08T10:00:00Z', sets: [{ setNumber: 1, weightKg: 90, reps: 8, isEstimated: false }] },
      { workoutLogId: 'w3', startedAt: '2026-12-15T10:00:00Z', sets: [{ setNumber: 1, weightKg: 85, reps: 7, isEstimated: false }] },
    ],
    'ex-squat': [
      { workoutLogId: 'w1', startedAt: '2026-12-02T10:00:00Z', sets: [{ setNumber: 1, weightKg: 120, reps: 8, isEstimated: false }] },
      { workoutLogId: 'w2', startedAt: '2026-12-09T10:00:00Z', sets: [{ setNumber: 1, weightKg: 120, reps: 8, isEstimated: false }] },
      { workoutLogId: 'w3', startedAt: '2026-12-16T10:00:00Z', sets: [{ setNumber: 1, weightKg: 112.5, reps: 7, isEstimated: false }] },
    ],
  };

  const watch = buildOverloadVelocitySummary({
    exercises,
    historyByExercise: stallingHistory,
    timeframe: '4W',
    todayIso: '2026-12-20',
  });
  assert.equal(watch.readinessLabel, 'Deload Watch');
  assert.equal(watch.stallingCount, 2);
});

test('buildMacroAdherenceSummary computes protein g/kg and daily target hit rates', () => {
  clearProgressAnalyticsCache();
  const logs = [
    { logged_date: '2026-12-15', energy_kcal: 2500, protein_g: 170, carbs_g: 280, fat_g: 70 },
    { logged_date: '2026-12-16', energy_kcal: 2450, protein_g: 165, carbs_g: 270, fat_g: 68 },
    { logged_date: '2026-12-17', energy_kcal: 2900, protein_g: 120, carbs_g: 360, fat_g: 85 },
    { logged_date: '2026-12-18', energy_kcal: 2550, protein_g: 175, carbs_g: 285, fat_g: 70 },
  ];

  const summary = buildMacroAdherenceSummary({
    nutritionLogs: logs,
    targetKcal: 2500,
    targetProteinG: 170,
    latestBodyweightKg: 80,
    timeframe: '4W',
    todayIso: '2026-12-20',
  });

  assert.equal(summary.loggedDays, 4);
  assert.equal(summary.avgKcal, 2600);
  assert.equal(summary.avgProteinG, 158);
  assert.equal(summary.proteinPerKgBw, 1.98);
  assert.equal(summary.proteinHitRatePct, 75);
  assert.equal(summary.calorieHitRatePct, 75);
});

test('getSundayCheckInSchedule identifies Sunday vs mid-week countdown', () => {
  const sunday = getSundayCheckInSchedule('2026-12-20'); // Sunday
  assert.equal(sunday.isSunday, true);
  assert.equal(sunday.daysUntilSunday, 0);

  const wed = getSundayCheckInSchedule('2026-12-23'); // Wednesday
  assert.equal(wed.isSunday, false);
  assert.equal(wed.daysUntilSunday, 4);
  assert.equal(wed.nextSundayIso, '2026-12-27');
});

test('buildWeeklyFeedbackReport suggests calorie tweak on stalled cut and contains no em dashes', () => {
  clearProgressAnalyticsCache();
  const bwLogs = [];
  const nutLogs = [];
  for (let i = 0; i < 15; i += 1) {
    const day = String(6 + i).padStart(2, '0');
    // Flat weight during a cut -> should recommend slight calorie reduction
    bwLogs.push({ logged_date: `2026-12-${day}`, weight_kg: 80.0 });
    nutLogs.push({
      logged_date: `2026-12-${day}`,
      energy_kcal: 2300,
      protein_g: 175,
      carbs_g: 240,
      fat_g: 65,
    });
  }

  const report = buildWeeklyFeedbackReport({
    todayIso: '2026-12-20',
    activePhase: {
      id: 'p1',
      user_id: 'u1',
      name: 'Cut',
      phase_type: 'cut',
      start_date: '2026-12-01',
      duration_weeks: 10,
      end_date: '2027-02-09',
      status: 'active',
      paused_at: null,
      target_kcal: 2300,
      target_protein_g: 175,
      target_carbs_g: 240,
      target_fat_g: 65,
      ramp_step_kcal: null,
      ramp_target_kcal: null,
      queued_next_phase: null,
      created_at: '2026-12-01T00:00:00Z',
    },
    targetKcal: 2300,
    targetProteinG: 175,
    bodyweightLogs: bwLogs,
    nutritionLogs: nutLogs,
    exercises: [],
    historyByExercise: {},
    consistencyDays: [],
  });

  assert.equal(report.verdict, 'adjust');
  assert.ok(report.recommendedCaloriesKcal !== null && report.recommendedCaloriesKcal < 2300);
  assert.ok(!report.verdictTitle.includes('—'));
  assert.ok(!report.verdictSummary.includes('—'));
  for (const item of report.items) {
    assert.ok(!item.title.includes('—'));
    assert.ok(!item.action.includes('—'));
    assert.ok(!item.rationale.includes('—'));
  }
});

test('getGeminiDailyQuotaStatus returns accurate remaining count and low-quota threshold is 10', async () => {
  assert.equal(GEMINI_LOW_QUOTA_WARNING_THRESHOLD, 10);
  assert.equal(GEMINI_DAILY_LIMIT, 30);

  const mockSupabase = {
    from() {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        async maybeSingle() {
          return { data: { request_count: 22 }, error: null };
        },
      };
    },
  };

  const status = await getGeminiDailyQuotaStatus(mockSupabase, 'user-1', 30);
  assert.equal(status.used, 22);
  assert.equal(status.remaining, 8);
  assert.equal(status.allowed, true);
  assert.ok(status.remaining <= GEMINI_LOW_QUOTA_WARNING_THRESHOLD);
});
