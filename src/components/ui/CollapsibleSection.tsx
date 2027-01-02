'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export function CollapsibleSection({
  title,
  summary,
  icon,
  defaultOpen = false,
  className = '',
  children,
}: {
  title: string;
  summary?: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={`rounded-2xl glass-card overflow-hidden ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-12 px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[var(--surface-recessed)]/60 transition-colors"
      >
        <span className="flex items-center gap-2 min-w-0">
          {icon}
          <span className="text-[13px] font-semibold text-ink truncate">
            {title}
          </span>
        </span>
        <span className="flex items-center gap-2 shrink-0">
          {summary && !open && (
            <span className="text-[12px] text-muted truncate max-w-[140px] tabular-nums">
              {summary}
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-muted transition-transform duration-200 ${
              open ? 'rotate-180 text-accent' : ''
            }`}
          />
        </span>
      </button>

      {open && <div className="px-4 pb-4 pt-2 border-t border-[var(--border-hairline)]">{children}</div>}
    </div>
  );
}
