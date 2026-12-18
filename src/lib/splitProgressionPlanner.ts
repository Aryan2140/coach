import {
  FALLBACK_GEMINI_MODEL,
  PRIMARY_GEMINI_MODEL,
  type GeminiEstimatorModel,
} from './macroEstimator';
import type {
  ProgressionModelStyle,
  SplitExercisePlanMeta,
  SplitProgressionPlan,
  SplitProgressionWave,
} from '../types/database';

export const SPLIT_PLAN_TIMEOUT_MS = 10_000;

export interface SplitPlanExerciseInput {
  exerciseId: string;
  name: string;
  primaryMuscle: string;
  secondaryMuscles?: string[];
  equipment?: string;
  movementPattern?: string;
  sortOrder: number;
  targetSets: number;
  repMin: number;
  repMax: number;
  weightStepKg: number;
}

export interface SplitPlanRequestInput {
  splitId: string;
  splitName: string;
  exercises: SplitPlanExerciseInput[];
}

const COMPOUND_PATTERNS = [
  'squat',
  'hinge',
  'deadlift',
  'horizontal push',
  'vertical push',
  'horizontal pull',
  'vertical pull',
  'lunge',
  'press',
  'row',
  'pull',
];

const ISOLATION_KEYWORDS = [
  'curl',
  'extension',
  'raise',
  'fly',
  'flye',
  'calf',
  'calves',
  'crunch',
  'plank',
  'ab ',
  'abs',
  'shrug',
  'pushdown',
  'kickback',
  'pulldown',
  'pullover',
  'face pull',
  'reverse pec',
  'wrist',
  'forearm',
  'adductor',
  'abductor',
];

function sanitizeSentence(text: unknown, fallback: string, maxLen = 180): string {
  if (typeof text !== 'string') return fallback;
  const cleaned = text
    .replace(/—/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

/**
 * Deterministic 32-bit FNV-1a hash of the active exercise structure of a split.
 * Changes only when exercises, ordering, set counts, rep ranges, or weight steps change
 * so cosmetic edits (name, color, schedule) never waste Gemini API quota.
 */
export function computeSplitPlanHash(
  exercises: Array<
    Pick<
      SplitPlanExerciseInput,
      'exerciseId' | 'sortOrder' | 'targetSets' | 'repMin' | 'repMax' | 'weightStepKg'
    >
  >
): string {
  const canonical = [...exercises]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.exerciseId.localeCompare(b.exerciseId))
    .map(
      (e) =>
        `${e.exerciseId}:${e.sortOrder}:${e.targetSets}:${e.repMin}-${e.repMax}:${Number(
          e.weightStepKg
        ).toFixed(2)}`
    )
    .join('|');

  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `v1_${exercises.length}_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function inferExercisePlanMeta(
  ex: SplitPlanExerciseInput
): SplitExercisePlanMeta {
  const nameLower = ex.name.toLowerCase();
  const patternLower = (ex.movementPattern ?? '').toLowerCase();
  const equipLower = (ex.equipment ?? '').toLowerCase();

  const looksIsolation = ISOLATION_KEYWORDS.some((kw) => nameLower.includes(kw));
  const looksCompound =
    !looksIsolation &&
    (COMPOUND_PATTERNS.some(
      (pat) => patternLower.includes(pat) || nameLower.includes(pat)
    ) ||
      equipLower.includes('barbell'));

  const isHeavyBarbell =
    looksCompound &&
    (equipLower.includes('barbell') ||
      nameLower.includes('squat') ||
      nameLower.includes('deadlift') ||
      nameLower.includes('bench') ||
      nameLower.includes('row') ||
      ex.repMax <= 8);

  const priority: SplitExercisePlanMeta['priority'] =
    isHeavyBarbell || (looksCompound && ex.sortOrder <= 1)
      ? 'primary'
      : looksCompound
      ? 'secondary'
      : 'accessory';

  const fatigueCost: SplitExercisePlanMeta['fatigueCost'] = isHeavyBarbell
    ? 'high'
    : looksCompound
    ? 'moderate'
    : 'low';

  const progressionStyle: ProgressionModelStyle =
    fatigueCost === 'high' && ex.repMax <= 8
      ? 'dynamic_double'
      : 'double_progression';

  // Science-based focused overload: push 1 working set per targeted exercise per session
  // so lifters lock in clean rep quality without accumulating junk fatigue across all sets.
  const maxSetsToPushPerSession = 1;

  return {
    exerciseId: ex.exerciseId,
    priority,
    fatigueCost,
    maxSetsToPushPerSession,
    progressionStyle,
  };
}

/**
 * Computes the target number of exercises in Wave 0 (~20% of the split, minimum 1).
 */
export function getInitialWaveSize(totalExercises: number): number {
  if (totalExercises <= 0) return 0;
  return Math.max(1, Math.round(totalExercises * 0.2));
}

/**
 * Computes the target number of exercises in subsequent waves (~20-30% of the split, capped at 3).
 */
export function getSubsequentWaveSize(totalExercises: number): number {
  if (totalExercises <= 5) return 1;
  if (totalExercises <= 7) return 2;
  return Math.max(2, Math.min(3, Math.round(totalExercises * 0.25)));
}

function scoreCandidateForWave(
  candidate: SplitPlanExerciseInput,
  candidateMeta: SplitExercisePlanMeta,
  waveMembers: SplitPlanExerciseInput[],
  waveMetaById: Record<string, SplitExercisePlanMeta>
): number {
  let score = 0;

  // Prefer earlier-ordered / higher-priority exercises first
  if (candidateMeta.priority === 'primary') score += 3;
  else if (candidateMeta.priority === 'secondary') score += 2;
  else score += 1;

  const candMuscle = candidate.primaryMuscle.trim().toLowerCase();
  const candSecondaries = new Set(
    (candidate.secondaryMuscles ?? []).map((m) => m.trim().toLowerCase())
  );

  for (const member of waveMembers) {
    const memberMuscle = member.primaryMuscle.trim().toLowerCase();
    const memberMeta = waveMetaById[member.exerciseId];
    const memberSecondaries = new Set(
      (member.secondaryMuscles ?? []).map((m) => m.trim().toLowerCase())
    );

    // Strongly penalize stacking two exercises with the same primary muscle in the same wave
    if (candMuscle && candMuscle === memberMuscle) {
      score -= 10;
    }
    // Penalize stacking two high-fatigue compounds in the same session wave
    if (candidateMeta.fatigueCost === 'high' && memberMeta?.fatigueCost === 'high') {
      score -= 6;
    }
    // Mild penalty for overlapping synergists
    if (
      (candMuscle && memberSecondaries.has(candMuscle)) ||
      (memberMuscle && candSecondaries.has(memberMuscle))
    ) {
      score -= 3;
    }
    // Reward pairing a compound with a low-fatigue accessory
    if (
      (candidateMeta.fatigueCost === 'low' && memberMeta?.fatigueCost === 'high') ||
      (candidateMeta.fatigueCost === 'high' && memberMeta?.fatigueCost === 'low')
    ) {
      score += 4;
    }
  }

  return score;
}

/**
 * Deterministic science-based split progression planner.
 * Used as a fast local baseline and as an automatic fallback whenever Gemini is unavailable.
 */
export function buildDeterministicSplitPlan(
  input: SplitPlanRequestInput
): SplitProgressionPlan {
  const ordered = [...input.exercises].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.exerciseId.localeCompare(b.exerciseId)
  );
  const planHash = computeSplitPlanHash(ordered);

  const exerciseMeta: Record<string, SplitExercisePlanMeta> = {};
  for (const ex of ordered) {
    exerciseMeta[ex.exerciseId] = inferExercisePlanMeta(ex);
  }

  if (ordered.length === 0) {
    return {
      version: 1,
      source: 'deterministic',
      planHash,
      generatedAt: new Date().toISOString(),
      strategySummary: 'Add exercises to generate a rotation plan.',
      initialTargetPercent: 20,
      waves: [],
      exerciseMeta,
    };
  }

  const initialSize = getInitialWaveSize(ordered.length);
  const laterSize = getSubsequentWaveSize(ordered.length);
  const remaining = [...ordered];
  const waves: SplitProgressionWave[] = [];

  while (remaining.length > 0) {
    const waveIdx = waves.length;
    const targetCount = Math.min(
      remaining.length,
      waveIdx === 0 ? initialSize : laterSize
    );
    const chosen: SplitPlanExerciseInput[] = [];

    // Seed the wave with the next highest-priority / earliest remaining exercise
    chosen.push(remaining.shift()!);

    while (chosen.length < targetCount && remaining.length > 0) {
      let bestIdx = 0;
      let bestScore = -Infinity;
      for (let i = 0; i < remaining.length; i += 1) {
        const cand = remaining[i];
        const s = scoreCandidateForWave(cand, exerciseMeta[cand.exerciseId], chosen, exerciseMeta);
        if (s > bestScore) {
          bestScore = s;
          bestIdx = i;
        }
      }
      chosen.push(remaining.splice(bestIdx, 1)[0]);
    }

    const muscles = Array.from(
      new Set(chosen.map((c) => c.primaryMuscle).filter(Boolean))
    );
    const focusNote =
      waveIdx === 0
        ? `Start with ${chosen.map((c) => c.name).join(' + ')} (~20% initial focus).`
        : muscles.length > 1
        ? `Rotate overload to ${muscles.join(' and ')} to limit local fatigue overlap.`
        : `Focus clean rep progression on ${chosen.map((c) => c.name).join(' + ')}.`;

    waves.push({
      waveIndex: waveIdx,
      exerciseIds: chosen.map((c) => c.exerciseId),
      focusNote: sanitizeSentence(focusNote, 'Focused wave progression.'),
    });
  }

  return {
    version: 1,
    source: 'deterministic',
    planHash,
    generatedAt: new Date().toISOString(),
    strategySummary: sanitizeSentence(
      `Starts with ~20% (${initialSize}/${ordered.length}) of lifts, then rotates across ${waves.length} waves to manage fatigue.`,
      'Rotated wave progression to manage fatigue.'
    ),
    initialTargetPercent: 20,
    waves,
    exerciseMeta,
  };
}

export const SPLIT_PLAN_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: ['strategySummary', 'waves', 'exerciseMeta'],
  properties: {
    strategySummary: { type: 'STRING' },
    waves: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['exerciseIds', 'focusNote'],
        properties: {
          exerciseIds: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
          focusNote: { type: 'STRING' },
        },
      },
    },
    exerciseMeta: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'exerciseId',
          'priority',
          'fatigueCost',
          'maxSetsToPushPerSession',
          'progressionStyle',
        ],
        properties: {
          exerciseId: { type: 'STRING' },
          priority: {
            type: 'STRING',
            enum: ['primary', 'secondary', 'accessory'],
          },
          fatigueCost: {
            type: 'STRING',
            enum: ['high', 'moderate', 'low'],
          },
          maxSetsToPushPerSession: { type: 'INTEGER' },
          progressionStyle: {
            type: 'STRING',
            enum: ['double_progression', 'dynamic_double', 'top_set_backoff'],
          },
        },
      },
    },
  },
} as const;

const SYSTEM_INSTRUCTION = [
  'You are an evidence-based strength and hypertrophy coach designing a progressive overload rotation plan for a single workout split.',
  'Never try to push every exercise in the same session. Instead, partition the split into sequential session waves so only a focused subset of exercises is targeted to progress each session while the others maintain.',
  'Rules:',
  '1. Wave 0 (the first session wave) MUST target ~20% of the exercises (exact count given in the prompt) to build momentum safely.',
  '2. Subsequent waves rotate through the remaining exercises (~20-30% per wave) so every exercise appears in exactly one wave.',
  '3. Avoid pairing two high-fatigue exercises or two exercises hitting the same primary muscle in the same wave whenever possible; pair compounds with non-overlapping accessories.',
  '4. Set maxSetsToPushPerSession to 1 for most lifts (or 2 only for low-fatigue 4+ set isolations).',
  '5. Return ONLY valid JSON matching the schema. Do not use em dashes.',
].join(' ');

function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

/**
 * Validates and repairs a Gemini split progression JSON response against the real split exercises.
 * Guarantees 100% coverage of active exercises, zero unknown IDs, and valid Wave 0 sizing.
 */
export function parseAndNormalizeGeminiSplitPlan(
  rawText: string,
  input: SplitPlanRequestInput
): SplitProgressionPlan | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonText(rawText));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;
  const rawWaves = Array.isArray(obj.waves) ? obj.waves : [];
  if (rawWaves.length === 0) return null;

  const fallback = buildDeterministicSplitPlan(input);
  const validById = new Map(input.exercises.map((e) => [e.exerciseId, e]));
  const initialSize = getInitialWaveSize(input.exercises.length);
  const laterSize = getSubsequentWaveSize(input.exercises.length);

  // 1. Merge exercise metadata from Gemini with deterministic defaults
  const exerciseMeta: Record<string, SplitExercisePlanMeta> = { ...fallback.exerciseMeta };
  const rawMetaList = Array.isArray(obj.exerciseMeta) ? obj.exerciseMeta : [];
  for (const item of rawMetaList) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const m = item as Record<string, unknown>;
    const exId = typeof m.exerciseId === 'string' ? m.exerciseId.trim() : '';
    if (!exId || !validById.has(exId)) continue;
    const base = exerciseMeta[exId];
    const priority =
      m.priority === 'primary' || m.priority === 'secondary' || m.priority === 'accessory'
        ? m.priority
        : base.priority;
    const fatigueCost =
      m.fatigueCost === 'high' || m.fatigueCost === 'moderate' || m.fatigueCost === 'low'
        ? m.fatigueCost
        : base.fatigueCost;
    const progressionStyle: ProgressionModelStyle =
      m.progressionStyle === 'double_progression' ||
      m.progressionStyle === 'dynamic_double' ||
      m.progressionStyle === 'top_set_backoff'
        ? m.progressionStyle
        : base.progressionStyle;
    const rawMaxSets = Number(m.maxSetsToPushPerSession);
    const maxSetsToPushPerSession =
      Number.isFinite(rawMaxSets) && rawMaxSets >= 1
        ? Math.min(2, Math.max(1, Math.round(rawMaxSets)))
        : 1;

    exerciseMeta[exId] = {
      exerciseId: exId,
      priority,
      fatigueCost,
      maxSetsToPushPerSession:
        fatigueCost === 'low' && (validById.get(exId)?.targetSets ?? 0) >= 4
          ? maxSetsToPushPerSession
          : 1,
      progressionStyle,
    };
  }

  // 2. Sanitize & deduplicate waves
  const seen = new Set<string>();
  const cleanedWaves: Array<{ exerciseIds: string[]; focusNote: string }> = [];

  for (const entry of rawWaves) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const w = entry as Record<string, unknown>;
    const idsRaw = Array.isArray(w.exerciseIds) ? w.exerciseIds : [];
    const ids: string[] = [];
    for (const rawId of idsRaw) {
      if (typeof rawId !== 'string') continue;
      const id = rawId.trim();
      if (!validById.has(id) || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
    if (ids.length > 0) {
      cleanedWaves.push({
        exerciseIds: ids,
        focusNote: sanitizeSentence(w.focusNote, 'Focused wave progression.'),
      });
    }
  }

  if (cleanedWaves.length === 0) {
    return null;
  }

  // 3. Enforce Wave 0 size (~20% of exercises) if Gemini over-packed Wave 0
  if (cleanedWaves[0].exerciseIds.length > initialSize) {
    const overflow = cleanedWaves[0].exerciseIds.splice(initialSize);
    for (const id of overflow) {
      seen.delete(id);
    }
  }

  // 4. Fill Wave 0 if under-filled and append any exercises Gemini omitted
  const missing = input.exercises
    .filter((e) => !seen.has(e.exerciseId))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  while (cleanedWaves[0].exerciseIds.length < initialSize && missing.length > 0) {
    const waveMembers = cleanedWaves[0].exerciseIds
      .map((id) => validById.get(id))
      .filter((x): x is SplitPlanExerciseInput => Boolean(x));
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < missing.length; i += 1) {
      const cand = missing[i];
      const s = scoreCandidateForWave(cand, exerciseMeta[cand.exerciseId], waveMembers, exerciseMeta);
      if (s > bestScore) {
        bestScore = s;
        bestIdx = i;
      }
    }
    const picked = missing.splice(bestIdx, 1)[0];
    cleanedWaves[0].exerciseIds.push(picked.exerciseId);
    seen.add(picked.exerciseId);
  }

  while (missing.length > 0) {
    const chunk: SplitPlanExerciseInput[] = [missing.shift()!];
    while (chunk.length < laterSize && missing.length > 0) {
      let bestIdx = 0;
      let bestScore = -Infinity;
      for (let i = 0; i < missing.length; i += 1) {
        const cand = missing[i];
        const s = scoreCandidateForWave(cand, exerciseMeta[cand.exerciseId], chunk, exerciseMeta);
        if (s > bestScore) {
          bestScore = s;
          bestIdx = i;
        }
      }
      chunk.push(missing.splice(bestIdx, 1)[0]);
    }
    cleanedWaves.push({
      exerciseIds: chunk.map((c) => c.exerciseId),
      focusNote: sanitizeSentence(
        `Rotate focus to ${chunk.map((c) => c.name).join(' + ')}.`,
        'Focused wave progression.'
      ),
    });
  }

  const normalizedWaves: SplitProgressionWave[] = cleanedWaves.map((w, idx) => ({
    waveIndex: idx,
    exerciseIds: w.exerciseIds,
    focusNote: w.focusNote,
  }));

  return {
    version: 1,
    source: 'gemini',
    planHash: fallback.planHash,
    generatedAt: new Date().toISOString(),
    strategySummary: sanitizeSentence(obj.strategySummary, fallback.strategySummary),
    initialTargetPercent: 20,
    waves: normalizedWaves,
    exerciseMeta,
  };
}

function buildUserPrompt(input: SplitPlanRequestInput): string {
  const initialSize = getInitialWaveSize(input.exercises.length);
  const laterSize = getSubsequentWaveSize(input.exercises.length);
  const exerciseLines = [...input.exercises]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(
      (ex, idx) =>
        `${idx + 1}. id="${ex.exerciseId}" | name="${ex.name}" | primary="${ex.primaryMuscle}" | secondary=[${(
          ex.secondaryMuscles ?? []
        ).join(', ')}] | equipment="${ex.equipment ?? 'Machine'}" | pattern="${
          ex.movementPattern ?? 'Compound'
        }" | ${ex.targetSets} sets x ${ex.repMin}-${ex.repMax} reps (step ${ex.weightStepKg}kg)`
    );

  return [
    `Split Name: "${input.splitName}" (${input.exercises.length} active exercises).`,
    `Target Wave 0 size: EXACTLY ${initialSize} exercise(s) (~20% initial focus).`,
    `Target subsequent wave size: ${laterSize} exercise(s) per wave until every exercise is assigned once.`,
    'Exercises in order:',
    ...exerciseLines,
    'Return the optimal science-based progression rotation plan as JSON.',
  ].join('\n');
}

export async function callGeminiSplitPlannerModel(
  modelId: GeminiEstimatorModel,
  input: SplitPlanRequestInput,
  apiKey: string,
  fetchImpl: typeof fetch = fetch
): Promise<SplitProgressionPlan> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;

  const res = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    signal: AbortSignal.timeout(SPLIT_PLAN_TIMEOUT_MS),
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: buildUserPrompt(input) }],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: SPLIT_PLAN_RESPONSE_SCHEMA,
        temperature: 0.2,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    console.error(
      `[plan-split-progression] Gemini ${modelId} HTTP ${res.status}: ${errText}`
    );
    const err = new Error(`Gemini ${modelId} returned HTTP ${res.status}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }

  const payload = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  const normalized = parseAndNormalizeGeminiSplitPlan(rawText, input);
  if (!normalized) {
    console.error(
      `[plan-split-progression] Gemini ${modelId} returned invalid JSON:`,
      rawText
    );
    throw new Error(`Gemini ${modelId} returned invalid split plan JSON.`);
  }

  return normalized;
}

/**
 * Generates a science-based SplitProgressionPlan using Gemini (3.1-flash-lite -> 3.5-flash-lite),
 * falling back seamlessly to the deterministic muscle-aware planner if API key is missing or both models fail.
 */
export async function planSplitProgressionWithFallback(
  input: SplitPlanRequestInput,
  apiKey: string | undefined | null,
  fetchImpl: typeof fetch = fetch
): Promise<SplitProgressionPlan> {
  if (input.exercises.length === 0) {
    return buildDeterministicSplitPlan(input);
  }

  const cleanKey = apiKey?.trim();
  if (!cleanKey) {
    return buildDeterministicSplitPlan(input);
  }

  try {
    return await callGeminiSplitPlannerModel(
      PRIMARY_GEMINI_MODEL,
      input,
      cleanKey,
      fetchImpl
    );
  } catch (primaryErr) {
    console.warn(
      `[plan-split-progression] Primary model ${PRIMARY_GEMINI_MODEL} failed, falling back to ${FALLBACK_GEMINI_MODEL}:`,
      primaryErr instanceof Error ? primaryErr.message : primaryErr
    );
    try {
      return await callGeminiSplitPlannerModel(
        FALLBACK_GEMINI_MODEL,
        input,
        cleanKey,
        fetchImpl
      );
    } catch (fallbackErr) {
      console.warn(
        '[plan-split-progression] Both Gemini models failed, using deterministic science-based planner:',
        fallbackErr instanceof Error ? fallbackErr.message : fallbackErr
      );
      return buildDeterministicSplitPlan(input);
    }
  }
}
