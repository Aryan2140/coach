'use client';

import React, { useState } from 'react';

interface NumericInputProps {
  value: number;
  onCommit: (next: number) => void;
  onLiveChange?: (next: number) => void;
  min?: number;
  max?: number;
  integer?: boolean;
  fallback?: number;
  decimals?: number;
  className?: string;
  placeholder?: string;
  'aria-label'?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  'data-testid'?: string;
}

function formatNumericValue(val: number, integer?: boolean, decimals?: number): string {
  if (!Number.isFinite(val)) return '0';
  if (integer) return String(Math.round(val));
  if (decimals !== undefined) {
    return String(Number(val.toFixed(decimals)));
  }
  return String(val);
}

function clampNumericValue(
  raw: number,
  { min, max, integer, decimals }: Pick<NumericInputProps, 'min' | 'max' | 'integer' | 'decimals'>
): number {
  let next = raw;
  if (integer) next = Math.round(next);
  if (min !== undefined) next = Math.max(min, next);
  if (max !== undefined) next = Math.min(max, next);
  if (integer) return Math.round(next);
  if (decimals !== undefined) return Number(next.toFixed(decimals));
  return next;
}

export function NumericInput({
  value,
  onCommit,
  onLiveChange,
  min,
  max,
  integer = false,
  fallback,
  decimals,
  className = '',
  placeholder,
  disabled,
  id,
  name,
  'aria-label': ariaLabel,
  'data-testid': dataTestId,
}: NumericInputProps) {
  const formattedProp = formatNumericValue(value, integer, decimals);
  const [draft, setDraft] = useState(formattedProp);
  const [focused, setFocused] = useState(false);

  const pattern = integer ? /^\d*$/ : /^\d*\.?\d*$/;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let next = e.target.value;
    if (!pattern.test(next)) return;

    // Strip accidental leading zeros like "0140" -> "140" or "05" -> "5", while keeping "0" and "0."
    if (/^0\d+/.test(next)) {
      next = next.replace(/^0+(?=\d)/, '');
    }

    setDraft(next);

    if (onLiveChange && next !== '' && next !== '.') {
      const parsed = Number(next);
      if (Number.isFinite(parsed)) {
        const withinMin = min === undefined || parsed >= min;
        const withinMax = max === undefined || parsed <= max;
        if (withinMin && withinMax) {
          onLiveChange(integer ? Math.round(parsed) : parsed);
        }
      }
    }
  };

  const commitDraft = () => {
    const trimmed = draft.trim();
    const parsed = trimmed === '' || trimmed === '.' ? NaN : Number(trimmed);
    const rawTarget = Number.isFinite(parsed) ? parsed : fallback ?? value;
    const clamped = clampNumericValue(rawTarget, { min, max, integer, decimals });
    setDraft(formatNumericValue(clamped, integer, decimals));
    setFocused(false);
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      pattern={integer ? '[0-9]*' : undefined}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      data-testid={dataTestId}
      value={focused ? draft : formattedProp}
      onFocus={() => {
        setDraft(formattedProp);
        setFocused(true);
      }}
      onChange={handleChange}
      onBlur={commitDraft}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
}
