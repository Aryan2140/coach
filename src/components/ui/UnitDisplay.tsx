'use client';

import React from 'react';
import { useOptionalPreferences } from '@/components/providers/PreferencesProvider';
import { getEnergyParts, getMassParts } from '@/lib/units';

const DEFAULT_UNIT_PREFERENCES = {
  show_kg: true,
  show_lbs: false,
  primary_mass_unit: 'kg' as const,
  show_kcal: true,
  show_kj: false,
  primary_energy_unit: 'kcal' as const,
};

interface UnitDisplayProps {
  type: 'mass' | 'energy';
  /** Base metric value: kg for mass, kcal for energy */
  value: number;
  decimals?: number;
  layout?: 'inline' | 'stacked';
  className?: string;
  primaryClassName?: string;
  secondaryClassName?: string;
  unitClassName?: string;
}

export function UnitDisplay({
  type,
  value,
  decimals,
  layout = 'inline',
  className = '',
  primaryClassName = 'text-ink font-semibold tabular-nums',
  secondaryClassName = 'text-muted font-medium tabular-nums text-[0.84em]',
  unitClassName = 'text-muted font-normal text-[0.82em] ml-0.5',
}: UnitDisplayProps) {
  const ctx = useOptionalPreferences();
  const preferences = ctx?.preferences ?? DEFAULT_UNIT_PREFERENCES;

  const parts =
    type === 'mass'
      ? getMassParts(value, preferences, decimals ?? 1)
      : getEnergyParts(value, preferences, decimals ?? 0);

  const hideSecondary = /\bhidden\b/.test(secondaryClassName);

  if (parts.length === 1 || hideSecondary) {
    const [first] = parts;
    return (
      <span className={`inline-flex items-baseline ${className}`}>
        <span className={primaryClassName}>
          {first.value}
          <span className={unitClassName}>{first.unit}</span>
        </span>
      </span>
    );
  }

  const [primary, secondary] = parts;

  if (layout === 'stacked') {
    return (
      <span className={`inline-flex flex-col leading-tight ${className}`}>
        <span className={primaryClassName}>
          {primary.value}
          <span className={unitClassName}>{primary.unit}</span>
        </span>
        <span className={secondaryClassName}>
          {secondary.value}
          <span className={unitClassName}>{secondary.unit}</span>
        </span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-baseline gap-1.5 flex-wrap ${className}`}>
      <span className={primaryClassName}>
        {primary.value}
        <span className={unitClassName}>{primary.unit}</span>
      </span>
      <span className="text-muted/40 text-[0.75em] select-none">/</span>
      <span className={secondaryClassName}>
        {secondary.value}
        <span className={unitClassName}>{secondary.unit}</span>
      </span>
    </span>
  );
}
