'use client';

import React from 'react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { getEnergyParts, getMassParts } from '@/lib/units';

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
  primaryClassName = 'text-[#F5F5F7] font-mono font-semibold tabular-nums',
  secondaryClassName = 'text-[#8E8E98] font-mono font-medium tabular-nums text-[0.82em]',
  unitClassName = 'text-[#8E8E98] font-sans font-normal text-[0.78em] ml-0.5',
}: UnitDisplayProps) {
  const { preferences } = usePreferences();

  const parts =
    type === 'mass'
      ? getMassParts(value, preferences, decimals ?? 1)
      : getEnergyParts(value, preferences, decimals ?? 0);

  if (parts.length === 1) {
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
      <span className="text-white/20 text-[0.75em] select-none">/</span>
      <span className={secondaryClassName}>
        {secondary.value}
        <span className={unitClassName}>{secondary.unit}</span>
      </span>
    </span>
  );
}
