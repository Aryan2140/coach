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
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-semibold text-ink">
          Logged Today
        </h2>
        <span className="text-[12px] text-muted tabular-nums">
          {todayLogs.length}
        </span>
      </div>

      {todayLogs.length === 0 ? (
        <p className="text-[12px] text-muted py-2">
          No entries logged today.
        </p>
      ) : (
        <div className="divide-y divide-line border-t border-line">
          {todayLogs.map((item) => (
            <div
              key={item.id}
              className="py-2.5 first:pt-2.5 last:pb-0 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-[13px] font-medium text-ink truncate">
                  {item.label}
                </div>
                <div className="text-[12px] text-muted tabular-nums">
                  P {Math.round(item.protein_g)}g · C {Math.round(item.carbs_g)}g · F{' '}
                  {Math.round(item.fat_g)}g{item.is_estimated ? ' · Est' : ''}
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
                  className="w-9 h-9 rounded-lg bg-control border border-line flex items-center justify-center text-muted hover:text-ink hover:border-line-strong transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
