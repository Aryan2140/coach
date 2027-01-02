'use client';

import React from 'react';
import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { CollapsibleSection } from '@/components/ui/CollapsibleSection';
import {
  DEFAULT_THEME,
  THEME_DEFINITIONS,
  type ThemeDefinition,
  isValidThemeId,
} from '@/lib/themes';
import type { ColorMode } from '@/types/database';

function ThemeCard({
  theme,
  selected,
  resolvedColorMode,
  onSelect,
}: {
  theme: ThemeDefinition;
  selected: boolean;
  resolvedColorMode: 'light' | 'dark';
  onSelect: () => void;
}) {
  const p =
    theme.mode === 'adaptive' && resolvedColorMode === 'dark' && theme.darkPreview
      ? theme.darkPreview
      : theme.preview;
  const effectiveMode = theme.mode === 'adaptive' ? resolvedColorMode : theme.mode;

  const fontFamilyStyle =
    p.displayStyle === 'condensed'
      ? 'var(--font-barlow-condensed), sans-serif'
      : p.displayStyle === 'mono'
      ? 'var(--font-plex-mono), monospace'
      : p.displayStyle === 'serif'
      ? theme.id === 'linen' || theme.id === 'espresso'
        ? 'var(--font-lora), serif'
        : 'var(--font-newsreader), serif'
      : theme.id === 'chalk'
      ? 'var(--font-space-grotesk), sans-serif'
      : theme.id === 'matcha' || theme.id === 'lavender'
      ? 'var(--font-plus-jakarta), sans-serif'
      : theme.id === 'honey' || theme.id === 'sunrise'
      ? 'var(--font-outfit), sans-serif'
      : 'var(--font-inter), sans-serif';

  return (
    <button
      type="button"
      data-testid={`theme-card-${theme.id}`}
      aria-pressed={selected}
      onClick={onSelect}
      className={`text-left rounded-2xl border p-3 transition-all space-y-2.5 min-h-12 ${
        selected
          ? 'bg-elevated border-accent ring-1 ring-accent/40'
          : 'bg-elevated/60 border-line hover:border-line-strong'
      }`}
    >
      <div
        style={{
          backgroundColor: p.canvas,
          backgroundImage: `radial-gradient(circle at 88% 12%, color-mix(in oklab, ${p.accent} 24%, transparent), transparent 60%)`,
          borderRadius: p.radiusPx,
          border: `1px solid ${
            effectiveMode === 'light' ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.10)'
          }`,
        }}
        className="p-2.5 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span
            style={{
              color: p.ink,
              fontFamily: fontFamilyStyle,
              textTransform:
                p.displayStyle === 'condensed' || p.displayStyle === 'mono'
                  ? 'uppercase'
                  : 'none',
              letterSpacing: p.displayStyle === 'condensed' ? '0.03em' : '-0.01em',
            }}
            className="text-[14px] font-bold leading-none"
          >
            {theme.name}
          </span>
          <span
            style={{
              backgroundColor: p.surface,
              color: p.muted,
              borderRadius: Math.max(4, Math.round(p.radiusPx * 0.5)),
              border: `1px solid ${
                effectiveMode === 'light'
                  ? 'rgba(15,23,42,0.10)'
                  : 'rgba(255,255,255,0.08)'
              }`,
            }}
            className="px-2 py-0.5 text-[10px] font-medium capitalize"
          >
            {theme.mode === 'adaptive' ? effectiveMode : theme.mode}
          </span>
        </div>

        <div
          style={{
            backgroundColor: p.surface,
            borderRadius: Math.max(4, Math.round(p.radiusPx * 0.75)),
            border: `1px solid ${
              effectiveMode === 'light' ? 'rgba(15,23,42,0.09)' : 'rgba(255,255,255,0.07)'
            }`,
          }}
          className="p-2 flex items-center justify-between gap-2"
        >
          <div className="space-y-1">
            <div
              style={{ color: p.ink, fontFamily: fontFamilyStyle }}
              className="text-[12px] font-semibold leading-none tabular-nums"
            >
              100 kg × 8
            </div>
            <div className="flex items-center gap-1">
              <span className="w-2.5 h-1 rounded-full" style={{ backgroundColor: p.accent }} />
              <span className="w-2.5 h-1 rounded-full" style={{ backgroundColor: p.positive }} />
              <span className="w-2.5 h-1 rounded-full" style={{ backgroundColor: p.danger }} />
            </div>
          </div>
          <span
            style={{
              backgroundColor: p.accent,
              color: effectiveMode === 'light' ? '#ffffff' : p.canvas,
              borderRadius: Math.max(4, Math.round(p.radiusPx * 0.55)),
            }}
            className="px-2.5 py-1 text-[10px] font-semibold"
          >
            Log
          </span>
        </div>
      </div>

      <div className="flex items-start justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-ink truncate">
            {theme.tagline}
          </div>
          <div className="text-[11px] text-muted truncate mt-0.5">
            {theme.fontSummary} · {theme.shapeSummary}
          </div>
        </div>
        {selected && (
          <span className="w-5 h-5 rounded-full bg-accent text-on-accent flex items-center justify-center shrink-0">
            <Check className="w-3 h-3" strokeWidth={3} />
          </span>
        )}
      </div>
    </button>
  );
}

export function ThemePreferencesSection() {
  const {
    preferences,
    colorMode,
    resolvedColorMode,
    updatePreferences,
    setColorMode,
  } = usePreferences();

  const activeTheme = isValidThemeId(preferences.theme)
    ? preferences.theme
    : DEFAULT_THEME;

  const stoneTheme =
    THEME_DEFINITIONS.find((t) => t.id === 'stone') ?? THEME_DEFINITIONS[0];
  const alternateThemes = THEME_DEFINITIONS.filter((t) => t.id !== 'stone');
  const activeDef = THEME_DEFINITIONS.find((t) => t.id === activeTheme);

  const modeOptions: Array<{
    id: ColorMode;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div className="space-y-3.5">
      <section className="rounded-2xl glass-card p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[13px] font-semibold text-ink">
              Appearance
            </h2>
            <p className="text-[12px] text-muted mt-0.5">
              Default calm daylight and dark palette
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full glass-button text-[11px] font-medium text-muted shrink-0">
            {activeDef?.name}
          </span>
        </div>

        <div className="space-y-1.5">
          <span className="block text-[12px] font-medium text-muted">
            Color Mode
          </span>
          <div
            role="group"
            aria-label="Appearance mode"
            className="grid grid-cols-3 gap-1 p-1 rounded-full glass-recessed border border-[var(--border-hairline)]"
          >
            {modeOptions.map((opt) => {
              const Icon = opt.icon;
              const active = colorMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`color-mode-${opt.id}`}
                  aria-pressed={active}
                  onClick={() => void setColorMode(opt.id)}
                  className={`min-h-11 px-2 rounded-full text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-accent text-on-accent font-semibold'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3">
          <ThemeCard
            theme={stoneTheme}
            selected={activeTheme === stoneTheme.id}
            resolvedColorMode={resolvedColorMode}
            onSelect={() => void updatePreferences({ theme: stoneTheme.id })}
          />
        </div>
      </section>

      <CollapsibleSection
        title="More Themes"
        summary={
          activeTheme !== 'stone'
            ? activeDef?.name
            : `${alternateThemes.length} alternates`
        }
        defaultOpen={activeTheme !== 'stone'}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
          {alternateThemes.map((t) => (
            <ThemeCard
              key={t.id}
              theme={t}
              selected={activeTheme === t.id}
              resolvedColorMode={resolvedColorMode}
              onSelect={() => void updatePreferences({ theme: t.id })}
            />
          ))}
        </div>
      </CollapsibleSection>
    </div>
  );
}
