'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play } from 'lucide-react';
import { ExercisePlayer } from '@/lib/exercise3d';

interface Exercise3DViewerProps {
  clipId: string;
  shares: number[];
}

function getStorageBaseUrl(): string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '') ?? '';
  return `${base}/storage/v1/object/public/exercises-3d`;
}

export function Exercise3DViewer({ clipId, shares }: Exercise3DViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playerRef = useRef<ExercisePlayer | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [paused, setPaused] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    const accent =
      getComputedStyle(document.documentElement)
        .getPropertyValue('--accent-primary')
        .trim() || '#34a88b';

    const player = new ExercisePlayer(canvas, {
      data: getStorageBaseUrl(),
      accent,
      background: null,
    });
    playerRef.current = player;

    void player
      .load(clipId, 'male', shares.length > 0 ? shares : [1])
      .then(() => {
        if (!cancelled) {
          setStatus('ready');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error');
        }
      });

    return () => {
      cancelled = true;
      playerRef.current = null;
      player.dispose();
    };
  }, [clipId, shares]);

  const togglePlay = () => {
    const player = playerRef.current;
    if (!player) return;
    if (paused) {
      player.play();
      setPaused(false);
    } else {
      player.pause();
      setPaused(true);
    }
  };

  const toggleSpeed = () => {
    const player = playerRef.current;
    if (!player) return;
    const nextSlow = !slow;
    player.speed = nextSlow ? 0.5 : 1;
    setSlow(nextSlow);
  };

  if (status === 'error') {
    return (
      <div className="h-[220px] rounded-xl bg-canvas border border-line flex items-center justify-center px-4 text-center">
        <p className="text-[12px] text-muted">
          3D form preview unavailable right now.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[240px] sm:h-[260px] w-full rounded-xl bg-canvas border border-line overflow-hidden">
      <canvas
        ref={canvasRef}
        className="w-full h-full block touch-none"
        aria-label="Interactive 3D exercise form demonstration"
      />

      {status === 'loading' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-canvas/85">
          <Loader2 className="w-5 h-5 text-accent animate-spin" aria-hidden="true" />
          <span className="text-[12px] text-muted">Loading 3D form…</span>
        </div>
      )}

      {status === 'ready' && (
        <div className="absolute inset-x-2.5 bottom-2.5 flex items-center justify-between gap-2 pointer-events-none">
          <span className="text-[11px] text-muted/85 bg-surface/85 backdrop-blur-xs border border-line px-2 py-1 rounded-lg">
            Drag to rotate
          </span>
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={toggleSpeed}
              aria-pressed={slow}
              aria-label={slow ? 'Normal speed' : 'Slow motion'}
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold tabular-nums transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                slow
                  ? 'bg-accent-tint border-accent/40 text-accent'
                  : 'bg-surface/90 border-line text-ink hover:border-line-strong'
              }`}
            >
              {slow ? '0.5×' : '1×'}
            </button>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={paused ? 'Play animation' : 'Pause animation'}
              className="w-8 h-8 rounded-lg bg-surface/90 border border-line text-ink inline-flex items-center justify-center hover:border-line-strong transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {paused ? (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
