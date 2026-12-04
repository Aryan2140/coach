'use client';

import React, { useEffect } from 'react';
import { RotateCcw, Smartphone } from 'lucide-react';

export function OrientationGuard() {
  useEffect(() => {
    try {
      const coarse =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(pointer: coarse)')?.matches;
      if (!coarse) return;
      const orientation = screen?.orientation as
        | (ScreenOrientation & { lock?: (orientation: string) => Promise<void> })
        | undefined;
      orientation?.lock?.('portrait-primary')?.catch(() => {});
    } catch {
      // Ignore browsers that block orientation lock without fullscreen
    }
  }, []);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rotate to Portrait"
      className="portrait-guard-overlay fixed inset-0 z-[100] bg-canvas text-ink flex-col items-center justify-center p-6 text-center gap-4"
    >
      <div className="w-16 h-16 rounded-2xl bg-surface border border-line-strong flex items-center justify-center relative text-accent">
        <Smartphone className="w-8 h-8" />
        <RotateCcw className="w-4 h-4 text-positive absolute -top-1.5 -right-1.5 bg-canvas rounded-full p-0.5" />
      </div>
      <div className="space-y-1 max-w-xs">
        <h2 className="text-[18px] font-bold text-ink">Rotate to Portrait</h2>
        <p className="text-[13px] text-muted leading-snug">
          COACH is built for one-handed portrait training.
        </p>
      </div>
    </div>
  );
}
