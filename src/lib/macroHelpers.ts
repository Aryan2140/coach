import { accentColorVar } from './accentColors';
import { kcalToKj, kjToKcal } from './units';
import type { ResolvedMacroTargets } from './nutrition';
import type { CustomNutrientDefinition, MacroTotals } from '../types/database';

export function displayEnergyFromKcal(
  kcal: number,
  primaryEnergyUnit: 'kcal' | 'kj'
): number {
  const safe = Math.max(0, Number(kcal) || 0);
  return primaryEnergyUnit === 'kj' ? Math.round(kcalToKj(safe)) : Math.round(safe);
}

export function kcalFromDisplayEnergy(
  displayVal: number,
  primaryEnergyUnit: 'kcal' | 'kj'
): number {
  const safe = Math.max(0, Number(displayVal) || 0);
  const baseKcal = primaryEnergyUnit === 'kj' ? kjToKcal(safe) : safe;
  return Number(baseKcal.toFixed(2));
}

export function sanitizeMicrosRecord(
  raw: Record<string, number>,
  defs: CustomNutrientDefinition[],
  includeZeros = false
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const def of defs) {
    const val = Number(raw[def.key]);
    if (Number.isFinite(val) && (includeZeros ? val >= 0 : val > 0)) {
      out[def.key] = val;
    }
  }
  return out;
}

export function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function computeMacroPercent(value: number, target: number, clamp = true): number {
  if (!(target > 0)) return 0;
  const raw = Math.round((Math.max(0, value) / target) * 100);
  return clamp ? Math.min(100, raw) : raw;
}

export interface MacroBarDescriptor {
  key: string;
  label: string;
  val: number;
  target: number;
  unit: string;
  color: string;
  pct: number;
}

export function buildMacroProgressBars(
  totals: MacroTotals,
  resolvedTargets: Pick<
    ResolvedMacroTargets,
    'protein_g' | 'carbs_g' | 'fat_g' | 'custom_targets'
  >,
  customNutrients: CustomNutrientDefinition[] = []
): MacroBarDescriptor[] {
  const core: MacroBarDescriptor[] = [
    {
      key: 'protein',
      label: 'Protein',
      val: totals.protein_g,
      target: resolvedTargets.protein_g,
      unit: 'g',
      color: 'var(--tone-slate)',
      pct: computeMacroPercent(totals.protein_g, resolvedTargets.protein_g),
    },
    {
      key: 'carbs',
      label: 'Carbs',
      val: totals.carbs_g,
      target: resolvedTargets.carbs_g,
      unit: 'g',
      color: 'var(--tone-ochre)',
      pct: computeMacroPercent(totals.carbs_g, resolvedTargets.carbs_g),
    },
    {
      key: 'fat',
      label: 'Fat',
      val: totals.fat_g,
      target: resolvedTargets.fat_g,
      unit: 'g',
      color: 'var(--tone-terracotta)',
      pct: computeMacroPercent(totals.fat_g, resolvedTargets.fat_g),
    },
  ];

  const custom: MacroBarDescriptor[] = customNutrients.map((def) => {
    const val = totals.micros[def.key] ?? 0;
    const target = resolvedTargets.custom_targets[def.key] ?? def.target;
    return {
      key: def.key,
      label: def.label,
      val,
      target,
      unit: def.unit,
      color: accentColorVar(def.color),
      pct: computeMacroPercent(val, target),
    };
  });

  return [...core, ...custom];
}
