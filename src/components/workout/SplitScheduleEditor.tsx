'use client';

import React from 'react';
import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import { NumericInput } from '@/components/ui/NumericInput';
import { ACCENT_OPTIONS } from '@/lib/accentColors';
import { WEEKDAY_ORDER } from '@/lib/schedule';
import type { AccentColor, RecurrenceType } from '@/types/database';

export function SplitScheduleEditor({
  name,
  onNameChange,
  accentColor,
  onAccentColorChange,
  recurrenceType,
  onRecurrenceTypeChange,
  weekdays,
  onWeekdaysChange,
  intervalValue,
  onIntervalValueChange,
  anchorDate,
  onAnchorDateChange,
  shortEnabled,
  onShortEnabledChange,
  sessionTab,
  onSessionTabChange,
}: {
  name: string;
  onNameChange: (val: string) => void;
  accentColor: AccentColor;
  onAccentColorChange: (val: AccentColor) => void;
  recurrenceType: RecurrenceType;
  onRecurrenceTypeChange: (val: RecurrenceType) => void;
  weekdays: number[];
  onWeekdaysChange: (next: number[]) => void;
  intervalValue: number;
  onIntervalValueChange: (val: number) => void;
  anchorDate: string;
  onAnchorDateChange: (val: string) => void;
  shortEnabled: boolean;
  onShortEnabledChange: (next: boolean) => void;
  sessionTab: 'regular' | 'short';
  onSessionTabChange: (tab: 'regular' | 'short') => void;
}) {
  const scheduleCategory: 'daily' | 'weekdays' | 'interval' | 'unscheduled' =
    recurrenceType === 'daily'
      ? 'daily'
      : recurrenceType === 'weekdays'
      ? 'weekdays'
      : recurrenceType === 'unscheduled'
      ? 'unscheduled'
      : 'interval';

  return (
    <div className="space-y-3">
      {/* Split Title + Accent Color */}
      <div className="space-y-2.5">
        <input
          type="text"
          required
          aria-label="Split name"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="Split title (e.g. Upper Hypertrophy, Pull A)…"
          className="w-full h-12 px-3.5 rounded-xl bg-elevated border border-line-strong text-[14px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent"
        />

        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {ACCENT_OPTIONS.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={accentColor === c.id}
              onClick={() => onAccentColorChange(c.id)}
              className={`h-12 px-2 rounded-xl border text-[12px] font-medium flex items-center justify-center gap-1.5 ${
                accentColor === c.id
                  ? 'bg-surface border-accent text-ink font-semibold'
                  : 'bg-elevated border-line text-muted'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.cssVar }} />
              <span className="truncate">{c.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Dynamic Recurrence Selector */}
      <div className="rounded-xl bg-elevated border border-line p-3.5 space-y-3">
        <div className="text-[12px] font-medium text-muted">
          Schedule
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {(
            [
              { id: 'daily', label: 'Daily' },
              { id: 'weekdays', label: 'Weekly' },
              { id: 'interval', label: 'Interval' },
              { id: 'unscheduled', label: 'Anytime' },
            ] as const
          ).map((opt) => {
            const active = scheduleCategory === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  if (opt.id === 'daily') onRecurrenceTypeChange('daily');
                  else if (opt.id === 'weekdays') onRecurrenceTypeChange('weekdays');
                  else if (opt.id === 'unscheduled') onRecurrenceTypeChange('unscheduled');
                  else if (
                    recurrenceType === 'daily' ||
                    recurrenceType === 'weekdays' ||
                    recurrenceType === 'unscheduled'
                  ) {
                    onRecurrenceTypeChange('interval_days');
                  }
                }}
                className={`h-12 rounded-xl border text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-surface border-accent text-accent font-semibold'
                    : 'bg-surface/60 border-line text-muted'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {scheduleCategory === 'unscheduled' && (
          <p className="text-[12px] text-muted">
            Not tied to a specific day. Swap to this split anytime from Today or Workout.
          </p>
        )}

        {scheduleCategory === 'weekdays' && (
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAY_ORDER.map((w) => {
              const on = weekdays.includes(w.day);
              return (
                <button
                  key={w.day}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    onWeekdaysChange(
                      on
                        ? weekdays.filter((d) => d !== w.day)
                        : [...weekdays, w.day]
                    )
                  }
                  className={`h-12 rounded-lg text-[11px] font-medium border ${
                    on
                      ? 'bg-accent-tint border-accent/50 text-accent font-semibold'
                      : 'bg-surface border-line text-muted'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>
        )}

        {scheduleCategory === 'interval' && (
          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-3 rounded-lg bg-surface border border-line px-2.5 py-2">
              <label className="block text-[11px] text-muted">
                Every
              </label>
              <NumericInput
                integer
                min={1}
                max={90}
                value={intervalValue}
                fallback={intervalValue}
                aria-label="Interval count"
                onLiveChange={onIntervalValueChange}
                onCommit={onIntervalValueChange}
                className="w-full bg-transparent text-[14px] font-semibold text-ink focus:outline-none tabular-nums"
              />
            </div>
            <div className="col-span-4 rounded-lg bg-surface border border-line px-2 py-2">
              <label className="block text-[11px] text-muted">
                Unit
              </label>
              <select
                aria-label="Interval unit"
                value={recurrenceType}
                onChange={(e) => onRecurrenceTypeChange(e.target.value as RecurrenceType)}
                className="w-full bg-transparent text-[13px] font-medium text-ink focus:outline-none"
              >
                <option value="interval_days">Days</option>
                <option value="interval_weeks">Weeks</option>
                <option value="fortnightly">Fortnights</option>
              </select>
            </div>
            <div className="col-span-5 rounded-lg bg-surface border border-line px-2.5 py-2">
              <label className="block text-[11px] text-muted">
                Anchor Date
              </label>
              <input
                type="date"
                aria-label="Anchor date"
                value={anchorDate}
                onChange={(e) => onAnchorDateChange(e.target.value)}
                className="w-full bg-transparent text-[12px] text-ink tabular-nums focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* Progressive Disclosure: Short Session Variant */}
      <CollapsibleSection
        title="Short Session"
        summary={shortEnabled ? 'On' : 'Off'}
        defaultOpen={shortEnabled}
        className="bg-elevated"
      >
        <div className="space-y-2.5 pt-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-ink">
              Short Mode
            </span>
            <button
              type="button"
              aria-pressed={shortEnabled}
              onClick={() => {
                const next = !shortEnabled;
                onShortEnabledChange(next);
                if (!next) onSessionTabChange('regular');
              }}
              className={`min-h-12 px-4 rounded-xl border text-[12px] font-medium ${
                shortEnabled
                  ? 'bg-accent-tint border-accent/45 text-accent font-semibold'
                  : 'bg-surface border-line text-muted'
              }`}
            >
              {shortEnabled ? 'Enabled' : 'Disabled'}
            </button>
          </div>

          {shortEnabled && (
            <div className="grid grid-cols-2 gap-1.5">
              {(['regular', 'short'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={sessionTab === tab}
                  onClick={() => onSessionTabChange(tab)}
                  className={`h-12 rounded-xl border text-[12px] font-medium ${
                    sessionTab === tab
                      ? 'bg-surface border-accent text-accent font-semibold'
                      : 'bg-surface/60 border-line text-muted'
                  }`}
                >
                  {tab === 'regular' ? 'Regular Targets' : 'Short Overrides'}
                </button>
              ))}
            </div>
          )}
        </div>
      </CollapsibleSection>
    </div>
  );
}
