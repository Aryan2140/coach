'use client';

import React, { useMemo } from 'react';
import { Minus, Plus } from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { kgToLbs, lbsToKg } from '@/lib/units';

interface TactileNumberPickerProps {
  mode: 'weight' | 'reps';
  /** Base metric value: kg when mode === 'weight', integer reps when mode === 'reps' */
  value: number;
  /** Step in base kg when mode === 'weight' */
  stepKg?: number;
  onChange: (nextBaseValue: number) => void;
}

export function TactileNumberPicker({
  mode,
  value,
  stepKg = 2.5,
  onChange,
}: TactileNumberPickerProps) {
  const { preferences } = usePreferences();

  const isWeight = mode === 'weight';
  const primaryUnit = preferences.primary_mass_unit;

  const displayStep = useMemo(() => {
    if (!isWeight) return 1;
    if (primaryUnit === 'lbs') {
      const approx = kgToLbs(stepKg);
      return Math.max(0.5, Math.round(approx * 2) / 2);
    }
    return Math.max(0.25, Math.round(stepKg * 4) / 4);
  }, [isWeight, primaryUnit, stepKg]);

  const currentDisplayVal = useMemo(() => {
    if (!isWeight) return Math.max(0, Math.round(value));
    const raw = primaryUnit === 'lbs' ? kgToLbs(value) : value;
    return Math.round(raw * 4) / 4;
  }, [isWeight, primaryUnit, value]);

  const options = useMemo(() => {
    const list: number[] = [];
    if (!isWeight) {
      for (let r = 0; r <= 40; r++) list.push(r);
    } else {
      const maxDisplay = primaryUnit === 'lbs' ? 660 : 300;
      const step = primaryUnit === 'lbs' ? 2.5 : 1.25;
      for (let v = 0; v <= maxDisplay; v = Math.round((v + step) * 100) / 100) {
        list.push(v);
      }
      if (!list.includes(currentDisplayVal)) {
        list.push(currentDisplayVal);
        list.sort((a, b) => a - b);
      }
    }
    return list;
  }, [currentDisplayVal, isWeight, primaryUnit]);

  const commitDisplayVal = (nextDisplay: number) => {
    const clamped = Math.max(0, nextDisplay);
    if (!isWeight) {
      onChange(Math.round(clamped));
      return;
    }
    const baseKg = primaryUnit === 'lbs' ? lbsToKg(clamped) : clamped;
    onChange(Number(baseKg.toFixed(3)));
  };

  return (
    <div className="rounded-2xl bg-[#141418] border border-white/[0.08] p-2.5 landscape:p-2 flex flex-col justify-between">
      <div className="flex items-center justify-between px-1 mb-1">
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#8E8E98]">
          {isWeight ? `Weight (${primaryUnit})` : 'Reps Achieved'}
        </span>
        {isWeight && preferences.show_kg && preferences.show_lbs && (
          <UnitDisplay type="mass" value={value} className="text-[10px]" />
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => commitDisplayVal(currentDisplayVal - displayStep)}
          aria-label={isWeight ? 'Decrease weight' : 'Decrease reps'}
          className="w-11 h-11 landscape:w-9 landscape:h-9 rounded-xl bg-[#0A0A0C] border border-white/[0.09] flex items-center justify-center text-[#F5F5F7] active:scale-95 transition-transform shrink-0"
        >
          <Minus className="w-4 h-4" />
        </button>

        {/* Tactile Scroll-Wheel / Native Dropdown Trigger */}
        <div className="relative flex-1 h-11 landscape:h-9 rounded-xl bg-[#0A0A0C] border border-white/[0.08] flex items-center justify-center overflow-hidden">
          <div className="pointer-events-none flex items-baseline gap-1">
            <span className="text-[22px] landscape:text-[18px] font-mono font-semibold text-[#F5F5F7] tabular-nums">
              {currentDisplayVal}
            </span>
            <span className="text-[11px] font-mono text-[#8E8E98]">
              {isWeight ? primaryUnit : 'reps'}
            </span>
          </div>

          <select
            aria-label={isWeight ? 'Select weight' : 'Select reps'}
            value={currentDisplayVal}
            onChange={(e) => commitDisplayVal(Number(e.target.value))}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          >
            {options.map((opt) => (
              <option key={opt} value={opt}>
                {isWeight ? `${opt} ${primaryUnit}` : `${opt} reps`}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => commitDisplayVal(currentDisplayVal + displayStep)}
          aria-label={isWeight ? 'Increase weight' : 'Increase reps'}
          className="w-11 h-11 landscape:w-9 landscape:h-9 rounded-xl bg-[#0A0A0C] border border-white/[0.09] flex items-center justify-center text-[#F5F5F7] active:scale-95 transition-transform shrink-0"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
