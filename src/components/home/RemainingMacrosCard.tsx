'use client';

import React from 'react';
import Link from 'next/link';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import type { RemainingMacrosResult } from '@/lib/nutrition';

export function RemainingMacrosCard({
  remaining,
}: {
  remaining: RemainingMacrosResult;
}) {
  return (
    <section
      data-testid="widget-remaining-macros"
      className="mt-3 rounded-2xl bg-surface border border-line p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-ink">
          Remaining Today
        </h2>
        <Link
          href="/nutrition"
          className="text-[12px] font-medium text-muted hover:text-ink transition-colors"
        >
          Full Log
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-line">
        <div className="pt-2">
          <div className="text-[11px] font-medium text-muted">Energy</div>
          <div className="mt-0.5 tabular-nums">
            {remaining.energy_kcal >= 0 ? (
              <UnitDisplay
                type="energy"
                value={remaining.energy_kcal}
                primaryClassName="text-[15px] font-semibold text-ink tabular-nums"
              />
            ) : (
              <span className="text-[14px] font-semibold text-danger tabular-nums">
                +<UnitDisplay type="energy" value={Math.abs(remaining.energy_kcal)} /> over
              </span>
            )}
          </div>
        </div>

        {[
          { label: 'Protein', rem: remaining.protein_g, color: 'var(--tone-slate)' },
          { label: 'Carbs', rem: remaining.carbs_g, color: 'var(--tone-ochre)' },
          { label: 'Fat', rem: remaining.fat_g, color: 'var(--tone-terracotta)' },
        ].map((m) => (
          <div key={m.label} className="pt-2">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: m.color }}
              />
              <span>{m.label}</span>
            </div>
            <div
              className={`text-[15px] font-semibold mt-0.5 tabular-nums ${
                m.rem >= 0 ? 'text-ink' : 'text-danger'
              }`}
            >
              {m.rem >= 0
                ? `${Math.round(m.rem)}g left`
                : `+${Math.round(Math.abs(m.rem))}g over`}
            </div>
          </div>
        ))}
      </div>

      {remaining.custom.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-line">
          {remaining.custom.map((c) => (
            <div
              key={c.key}
              className="flex items-center justify-between gap-2 text-[12px]"
            >
              <span className="text-muted truncate">{c.label}</span>
              <span
                className={`font-semibold tabular-nums shrink-0 ${
                  c.remaining >= 0 ? 'text-ink' : 'text-danger'
                }`}
              >
                {c.remaining >= 0
                  ? `${Math.round(c.remaining)}${c.unit}`
                  : `+${Math.round(Math.abs(c.remaining))}${c.unit}`}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
