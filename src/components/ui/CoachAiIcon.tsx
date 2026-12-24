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
      <rect x="9.4" y="2.1" width="5.2" height="2.7" rx="1" />
      <path d="M12 4.8V6.4" />
      {/* Side angled pusher button */}
      <path d="M17.4 8.3L18.8 6.9C19.2 6.5 19.8 6.5 20.2 6.9L20.7 7.4C21.1 7.8 21.1 8.4 20.7 8.8L19.3 10.2" />
      {/* Single outer stopwatch ring */}
      <circle cx="12" cy="14.2" r="7.8" />
      {/* Centered 4-point star */}
      <path d="M12 9.4C12.5 12.2 13.8 13.5 16.6 14.2C13.8 14.9 12.5 16.2 12 19C11.5 16.2 10.2 14.9 7.4 14.2C10.2 13.5 11.5 12.2 12 9.4Z" />
    </svg>
  );
}
