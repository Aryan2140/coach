'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ChevronUp,
  History,
  Layers,
  Repeat,
} from 'lucide-react';

export function WorkoutSlideControls({
  canGoBack,
  safeExerciseIdx,
  queueLength,
  loggedCount,
  isSwitchedExercise = false,
  onPrev,
  onNext,
  onOpenSwitch,
  onOpenSwitchSplit,
  onOpenLogged,
  onOpenLibrary,
  onOpenUnscheduled,
}: {
  canGoBack: boolean;
  safeExerciseIdx: number;
  queueLength: number;
  loggedCount: number;
  isSwitchedExercise?: boolean;
  onPrev: () => void;
  onNext: () => void;
  onOpenSwitch: () => void;
  onOpenSwitchSplit?: () => void;
  onOpenLogged: () => void;
  onOpenLibrary: () => void;
  onOpenUnscheduled?: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  return (
    <div className="shrink-0 flex flex-col gap-2">
      {/* Lower-thumb navigation controls: understated left back arrow, enlarged lower-right primary arrow */}
      <div className="flex items-center justify-between px-2">
        <button
          type="button"
          data-testid="prev-set-btn"
          onClick={onPrev}
          disabled={!canGoBack}
          aria-label="Previous set"
          className="w-12 h-12 min-w-12 min-h-12 rounded-full bg-surface border border-line flex items-center justify-center text-muted hover:text-ink disabled:opacity-30 active:scale-95 transition-transform"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <button
          type="button"
          data-testid="next-set-btn"
          onClick={onNext}
          aria-label="Log set and continue"
          className="w-[72px] h-[72px] mr-1 rounded-full bg-accent text-on-accent flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.18)] active:scale-95 transition-transform"
        >
          <ArrowRight className="w-7 h-7" strokeWidth={2.4} />
        </button>
      </div>

      {/* Single consolidated upward exercise menu pill */}
      <div ref={menuRef} className="relative flex justify-center">
        <button
          type="button"
          aria-label="Exercise menu"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="min-h-12 h-12 px-5 rounded-full bg-surface border border-line-strong text-[13px] font-medium text-ink tabular-nums inline-flex items-center gap-2 hover:border-accent/50 transition-colors"
        >
          <span>
            {isSwitchedExercise
              ? 'Switched · ∞'
              : `Exercises ${safeExerciseIdx + 1}/${queueLength}`}
          </span>
          <ChevronUp
            className={`w-4 h-4 text-muted transition-transform duration-200 ${
              menuOpen ? 'rotate-180 text-accent' : ''
            }`}
          />
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute bottom-full mb-2 z-40 w-[236px] rounded-2xl bg-surface border border-line-strong [box-shadow:var(--shadow-nav)] p-1.5 space-y-0.5"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenSwitch();
              }}
              className="w-full min-h-12 px-3 rounded-xl text-left text-[13px] font-medium text-ink flex items-center justify-between hover:bg-elevated transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <Repeat className="w-4 h-4 text-accent" />
                <span>Jump to Exercise</span>
              </span>
              {queueLength > 0 && (
                <span className="text-[12px] text-muted tabular-nums">
                  {safeExerciseIdx + 1}/{queueLength}
                </span>
              )}
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenLibrary();
              }}
              className="w-full min-h-12 px-3 rounded-xl text-left text-[13px] font-medium text-ink flex items-center gap-2.5 hover:bg-elevated transition-colors"
            >
              <ArrowLeftRight className="w-4 h-4 text-secondary" />
              <span>Switch Exercise</span>
            </button>

            {onOpenSwitchSplit && (
              <button
                type="button"
                role="menuitem"
                data-testid="open-switch-split-btn"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSwitchSplit();
                }}
                className="w-full min-h-12 px-3 rounded-xl text-left text-[13px] font-medium text-ink flex items-center gap-2.5 hover:bg-elevated transition-colors"
              >
                <Layers className="w-4 h-4 text-accent" />
                <span>Switch Split</span>
              </button>
            )}

            {onOpenUnscheduled && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenUnscheduled();
                }}
                className="w-full min-h-12 px-3 rounded-xl text-left text-[13px] font-medium text-ink flex items-center justify-between hover:bg-elevated transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <span className="w-4 h-4 text-accent font-bold flex items-center justify-center">+</span>
                  <span>Log Set</span>
                </span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              data-testid="open-logged-sets-btn"
              onClick={() => {
                setMenuOpen(false);
                onOpenLogged();
              }}
              className="w-full min-h-12 px-3 rounded-xl text-left text-[13px] font-medium text-ink flex items-center justify-between hover:bg-elevated transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <History className="w-4 h-4 text-positive" />
                <span>Logged Sets</span>
              </span>
              <span className="text-[12px] text-muted tabular-nums">
                {loggedCount}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
