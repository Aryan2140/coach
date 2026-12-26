export const KG_TO_LBS = 2.20462262185;
export const KCAL_TO_KJ = 4.184;

export interface UnitPreferences {
  show_kg: boolean;
  show_lbs: boolean;
  primary_mass_unit: 'kg' | 'lbs';
  show_kcal: boolean;
  show_kj: boolean;
  primary_energy_unit: 'kcal' | 'kj';
}

export const DEFAULT_UNIT_PREFERENCES: UnitPreferences = {
  show_kg: true,
  show_lbs: false,
  primary_mass_unit: 'kg',
  show_kcal: true,
  show_kj: false,
  primary_energy_unit: 'kcal',
};

export function kgToLbs(kg: number): number {
  return kg * KG_TO_LBS;
}

export function lbsToKg(lbs: number): number {
  return lbs / KG_TO_LBS;
}

export function kcalToKj(kcal: number): number {
  return kcal * KCAL_TO_KJ;
}

export function kjToKcal(kj: number): number {
  return kj / KCAL_TO_KJ;
}

export function formatNumber(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Number(value.toFixed(decimals));
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(rounded);
}

export interface FormattedUnitPart {
  value: string;
  unit: string;
  raw: number;
}

export function getMassParts(
  kg: number,
  prefs: Pick<UnitPreferences, 'show_kg' | 'show_lbs' | 'primary_mass_unit'>,
  decimals = 1
): FormattedUnitPart[] {
  const showKg = prefs.show_kg || !prefs.show_lbs;
  const showLbs = prefs.show_lbs;

  const kgPart: FormattedUnitPart = {
    value: formatNumber(kg, decimals),
    unit: 'kg',
    raw: kg,
  };
  const lbsVal = kgToLbs(kg);
  const lbsPart: FormattedUnitPart = {
    value: formatNumber(lbsVal, decimals),
    unit: 'lbs',
    raw: lbsVal,
  };

  if (showKg && showLbs) {
    return prefs.primary_mass_unit === 'lbs' ? [lbsPart, kgPart] : [kgPart, lbsPart];
  }
  return showLbs ? [lbsPart] : [kgPart];
}

export function getEnergyParts(
  kcal: number,
  prefs: Pick<UnitPreferences, 'show_kcal' | 'show_kj' | 'primary_energy_unit'>,
  decimals = 0
): FormattedUnitPart[] {
  const showKcal = prefs.show_kcal || !prefs.show_kj;
  const showKj = prefs.show_kj;

  const kcalPart: FormattedUnitPart = {
    value: formatNumber(kcal, decimals),
    unit: 'kcal',
    raw: kcal,
  };
  const kjVal = kcalToKj(kcal);
  const kjPart: FormattedUnitPart = {
    value: formatNumber(kjVal, decimals),
    unit: 'kJ',
    raw: kjVal,
  };

  if (showKcal && showKj) {
    return prefs.primary_energy_unit === 'kj' ? [kjPart, kcalPart] : [kcalPart, kjPart];
  }
  return showKj ? [kjPart] : [kcalPart];
}

export function formatMassString(
  kg: number,
  prefs: Pick<UnitPreferences, 'show_kg' | 'show_lbs' | 'primary_mass_unit'>,
  decimals = 1
): string {
  return getMassParts(kg, prefs, decimals)
    .map((p) => `${p.value} ${p.unit}`)
    .join(' · ');
}

export function formatEnergyString(
  kcal: number,
  prefs: Pick<UnitPreferences, 'show_kcal' | 'show_kj' | 'primary_energy_unit'>,
  decimals = 0
): string {
  return getEnergyParts(kcal, prefs, decimals)
    .map((p) => `${p.value} ${p.unit}`)
    .join(' · ');
}

export type WeightModeValue = 'mass' | 'plate';

export function normalizeWeightMode(raw: unknown): WeightModeValue {
  return raw === 'plate' ? 'plate' : 'mass';
}

export function normalizeExerciseWeightModes(
  raw: unknown
): Record<string, WeightModeValue> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, WeightModeValue> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (key && (val === 'mass' || val === 'plate')) {
      out[key] = val;
    }
  }
  return out;
}

export function resolveExerciseWeightMode(
  exerciseId: string | null | undefined,
  prefs: {
    weight_mode?: WeightModeValue | null;
    exercise_weight_modes?: Record<string, WeightModeValue> | null;
  }
): WeightModeValue {
  if (exerciseId && prefs.exercise_weight_modes) {
    const override = prefs.exercise_weight_modes[exerciseId];
    if (override === 'mass' || override === 'plate') {
      return override;
    }
  }
  return normalizeWeightMode(prefs.weight_mode);
}

export function isPlateSet(set: {
  weightMode?: WeightModeValue | null;
  weight_mode?: WeightModeValue | null;
}): boolean {
  return (set.weightMode ?? set.weight_mode) === 'plate';
}

export function formatPlateLevel(
  level: number,
  style: 'short' | 'long' = 'short'
): string {
  const safe = Number.isFinite(level) ? Math.max(0, level) : 0;
  const formatted = Number.isInteger(safe) ? String(safe) : formatNumber(safe, 1);
  return style === 'long' ? `Plate ${formatted}` : `#${formatted}`;
}

