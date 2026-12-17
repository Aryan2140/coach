import React from 'react';

interface CoachLogoProps {
  /** Pixel size of the square mark. */
  size?: number;
  /** Whether to render inside a subtle rounded tile container. */
  framed?: boolean;
  className?: string;
}

/**
 * Centered COACH brand mark.
 */
export function CoachLogo({ size = 32, framed = true, className = '' }: CoachLogoProps) {
  return (
    <div
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden ${
        framed ? 'rounded-xl border border-line bg-[#F6F5F0]' : 'rounded-lg'
      } ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/logo.png?v=4"
        alt="COACH"
        width={size}
        height={size}
        className="w-full h-full object-contain object-center block"
      />
    </div>
  );
}
