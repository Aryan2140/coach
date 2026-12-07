'use client';

import React from 'react';
import { NumericInput } from '@/components/ui/NumericInput';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import type { CustomNutrientDefinition } from '@/types/database';

interface MacroInputsGridProps {
  primaryEnergyUnit: 'kcal' | 'kj';
  energy: number;
  onEnergyChange: (val: number) => void;
  energyCommit?: (val: number) => void;
  protein: number;
  onProteinChange: (val: number) => void;
  proteinCommit?: (val: number) => void;
  carbs: number;
  onCarbsChange: (val: number) => void;
  carbsCommit?: (val: number) => void;
  fat: number;
  onFatChange: (val: number) => void;
  fatCommit?: (val: number) => void;
  customNutrients?: CustomNutrientDefinition[];
  microValues?: Record<string, number>;
  onMicroChange?: (key: string, val: number) => void;
  useCustomTargetsFallback?: boolean;
  cardClassName?: string;
  columnsClassName?: string;
  ariaLabelPrefix?: string;
  idPrefix?: string;
  energyMax?: number;
  energyInteger?: boolean;
  energyPreviewKcal?: number;
  liveUpdate?: boolean;
}

export function MacroInputsGrid({
  primaryEnergyUnit,
  energy,
  onEnergyChange,
  energyCommit,
  protein,
  onProteinChange,
  proteinCommit,
  carbs,
  onCarbsChange,
  carbsCommit,
  fat,
  onFatChange,
  fatCommit,
  customNutrients = [],
  microValues = {},
  onMicroChange,
  useCustomTargetsFallback = false,
  cardClassName = 'bg-elevated',
  columnsClassName = 'grid-cols-2',
  ariaLabelPrefix = 'Macro',
  idPrefix,
  energyMax = 50000,
  energyInteger = true,
  energyPreviewKcal,
  liveUpdate = true,
}: MacroInputsGridProps) {
  return (
    <div className="space-y-2.5">
      <div className={`grid ${columnsClassName} gap-2`}>
        <div className={`rounded-xl ${cardClassName} border border-line p-2.5`}>
          <div className="flex items-center justify-between gap-1 mb-0.5">
            <label
              htmlFor={idPrefix ? `${idPrefix}-energy` : undefined}
              className="text-[11px] font-medium text-muted"
            >
              Energy ({primaryEnergyUnit === 'kj' ? 'kJ' : 'kcal'})
            </label>
            {energyPreviewKcal !== undefined && (
              <UnitDisplay type="energy" value={energyPreviewKcal} className="text-[11px]" />
            )}
          </div>
          <NumericInput
            id={idPrefix ? `${idPrefix}-energy` : undefined}
            integer={energyInteger}
            decimals={energyInteger ? undefined : 1}
            min={0}
            max={energyMax}
            value={energy}
            fallback={energy}
            aria-label={`${ariaLabelPrefix} energy`}
            onLiveChange={liveUpdate ? onEnergyChange : undefined}
            onCommit={energyCommit ?? onEnergyChange}
            className="w-full min-h-[30px] bg-transparent text-[16px] font-semibold text-ink focus:outline-none tabular-nums"
          />
        </div>

        <div className={`rounded-xl ${cardClassName} border border-line p-2.5`}>
          <label
            htmlFor={idPrefix ? `${idPrefix}-protein` : undefined}
            className="block text-[11px] font-medium mb-0.5"
            style={{ color: 'var(--tone-slate)' }}
          >
            Protein (g)
          </label>
          <NumericInput
            id={idPrefix ? `${idPrefix}-protein` : undefined}
            min={0}
            max={2000}
            decimals={1}
            value={protein}
            fallback={protein}
            aria-label={`${ariaLabelPrefix} protein`}
            onLiveChange={liveUpdate ? onProteinChange : undefined}
            onCommit={proteinCommit ?? onProteinChange}
            className="w-full min-h-[30px] bg-transparent text-[16px] font-semibold text-ink focus:outline-none tabular-nums"
          />
        </div>

        <div className={`rounded-xl ${cardClassName} border border-line p-2.5`}>
          <label
            htmlFor={idPrefix ? `${idPrefix}-carbs` : undefined}
            className="block text-[11px] font-medium mb-0.5"
            style={{ color: 'var(--tone-ochre)' }}
          >
            Carbs (g)
          </label>
          <NumericInput
            id={idPrefix ? `${idPrefix}-carbs` : undefined}
            min={0}
            max={3000}
            decimals={1}
            value={carbs}
            fallback={carbs}
            aria-label={`${ariaLabelPrefix} carbs`}
            onLiveChange={liveUpdate ? onCarbsChange : undefined}
            onCommit={carbsCommit ?? onCarbsChange}
            className="w-full min-h-[30px] bg-transparent text-[16px] font-semibold text-ink focus:outline-none tabular-nums"
          />
        </div>

        <div className={`rounded-xl ${cardClassName} border border-line p-2.5`}>
          <label
            htmlFor={idPrefix ? `${idPrefix}-fat` : undefined}
            className="block text-[11px] font-medium mb-0.5"
            style={{ color: 'var(--tone-terracotta)' }}
          >
            Fat (g)
          </label>
          <NumericInput
            id={idPrefix ? `${idPrefix}-fat` : undefined}
            min={0}
            max={1000}
            decimals={1}
            value={fat}
            fallback={fat}
            aria-label={`${ariaLabelPrefix} fat`}
            onLiveChange={liveUpdate ? onFatChange : undefined}
            onCommit={fatCommit ?? onFatChange}
            className="w-full min-h-[30px] bg-transparent text-[16px] font-semibold text-ink focus:outline-none tabular-nums"
          />
        </div>
      </div>

      {customNutrients.length > 0 && onMicroChange && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {customNutrients.map((def) => {
            const val =
              microValues[def.key] ?? (useCustomTargetsFallback ? def.target : 0);
            return (
              <div
                key={def.key}
                className={`rounded-xl ${cardClassName} border border-line p-2.5`}
              >
                <label className="block text-[11px] font-medium text-muted mb-0.5">
                  {def.label} ({def.unit})
                </label>
                <NumericInput
                  min={0}
                  max={10000}
                  decimals={1}
                  value={val}
                  fallback={val}
                  placeholder="0"
                  aria-label={`${ariaLabelPrefix} ${def.label}`}
                  onLiveChange={
                    liveUpdate ? (v) => onMicroChange(def.key, v) : undefined
                  }
                  onCommit={(v) => onMicroChange(def.key, v)}
                  className="w-full min-h-[28px] bg-transparent text-[15px] font-semibold text-ink focus:outline-none tabular-nums"
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
