'use client';

import React, { useState } from 'react';
import type { PostureFrames } from '@/types/database';

interface ExercisePostureSvgProps {
  frames: PostureFrames;
  size?: number;
  interactive?: boolean;
  className?: string;
}

export function ExercisePostureSvg({
  frames,
  size = 84,
  interactive = true,
  className = '',
}: ExercisePostureSvgProps) {
  const [phase, setPhase] = useState<'start' | 'end'>('start');

  if (!frames?.start?.joints || !frames?.end?.joints) {
    return null;
  }

  const active = phase === 'start' ? frames.start : frames.end;
  const j = active.joints;
  const staticLines = [
    ...(frames.floor ?? []),
    ...(frames.bench ?? []),
    ...(frames.rack ?? []),
  ];

  const togglePhase = (e: React.MouseEvent) => {
    if (!interactive) return;
    e.stopPropagation();
    setPhase((prev) => (prev === 'start' ? 'end' : 'start'));
  };

  return (
    <div
      onClick={togglePhase}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={(e) => {
        if (interactive && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          setPhase((prev) => (prev === 'start' ? 'end' : 'start'));
        }
      }}
      aria-label={`Posture frame: ${phase}. ${interactive ? 'Tap to toggle start and end position.' : ''}`}
      className={`relative shrink-0 rounded-xl bg-canvas border border-line overflow-hidden select-none ${
        interactive ? 'cursor-pointer active:scale-[0.97] transition-transform' : ''
      } ${className}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 120 120" className="w-full h-full">
        {/* Static equipment / floor reference */}
        {staticLines.map(([x1, y1, x2, y2], idx) => (
          <line
            key={`s-${idx}`}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--border-strong)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        ))}

        {/* Cable / Sled / Bar */}
        {active.cable && (
          <line
            x1={active.cable[0]}
            y1={active.cable[1]}
            x2={active.cable[2]}
            y2={active.cable[3]}
            stroke="var(--accent-cyan)"
            strokeOpacity="0.65"
            strokeWidth="1.75"
            strokeDasharray="3 3"
          />
        )}
        {active.sled && (
          <line
            x1={active.sled[0]}
            y1={active.sled[1]}
            x2={active.sled[2]}
            y2={active.sled[3]}
            stroke="var(--accent-cyan)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        )}
        {active.bar && (
          <line
            x1={active.bar[0]}
            y1={active.bar[1]}
            x2={active.bar[2]}
            y2={active.bar[3]}
            stroke="var(--accent-cyan)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        )}

        {/* Lower limb */}
        <line
          x1={j.hip[0]}
          y1={j.hip[1]}
          x2={j.knee[0]}
          y2={j.knee[1]}
          stroke="var(--text-muted)"
          strokeWidth="3.2"
          strokeLinecap="round"
          className="transition-all duration-200"
        />
        <line
          x1={j.knee[0]}
          y1={j.knee[1]}
          x2={j.ankle[0]}
          y2={j.ankle[1]}
          stroke="var(--text-muted)"
          strokeWidth="3.2"
          strokeLinecap="round"
          className="transition-all duration-200"
        />

        {/* Torso */}
        <line
          x1={j.shoulder[0]}
          y1={j.shoulder[1]}
          x2={j.hip[0]}
          y2={j.hip[1]}
          stroke="var(--text-primary)"
          strokeWidth="3.6"
          strokeLinecap="round"
          className="transition-all duration-200"
        />

        {/* Working arm */}
        <line
          x1={j.shoulder[0]}
          y1={j.shoulder[1]}
          x2={j.elbow[0]}
          y2={j.elbow[1]}
          stroke="var(--accent-cyan)"
          strokeWidth="3.2"
          strokeLinecap="round"
          className="transition-all duration-200"
        />
        <line
          x1={j.elbow[0]}
          y1={j.elbow[1]}
          x2={j.wrist[0]}
          y2={j.wrist[1]}
          stroke="var(--accent-cyan)"
          strokeWidth="3.2"
          strokeLinecap="round"
          className="transition-all duration-200"
        />

        {/* Head & Key Joints */}
        <circle
          cx={j.head[0]}
          cy={j.head[1]}
          r="5.5"
          fill="var(--bg-canvas)"
          stroke="var(--text-primary)"
          strokeWidth="2.5"
          className="transition-all duration-200"
        />
        <circle cx={j.shoulder[0]} cy={j.shoulder[1]} r="2.4" fill="var(--accent-cyan)" />
        <circle cx={j.hip[0]} cy={j.hip[1]} r="2.4" fill="var(--text-primary)" />
        <circle cx={j.wrist[0]} cy={j.wrist[1]} r="2.4" fill="var(--accent-cyan)" />
      </svg>

      <span
        className={`absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold tracking-wider uppercase border ${
          phase === 'start'
            ? 'bg-surface/90 text-muted border-line-strong'
            : 'bg-accent/15 text-accent border-accent/40'
        }`}
      >
        {phase}
      </span>
    </div>
  );
}
