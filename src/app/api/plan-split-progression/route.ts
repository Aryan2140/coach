import { NextResponse } from 'next/server';
import { isMigrationSchemaError } from '@/lib/appSessionLoader';
import {
  buildDeterministicSplitPlan,
  computeSplitPlanHash,
  planSplitProgressionWithFallback,
  type SplitPlanExerciseInput,
} from '@/lib/splitProgressionPlanner';
import {
  buildGeminiRateLimitHeaders,
  consumeGeminiDailyQuota,
  GEMINI_DAILY_LIMIT,
} from '@/lib/geminiRateLimit';
import { createClient } from '@/lib/supabase/server';
import type { Split, SplitProgressionPlan } from '@/types/database';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

interface SplitRowWithPlan {
  id: string;
  user_id: string;
  name: string;
  progression_plan?: SplitProgressionPlan | null;
  progression_plan_hash?: string | null;
}

interface SplitExerciseJoinRow {
  id: string;
  exercise_id: string;
  sort_order: number;
  target_sets: number;
  rep_min: number;
  rep_max: number;
  weight_step_kg: number;
  is_active: boolean;
  exercises?: {
    id: string;
    name: string;
    primary_muscle: string;
    secondary_muscles: string[] | null;
    equipment: string;
    movement_pattern: string;
  } | null;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in to plan split progression.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { error: 'Invalid request body.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const payload = body as Record<string, unknown>;
    const splitId = typeof payload.splitId === 'string' ? payload.splitId.trim() : '';
    const force = Boolean(payload.force);

    if (!splitId) {
      return NextResponse.json(
        { error: 'splitId is required.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    // Load the user's split and active exercises directly from Supabase (authoritative & RLS-checked)
    const [splitRes, seRes] = await Promise.all([
      supabase
        .from('splits')
        .select('*')
        .eq('id', splitId)
        .eq('user_id', user.id)
        .maybeSingle<SplitRowWithPlan>(),
      supabase
        .from('split_exercises')
        .select(
          'id, exercise_id, sort_order, target_sets, rep_min, rep_max, weight_step_kg, is_active, exercises(id, name, primary_muscle, secondary_muscles, equipment, movement_pattern)'
        )
        .eq('split_id', splitId)
        .eq('user_id', user.id)
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
    ]);

    if (splitRes.error || !splitRes.data) {
      return NextResponse.json(
        { error: 'Split not found.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (seRes.error) {
      return NextResponse.json(
        { error: 'Failed to load split exercises.' },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const split = splitRes.data;
    const rows = ((seRes.data as unknown as SplitExerciseJoinRow[]) ?? []).filter(
      (r) => r.is_active && r.exercise_id
    );

    const planExercises: SplitPlanExerciseInput[] = rows.map((r) => ({
      exerciseId: r.exercise_id,
      name: r.exercises?.name ?? 'Exercise',
      primaryMuscle: r.exercises?.primary_muscle ?? 'Full Body',
      secondaryMuscles: r.exercises?.secondary_muscles ?? [],
      equipment: r.exercises?.equipment ?? 'Machine',
      movementPattern: r.exercises?.movement_pattern ?? 'Compound',
      sortOrder: r.sort_order,
      targetSets: r.target_sets,
      repMin: r.rep_min,
      repMax: r.rep_max,
      weightStepKg: Number(r.weight_step_kg) || 2.5,
    }));

    const expectedHash = computeSplitPlanHash(planExercises);

    // Run-once check: if a valid plan already exists for this exact exercise layout, return immediately without calling Gemini
    if (
      !force &&
      split.progression_plan &&
      split.progression_plan_hash === expectedHash &&
      (split.progression_plan.source === 'gemini' ||
        !(process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY)?.trim())
    ) {
      return NextResponse.json(
        {
          plan: split.progression_plan,
          planHash: expectedHash,
          cached: true,
        },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const apiKey = (
      process.env.GEMINI_API_KEY ?? process.env.GOOGLE_GENERATIVE_AI_API_KEY
    )?.trim();

    let responseHeaders: Record<string, string> = NO_STORE_HEADERS;
    if (planExercises.length > 0 && apiKey) {
      const quota = await consumeGeminiDailyQuota(supabase, GEMINI_DAILY_LIMIT);
      responseHeaders = {
        ...NO_STORE_HEADERS,
        ...buildGeminiRateLimitHeaders(quota),
      };
      if (!quota.allowed) {
        return NextResponse.json(
          {
            error: `You have reached your daily limit of ${GEMINI_DAILY_LIMIT} AI requests. Try again after UTC midnight.`,
          },
          { status: 429, headers: responseHeaders }
        );
      }
    }

    const plan =
      planExercises.length > 0
        ? await planSplitProgressionWithFallback(
            {
              splitId: split.id,
              splitName: split.name,
              exercises: planExercises,
            },
            apiKey
          )
        : buildDeterministicSplitPlan({
            splitId: split.id,
            splitName: split.name,
            exercises: [],
          });

    // Persist once onto public.splits so future sessions reuse it with zero Gemini calls
    const { data: updatedSplit, error: updateError } = await supabase
      .from('splits')
      .update({
        progression_plan: plan,
        progression_plan_hash: expectedHash,
      })
      .eq('id', split.id)
      .eq('user_id', user.id)
      .select('*')
      .maybeSingle<Split>();

    if (updateError && !isMigrationSchemaError(updateError)) {
      console.warn(
        '[plan-split-progression] Failed to persist progression_plan:',
        updateError.message
      );
    }

    return NextResponse.json(
      {
        plan,
        planHash: expectedHash,
        cached: false,
        split: updatedSplit ?? null,
      },
      { status: 200, headers: responseHeaders }
    );
  } catch (err) {
    console.error('[plan-split-progression] Unexpected error:', err);
    return NextResponse.json(
      { error: 'Unable to plan split progression right now.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
