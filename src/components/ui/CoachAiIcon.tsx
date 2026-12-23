import React from 'react';

export function CoachAiIcon({
  className = 'w-4 h-4',
  strokeWidth = 1.9,
  ...props
}: React.SVGProps<SVGSVGElement> & { strokeWidth?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      {/* Top stopwatch crown & stem */}
      <rect x="9.6" y="2.2" width="4.8" height="2.6" rx="1" />
      <path d="M12 4.8V6.2" />
      {/* Side angled pusher button */}
      <path d="M17.4 7.7L18.9 6.2C19.3 5.8 19.9 5.8 20.3 6.2L20.8 6.7C21.2 7.1 21.2 7.7 20.8 8.1L19.3 9.6" />
      {/* Outer & inner stopwatch rings */}
      <circle cx="12" cy="14" r="7.8" />
      <circle cx="12" cy="14" r="5.6" />
      {/* Centered 4-point star */}
      <path d="M12 10.6C12.35 12.65 13.35 13.65 15.4 14C13.35 14.35 12.35 15.35 12 17.4C11.65 15.35 10.65 14.35 8.6 14C10.65 13.65 11.65 12.65 12 10.6Z" />
    </svg>
  );
}
