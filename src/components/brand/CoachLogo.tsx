import React from 'react';

interface CoachLogoProps {
  /** Pixel size of the square mark. */
  size?: number;
  /** Whether to render inside a subtle rounded tile container. */
  framed?: boolean;
  className?: string;
}

/**
 * Minimalist machined-plate dumbbell brand mark for COACH.
 * Uses CSS theme tokens so it adapts cleanly across Light/Dark and custom themes.
 */
export function CoachLogo({ size = 32, framed = true, className = '' }: CoachLogoProps) {
  if (!framed) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="32 66 192 124"
        width={size}
        height={Math.round((size * 124) / 192)}
        role="img"
        aria-label="COACH"
        className={className}
      >
        <rect x="94" y="119" width="68" height="18" fill="currentColor" />
        <path
          fill="var(--accent-cyan, #34A88B)"
          d="M76 74 H90 A4 4 0 0 1 94 78 V178 A4 4 0 0 1 90 182 H76 L66 172 V84 Z"
        />
        <path
          fill="var(--accent-cyan, #34A88B)"
          d="M166 74 H180 L190 84 V172 L180 182 H166 A4 4 0 0 1 162 178 V78 A4 4 0 0 1 166 74 Z"
        />
        <path
          fill="currentColor"
          d="M46 96 H52 A4 4 0 0 1 56 100 V156 A4 4 0 0 1 52 160 H46 L38 152 V104 Z"
        />
        <path
          fill="currentColor"
          d="M204 96 H210 L218 104 V152 L210 160 H204 A4 4 0 0 1 200 156 V100 A4 4 0 0 1 204 96 Z"
        />
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 256 256"
      width={size}
      height={size}
      role="img"
      aria-label="COACH"
      className={className}
    >
      <rect
        x="1"
        y="1"
        width="254"
        height="254"
        rx="56"
        fill="var(--bg-surface, #141619)"
        stroke="var(--border-subtle, #272A2F)"
        strokeWidth="2"
      />
      <rect x="94" y="119" width="68" height="18" fill="var(--text-primary, #F2F2F0)" />
      <path
        fill="var(--accent-cyan, #34A88B)"
        d="M76 74 H90 A4 4 0 0 1 94 78 V178 A4 4 0 0 1 90 182 H76 L66 172 V84 Z"
      />
      <path
        fill="var(--accent-cyan, #34A88B)"
        d="M166 74 H180 L190 84 V172 L180 182 H166 A4 4 0 0 1 162 178 V78 A4 4 0 0 1 166 74 Z"
      />
      <path
        fill="var(--text-primary, #F2F2F0)"
        d="M46 96 H52 A4 4 0 0 1 56 100 V156 A4 4 0 0 1 52 160 H46 L38 152 V104 Z"
      />
      <path
        fill="var(--text-primary, #F2F2F0)"
        d="M204 96 H210 L218 104 V152 L210 160 H204 A4 4 0 0 1 200 156 V100 A4 4 0 0 1 204 96 Z"
      />
    </svg>
  );
}
