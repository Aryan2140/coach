'use client';

import React, { useState } from 'react';
import { motion, type PanInfo } from 'framer-motion';
import { Check, ChevronRight, RotateCcw } from 'lucide-react';

const SWIPE_THRESHOLD = 68;

export function SwipeMealDemo() {
  const [logged, setLogged] = useState(false);

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x >= SWIPE_THRESHOLD) {
      setLogged(true);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-muted">
          Swipe right to log a meal
        </span>
        {logged && (
          <button
            type="button"
            onClick={() => setLogged(false)}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-muted hover:text-ink transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded px-1"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>Undo</span>
          </button>
        )}
      </div>

      <div className="relative rounded-2xl border border-line bg-accent-tint overflow-hidden select-none">
        {/* Reveal track behind draggable card */}
        <div
          aria-hidden="true"
          className="absolute inset-0 px-4 flex items-center gap-2 text-accent text-[13px] font-semibold"
        >
          <Check className="w-4 h-4 stroke-[2.5]" />
          <span>Log meal</span>
        </div>

        <motion.div
          drag={logged ? false : 'x'}
          dragConstraints={{ left: 0, right: 112 }}
          dragElastic={0.08}
          dragSnapToOrigin
          onDragEnd={handleDragEnd}
          animate={{ x: 0 }}
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          className={`relative rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 transition-colors ${
            logged
              ? 'bg-surface'
              : 'bg-surface cursor-grab active:cursor-grabbing'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[14px] font-semibold text-ink truncate">
                Chicken &amp; Rice
              </span>
              {logged && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-accent-tint text-accent text-[11px] font-semibold shrink-0">
                  <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                  <span>Logged</span>
                </span>
              )}
            </div>
            <div className="mt-0.5 text-[12px] text-muted tabular-nums">
              640 kcal · 54g P · 72g C · 12g F
            </div>
          </div>

          {logged ? (
            <div className="text-right shrink-0 tabular-nums">
              <div className="text-[12px] font-semibold text-accent">+54g P</div>
              <div className="text-[11px] text-muted">Added today</div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setLogged(true)}
              aria-label="Log Chicken and Rice meal"
              className="h-9 px-3 rounded-xl bg-control border border-line text-[12px] font-semibold text-ink inline-flex items-center gap-1 shrink-0 hover:border-line-strong active:scale-[0.97] transition-[border-color,transform] touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span>Swipe</span>
              <ChevronRight className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
            </button>
          )}
        </motion.div>
      </div>
    </div>
  );
}
