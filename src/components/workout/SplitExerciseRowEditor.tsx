'use client';

import React, { useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  GripVertical,
  Trash2,
} from 'lucide-react';
import { NumericInput } from '@/components/ui/NumericInput';
import { OverflowMenu, type OverflowMenuItem } from '@/components/ui/OverflowMenu';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import type { SplitExerciseDraft } from '@/lib/splitMutations';
import { lbsToKg } from '@/lib/units';
import { displayWeightStep } from '@/lib/workoutHelpers';
import type { Exercise } from '@/types/database';

export interface DraftWithKey extends SplitExerciseDraft {
  localKey: string;
}

export function SplitExerciseRowEditor({
  item,
  exercise,
  index,
  total,
  sessionMode,
  primaryMassUnit,
  onMove,
  onChange,
  onRemove,
}: {
  item: DraftWithKey;
  exercise: Exercise | undefined;
  index: number;
  total: number;
  sessionMode: 'regular' | 'short';
  primaryMassUnit: 'kg' | 'lbs';
  onMove: (index: number, delta: -1 | 1) => void;
  onChange: (localKey: string, patch: Partial<DraftWithKey>) => void;
  onRemove: (item: DraftWithKey) => void;
}) {
  const dragControls = useDragControls();
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const displayStep = displayWeightStep(item.weight_step_kg, primaryMassUnit);
  const shortSetsValue = item.short_target_sets ?? Math.max(1, item.target_sets - 1);

  const menuItems: OverflowMenuItem[] = [
    ...(index > 0
      ? [
          {
            id: 'move-up',
            label: 'Move Up',
            icon: <ArrowUp className="w-4 h-4" />,
            onSelect: () => onMove(index, -1),
          },
        ]
      : []),
    ...(index < total - 1
      ? [
          {
            id: 'move-down',
            label: 'Move Down',
            icon: <ArrowDown className="w-4 h-4" />,
            onSelect: () => onMove(index, 1),
          },
        ]
      : []),
    {
      id: 'archive',
      label: item.is_active ? 'Archive' : 'Restore',
      icon: <Archive className="w-4 h-4" />,
      tone: item.is_active ? 'default' : 'accent',
      onSelect: () => onChange(item.localKey, { is_active: !item.is_active }),
    },
    {
      id: 'remove',
      label: 'Remove',
      icon: <Trash2 className="w-4 h-4" />,
      tone: 'danger',
      onSelect: () => onRemove(item),
    },
  ];

  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={dragControls}
      className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
        item.is_active
          ? 'bg-elevated border-line'
          : 'bg-elevated/55 border-line/60 opacity-65'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onPointerDown={(e) => dragControls.start(e)}
            aria-label={`Reorder ${exercise?.name ?? 'exercise'}`}
            className="touch-none w-12 h-12 -ml-2 rounded-lg flex items-center justify-center text-muted hover:text-ink cursor-grab active:cursor-grabbing shrink-0"
          >
            <GripVertical className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="text-[14px] font-medium text-ink truncate">
              {exercise?.name ?? 'Exercise'}
            </div>
            <div className="text-[11px] text-muted flex items-center gap-1.5">
              <span>{exercise?.primary_muscle}</span>
              <span>·</span>
              <span>{exercise?.equipment}</span>
              {!item.is_active && (
                <span className="text-danger font-medium">· Archived</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setAdvancedOpen((p) => !p)}
            aria-expanded={advancedOpen}
            aria-label="Toggle step and rest timer"
            className={`min-h-12 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 ${
              advancedOpen
                ? 'bg-surface border-accent/45 text-accent'
                : 'bg-surface border-line text-muted hover:text-ink'
            }`}
          >
            <span>Step</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${advancedOpen ? 'rotate-180' : ''}`}
            />
          </button>

          <OverflowMenu
            ariaLabel={`Actions for ${exercise?.name ?? 'exercise'}`}
            items={menuItems}
          />
        </div>
      </div>

      {sessionMode === 'regular' ? (
        <div className="grid grid-cols-3 gap-2 pt-0.5">
          <div className="rounded-lg bg-surface border border-line px-2.5 py-2">
            <label className="block text-[11px] text-muted">Sets</label>
            <NumericInput
              integer
              min={1}
              max={20}
              value={item.target_sets}
              fallback={item.target_sets}
              aria-label="Target sets"
              onLiveChange={(val) => onChange(item.localKey, { target_sets: val })}
              onCommit={(val) => onChange(item.localKey, { target_sets: val })}
              className="w-full bg-transparent text-[14px] font-semibold text-ink focus:outline-none tabular-nums"
            />
          </div>

          <div className="rounded-lg bg-surface border border-line px-2.5 py-2">
            <label className="block text-[11px] text-muted">Rep Min</label>
            <NumericInput
              integer
              min={1}
              max={50}
              value={item.rep_min}
              fallback={item.rep_min}
              aria-label="Rep min"
              onLiveChange={(min) => onChange(item.localKey, { rep_min: min })}
              onCommit={(min) =>
                onChange(item.localKey, {
                  rep_min: min,
                  rep_max: Math.max(min, item.rep_max),
                })
              }
              className="w-full bg-transparent text-[14px] font-semibold text-ink focus:outline-none tabular-nums"
            />
          </div>

          <div className="rounded-lg bg-surface border border-line px-2.5 py-2">
            <label className="block text-[11px] text-muted">Rep Max</label>
            <NumericInput
              integer
              min={item.rep_min}
              max={60}
              value={item.rep_max}
              fallback={item.rep_max}
              aria-label="Rep max"
              onLiveChange={(maxVal) => onChange(item.localKey, { rep_max: maxVal })}
              onCommit={(maxVal) =>
                onChange(item.localKey, {
                  rep_max: Math.max(item.rep_min, maxVal),
                })
              }
              className="w-full bg-transparent text-[14px] font-semibold text-ink focus:outline-none tabular-nums"
            />
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-surface border border-line px-3 py-2">
          <button
            type="button"
            aria-pressed={item.include_in_short}
            onClick={() =>
              onChange(item.localKey, { include_in_short: !item.include_in_short })
            }
            className={`px-3 min-h-12 rounded-lg text-[12px] font-medium border transition-colors ${
              item.include_in_short
                ? 'bg-accent-tint border-accent/45 text-accent'
                : 'bg-elevated border-line text-muted'
            }`}
          >
            {item.include_in_short ? 'Included' : 'Skipped'}
          </button>

          {item.include_in_short && (
            <div className="flex items-center gap-2">
              <span className="text-[12px] text-muted">Short Sets</span>
              <NumericInput
                integer
                min={1}
                max={20}
                value={shortSetsValue}
                fallback={shortSetsValue}
                aria-label="Short session sets"
                onLiveChange={(val) => onChange(item.localKey, { short_target_sets: val })}
                onCommit={(val) => onChange(item.localKey, { short_target_sets: val })}
                className="w-14 h-12 px-2 rounded-lg bg-elevated border border-line text-center text-[14px] font-semibold text-ink focus:outline-none tabular-nums"
              />
              <span className="text-[11px] text-muted tabular-nums">
                (Reg {item.target_sets})
              </span>
            </div>
          )}
        </div>
      )}

      {advancedOpen && (
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div className="rounded-lg bg-surface border border-line px-2.5 py-2">
            <label className="block text-[11px] text-accent">
              Step ({primaryMassUnit})
            </label>
            <NumericInput
              min={0.25}
              max={100}
              decimals={2}
              value={displayStep}
              fallback={displayStep}
              aria-label="Weight step"
              onCommit={(raw) => {
                const kg = primaryMassUnit === 'lbs' ? lbsToKg(raw) : raw;
                onChange(item.localKey, { weight_step_kg: Number(kg.toFixed(3)) });
              }}
              className="w-full bg-transparent text-[14px] font-semibold text-ink focus:outline-none tabular-nums"
            />
          </div>

          <div className="rounded-lg bg-surface border border-line px-2.5 py-2">
            <label className="block text-[11px] text-muted">
              Rest (sec)
            </label>
            <NumericInput
              integer
              min={0}
              max={600}
              value={item.rest_seconds}
              fallback={item.rest_seconds}
              aria-label="Rest timer seconds"
              onLiveChange={(val) => onChange(item.localKey, { rest_seconds: val })}
              onCommit={(val) => onChange(item.localKey, { rest_seconds: val })}
              className="w-full bg-transparent text-[14px] font-semibold text-ink focus:outline-none tabular-nums"
            />
          </div>
        </div>
      )}

      {sessionMode === 'regular' && (
        <div className="flex items-center justify-between text-[11px] text-muted px-0.5 tabular-nums">
          <span>
            {item.target_sets} × {item.rep_min}-{item.rep_max} · {item.rest_seconds}s rest
          </span>
          <span>
            +<UnitDisplay type="mass" value={item.weight_step_kg} className="text-[11px]" />
          </span>
        </div>
      )}
    </Reorder.Item>
  );
}
