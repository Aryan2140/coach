'use client';

import React from 'react';
import Link from 'next/link';

export interface SmartEmptyAction {
  label: string;
  href?: string;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'outline';
  icon?: React.ReactNode;
}

export function SmartEmptyState({
  icon,
  title,
  hint,
  actions,
  compact = false,
  className = '',
}: {
  icon?: React.ReactNode;
  title: string;
  hint?: string;
  actions?: SmartEmptyAction[];
  compact?: boolean;
  className?: string;
}) {
  const getBtnClass = (variant: SmartEmptyAction['variant']) => {
    const height = compact ? 'min-h-11 px-4 text-[13px]' : 'h-12 px-5 text-[13px]';
    if (variant === 'primary') {
      return `${height} rounded-full bg-accent text-on-accent font-semibold inline-flex items-center gap-1.5`;
    }
    if (variant === 'secondary') {
      return `${height} rounded-full bg-positive text-on-positive font-semibold inline-flex items-center gap-1.5`;
    }
    return `${height} rounded-full glass-button text-ink font-medium inline-flex items-center gap-1.5`;
  };

  return (
    <div
      className={`rounded-xl glass-recessed ${
        compact ? 'p-3' : 'p-5'
      } flex flex-col items-center text-center gap-2.5 ${className}`}
    >
      {icon && (
        <div
          className={`${
            compact ? 'w-9 h-9 rounded-full' : 'w-11 h-11 rounded-full'
          } glass-button flex items-center justify-center text-muted`}
        >
          {icon}
        </div>
      )}
      <div className="space-y-0.5">
        <div className={`${compact ? 'text-[13px]' : 'text-[15px]'} font-semibold text-ink`}>
          {title}
        </div>
        {hint && <p className="text-[12px] text-muted">{hint}</p>}
      </div>
      {actions && actions.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
          {actions.map((action) =>
            action.href ? (
              <Link key={action.label} href={action.href} className={getBtnClass(action.variant)}>
                {action.icon}
                <span>{action.label}</span>
              </Link>
            ) : (
              <button
                key={action.label}
                type="button"
                onClick={action.onClick}
                className={getBtnClass(action.variant)}
              >
                {action.icon}
                <span>{action.label}</span>
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
