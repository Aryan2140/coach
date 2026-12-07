'use client';

import React from 'react';
import { Edit3 } from 'lucide-react';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import type { NutritionLog } from '@/types/database';

export function TodayNutritionLogsCard({
  todayLogs,
  onEditLog,
}: {
  todayLogs: NutritionLog[];
  onEditLog: (log: NutritionLog) => void;
}) {
  return (
    <section className="rounded-2xl bg-surface border border-line p-4 space-y-2.5">
      <span className="block text-[13px] font-semibold text-muted">
        Logged Today ({todayLogs.length})
      </span>

      {todayLogs.length === 0 ? (
        <div className="rounded-xl bg-canvas border border-dashed border-line-strong p-3.5 text-[12px] text-muted text-center">
          No entries logged today.
        </div>
      ) : (
        <div className="space-y-2">
          {todayLogs.map((item) => (
            <div
              key={item.id}
              className="rounded-xl bg-canvas border border-line px-3.5 py-2.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-ink truncate">
                  {item.label}
                </div>
                <div className="text-[12px] text-muted tabular-nums">
                  P {Math.round(item.protein_g)}g · C {Math.round(item.carbs_g)}g · F{' '}
                  {Math.round(item.fat_g)}g{item.is_estimated ? ' · EST' : ''}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <UnitDisplay
                  type="energy"
                  value={Number(item.energy_kcal)}
                  className="text-[12px]"
                />
                <button
                  type="button"
                  onClick={() => onEditLog(item)}
                  aria-label={`Edit ${item.label}`}
                  className="w-12 h-12 rounded-xl bg-surface border border-line flex items-center justify-center text-muted hover:text-accent transition-transform active:scale-95"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
