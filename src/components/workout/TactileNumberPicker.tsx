'use client';

import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Minus, Plus } from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { kgToLbs, lbsToKg } from '@/lib/units';

function FourPointSparkle({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 0C12.7 8.4 15.6 11.3 24 12C15.6 12.7 12.7 15.6 12 24C11.3 15.6 8.4 12.7 0 12C8.4 11.3 11.3 8.4 12 0Z" />
    </svg>
  );
}

interface TactileNumberPickerProps {
  mode: 'weight' | 'plate' | 'reps';
  /** Base metric value: kg when mode === 'weight', integer plate level when mode === 'plate', integer reps when mode === 'reps' */
  value: number;
  /** Step in base kg when mode === 'weight' */
  stepKg?: number;
  /** Highlights this picker in bright theme positive color with shiny 4-point sparkles moving upwards */
  isUpgraded?: boolean;
  headerRight?: React.ReactNode;
  onChange: (nextBaseValue: number) => void;
}

export function TactileNumberPicker({
  mode,
  value,
  stepKg = 2.5,
  isUpgraded = false,
  headerRight,
  onChange,
}: TactileNumberPickerProps) {
  const { preferences } = usePreferences();

  const isWeight = mode === 'weight';
  const isPlate = mode === 'plate';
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
    if (isPlate) {
      for (let p = 0; p <= 40; p++) list.push(p);
      if (!list.includes(currentDisplayVal)) {
        list.push(currentDisplayVal);
        list.sort((a, b) => a - b);
      }
    } else if (!isWeight) {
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
  }, [currentDisplayVal, isPlate, isWeight, primaryUnit]);

  const commitDisplayVal = useCallback(
    (nextDisplay: number): number => {
      const clamped = Math.max(0, nextDisplay);
      if (!isWeight) {
        const rounded = Math.round(clamped);
        onChange(rounded);
        return rounded;
      }
      const roundedDisplay = Math.round(clamped * 100) / 100;
      const baseKg = primaryUnit === 'lbs' ? lbsToKg(roundedDisplay) : roundedDisplay;
      onChange(Number(baseKg.toFixed(3)));
      return roundedDisplay;
    },
    [isWeight, onChange, primaryUnit]
  );

  const displayValRef = useRef(currentDisplayVal);
  useEffect(() => {
    displayValRef.current = currentDisplayVal;
  }, [currentDisplayVal]);

  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerActiveRef = useRef(false);

  const stopHold = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  useEffect(() => stopHold, [stopHold]);

  const startHold = (direction: -1 | 1, e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    stopHold();
    pointerActiveRef.current = true;

    const first = commitDisplayVal(displayValRef.current + direction * displayStep);
    displayValRef.current = first;

    let ticks = 0;
    const scheduleNext = () => {
      const delay = ticks < 4 ? 150 : ticks < 10 ? 90 : 55;
      holdTimerRef.current = setTimeout(() => {
        ticks += 1;
        const stepMultiplier = isWeight && ticks >= 10 ? 2 : 1;
        const nextVal = commitDisplayVal(
          displayValRef.current + direction * displayStep * stepMultiplier
        );
        displayValRef.current = nextVal;
        scheduleNext();
      }, delay);
    };

    holdTimerRef.current = setTimeout(scheduleNext, 360);
  };

  const handleStepClick = (direction: -1 | 1) => {
    if (pointerActiveRef.current) {
      pointerActiveRef.current = false;
      return;
    }
    const nextVal = commitDisplayVal(displayValRef.current + direction * displayStep);
    displayValRef.current = nextVal;
  };

  const upgradedBoxStyle: React.CSSProperties | undefined = isUpgraded
    ? {
        backgroundColor: 'color-mix(in srgb, var(--accent-lime) 14%, var(--bg-surface))',
        borderColor: 'color-mix(in srgb, var(--accent-lime) 62%, transparent)',
        boxShadow:
          '0 0 0 1px color-mix(in srgb, var(--accent-lime) 20%, transparent), 0 8px 22px -8px color-mix(in srgb, var(--accent-lime) 42%, transparent)',
      }
    : undefined;

  const upgradedValueBoxStyle: React.CSSProperties | undefined = isUpgraded
    ? {
        backgroundColor: 'color-mix(in srgb, var(--accent-lime) 12%, var(--bg-elevated))',
        borderColor: 'color-mix(in srgb, var(--accent-lime) 48%, transparent)',
      }
    : undefined;

  return (
    <div
      data-upgraded={isUpgraded ? 'true' : undefined}
      style={upgradedBoxStyle}
      className="rounded-2xl bg-surface border border-line p-3 landscape:p-2 flex flex-col justify-between transition-colors"
    >
      <div className="flex items-center justify-between px-0.5 mb-2 min-h-[24px]">
        <span
          className={`text-[12px] ${
            isUpgraded ? 'font-semibold text-positive' : 'font-medium text-muted'
          }`}
        >
          {isPlate ? 'Plate #' : isWeight ? `Weight (${primaryUnit})` : 'Reps'}
        </span>
        {headerRight}
      </div>

      <div className="flex items-center justify-between gap-2.5">
        <button
          type="button"
          onPointerDown={(e) => startHold(-1, e)}
          onPointerUp={stopHold}
          onPointerCancel={stopHold}
          onPointerLeave={stopHold}
          onBlur={stopHold}
          onClick={() => handleStepClick(-1)}
          aria-label={isPlate ? 'Decrease plate number' : isWeight ? 'Decrease weight' : 'Decrease reps'}
          className="w-12 h-12 min-w-12 min-h-12 landscape:h-11 rounded-xl bg-elevated border border-line-strong flex items-center justify-center text-ink active:scale-95 transition-transform shrink-0 select-none touch-manipulation"
        >
          <Minus className="w-5 h-5" />
        </button>

        {/* Scroll-Wheel / Dropdown Value Trigger */}
        <div
          style={upgradedValueBoxStyle}
          className="relative flex-1 h-12 landscape:h-11 rounded-xl bg-elevated border border-line flex items-center justify-center overflow-hidden"
        >
          {isUpgraded && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              <FourPointSparkle className="w-2.5 h-2.5 text-positive absolute left-[6%] -bottom-1 animate-sparkle-up-1" />
              <FourPointSparkle className="w-2 h-2 text-positive/90 absolute left-[15%] -bottom-1 animate-sparkle-up-7" />
              <FourPointSparkle className="w-3 h-3 text-positive absolute left-[24%] -bottom-1 animate-sparkle-up-4" />
              <FourPointSparkle className="w-2 h-2 text-positive/85 absolute left-[34%] -bottom-1 animate-sparkle-up-3" />
              <FourPointSparkle className="w-2.5 h-2.5 text-positive/95 absolute left-[45%] -bottom-1 animate-sparkle-up-9" />
              <FourPointSparkle className="w-2 h-2 text-positive/85 absolute left-[56%] -bottom-1 animate-sparkle-up-5" />
              <FourPointSparkle className="w-3 h-3 text-positive absolute left-[67%] -bottom-1 animate-sparkle-up-8" />
              <FourPointSparkle className="w-2 h-2 text-positive/90 absolute left-[77%] -bottom-1 animate-sparkle-up-2" />
              <FourPointSparkle className="w-2.5 h-2.5 text-positive absolute left-[86%] -bottom-1 animate-sparkle-up-6" />
              <FourPointSparkle className="w-2 h-2 text-positive/95 absolute left-[93%] -bottom-1 animate-sparkle-up-10" />
            </div>
          )}

          <div className="pointer-events-none relative z-10 flex items-baseline gap-1.5">
            <span
              className={`text-[24px] landscape:text-[20px] tabular-nums ${
                isUpgraded ? 'font-bold text-positive' : 'font-semibold text-ink'
              }`}
            >
              {currentDisplayVal}
            </span>
            <span
              className={`text-[12px] font-medium ${
                isUpgraded ? 'text-positive/85' : 'text-muted'
              }`}
            >
              {isPlate ? 'plate' : isWeight ? primaryUnit : 'reps'}
            </span>
          </div>

          <select
            aria-label={isPlate ? 'Select plate number' : isWeight ? 'Select weight' : 'Select reps'}
            value={currentDisplayVal}
            onChange={(e) => {
              const nextVal = commitDisplayVal(Number(e.target.value));
              displayValRef.current = nextVal;
            }}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
          >
            {options.map((opt) => (
              <option key={opt} value={opt}>
                {isPlate ? `Plate ${opt}` : isWeight ? `${opt} ${primaryUnit}` : `${opt} reps`}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onPointerDown={(e) => startHold(1, e)}
          onPointerUp={stopHold}
          onPointerCancel={stopHold}
          onPointerLeave={stopHold}
          onBlur={stopHold}
          onClick={() => handleStepClick(1)}
          aria-label={isPlate ? 'Increase plate number' : isWeight ? 'Increase weight' : 'Increase reps'}
          className="w-12 h-12 min-w-12 min-h-12 landscape:h-11 rounded-xl bg-elevated border border-line-strong flex items-center justify-center text-ink active:scale-95 transition-transform shrink-0 select-none touch-manipulation"
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
