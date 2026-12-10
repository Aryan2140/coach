import type { EstimatedMealPayload as MacroEstimatePayload } from './macroEstimator';

export const CLIENT_MACRO_CACHE_KEY = 'coach_macro_estimates_lru_v1';
export const CLIENT_MACRO_CACHE_MAX_ENTRIES = 50;
export const SERVER_MACRO_CACHE_MAX_ENTRIES = 200;
export const MACRO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface CachedMacroEntry {
  key: string;
  value: MacroEstimatePayload;
  cachedAt: number;
}

export function normalizeMealDescription(description: string): string {
  return description.trim().toLowerCase().replace(/\s+/g, ' ');
}

function isValidEstimatePayload(value: unknown): value is MacroEstimatePayload {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<MacroEstimatePayload>;
  return (
    typeof v.meal_name === 'string' &&
    typeof v.kcal === 'number' &&
    Number.isFinite(v.kcal) &&
    typeof v.protein_g === 'number' &&
    typeof v.carbs_g === 'number' &&
    typeof v.fat_g === 'number' &&
    typeof v.fibre_g === 'number' &&
    Array.isArray(v.breakdown)
  );
}

/* ------------------------------------------------------------------ */
/* Client-side localStorage LRU cache (last 50 unique meal strings)   */
/* ------------------------------------------------------------------ */

function readClientEntries(): CachedMacroEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CLIENT_MACRO_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is CachedMacroEntry =>
        Boolean(entry) &&
        typeof entry.key === 'string' &&
        typeof entry.cachedAt === 'number' &&
        isValidEstimatePayload(entry.value)
    );
  } catch {
    return [];
  }
}

function writeClientEntries(entries: CachedMacroEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      CLIENT_MACRO_CACHE_KEY,
      JSON.stringify(entries.slice(0, CLIENT_MACRO_CACHE_MAX_ENTRIES))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function readClientMacroEstimateCache(
  description: string
): MacroEstimatePayload | null {
  const key = normalizeMealDescription(description);
  if (!key || typeof window === 'undefined') return null;

  const entries = readClientEntries();
  const idx = entries.findIndex((e) => e.key === key);
  if (idx === -1) return null;

  const hit = entries[idx];
  // Promote to MRU position
  if (idx > 0) {
    const next = [hit, ...entries.slice(0, idx), ...entries.slice(idx + 1)];
    writeClientEntries(next);
  }
  return hit.value;
}

export function writeClientMacroEstimateCache(
  description: string,
  value: MacroEstimatePayload
): void {
  const key = normalizeMealDescription(description);
  if (!key || typeof window === 'undefined' || !isValidEstimatePayload(value)) return;

  const entries = readClientEntries().filter((e) => e.key !== key);
  const next: CachedMacroEntry[] = [
    { key, value, cachedAt: Date.now() },
    ...entries,
  ].slice(0, CLIENT_MACRO_CACHE_MAX_ENTRIES);
  writeClientEntries(next);
}

/* ------------------------------------------------------------------ */
/* Server-side bounded in-memory LRU cache                            */
/* ------------------------------------------------------------------ */

const serverMacroCache = new Map<string, { value: MacroEstimatePayload; cachedAt: number }>();

export function readServerMacroEstimateCache(
  description: string,
  nowMs: number = Date.now()
): MacroEstimatePayload | null {
  const key = normalizeMealDescription(description);
  if (!key) return null;

  const entry = serverMacroCache.get(key);
  if (!entry) return null;
  if (nowMs - entry.cachedAt > MACRO_CACHE_TTL_MS) {
    serverMacroCache.delete(key);
    return null;
  }

  // Refresh LRU order (Map preserves insertion order)
  serverMacroCache.delete(key);
  serverMacroCache.set(key, entry);
  return entry.value;
}

export function writeServerMacroEstimateCache(
  description: string,
  value: MacroEstimatePayload,
  nowMs: number = Date.now()
): void {
  const key = normalizeMealDescription(description);
  if (!key || !isValidEstimatePayload(value)) return;

  if (serverMacroCache.has(key)) {
    serverMacroCache.delete(key);
  }
  serverMacroCache.set(key, { value, cachedAt: nowMs });

  while (serverMacroCache.size > SERVER_MACRO_CACHE_MAX_ENTRIES) {
    const oldestKey = serverMacroCache.keys().next().value;
    if (oldestKey === undefined) break;
    serverMacroCache.delete(oldestKey);
  }
}

export function clearServerMacroEstimateCache(): void {
  serverMacroCache.clear();
}
