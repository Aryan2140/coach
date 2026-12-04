'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Edit3,
  Flame,
  Layers,
  LogOut,
  Palette,
  Plus,
  Scale,
  Share2,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { SplitBuilderModal } from '@/components/workout/SplitBuilderModal';
import { SplitShareModal } from '@/components/settings/SplitShareModal';
import { NutritionSettingsPanel } from '@/components/nutrition/NutritionSettingsPanel';
import { accentColorVar } from '@/lib/accentColors';
import { createClient } from '@/lib/supabase/client';
import { formatRecurrenceSummary } from '@/lib/schedule';
import { DEFAULT_THEME, THEME_DEFINITIONS, isValidThemeId } from '@/lib/themes';
import type { Split } from '@/types/database';

type SettingsTab = 'units' | 'themes' | 'nutrition' | 'splits' | 'account';

export function SettingsView() {
  const router = useRouter();
  const {
    profile,
    preferences,
    isSaving,
    saveError,
    updatePreferences,
    updateDisplayName,
    toggleMassUnit,
    toggleEnergyUnit,
  } = usePreferences();
  const {
    splits,
    splitExercises,
    exercises,
    upsertSplit,
    removeSplit,
    addExercises,
  } = useAppData();

  const [activeTab, setActiveTab] = useState<SettingsTab>('units');

  // Splits modal state
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingSplit, setEditingSplit] = useState<Split | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [shareState, setShareState] = useState<{
    mode: 'export' | 'import' | null;
    split: Split | null;
  }>({ mode: null, split: null });

  // Account state
  const [displayName, setDisplayName] = useState(
    profile?.display_name ?? profile?.username ?? ''
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const activeTheme = isValidThemeId(preferences.theme)
    ? preferences.theme
    : DEFAULT_THEME;

  const massMode: 'kg' | 'lbs' | 'both' =
    preferences.show_kg && preferences.show_lbs
      ? 'both'
      : preferences.show_lbs
      ? 'lbs'
      : 'kg';

  const energyMode: 'kcal' | 'kj' | 'both' =
    preferences.show_kcal && preferences.show_kj
      ? 'both'
      : preferences.show_kj
      ? 'kj'
      : 'kcal';

  const setMassMode = async (mode: 'kg' | 'lbs' | 'both') => {
    if (mode === 'kg') {
      await updatePreferences({ show_kg: true, show_lbs: false, primary_mass_unit: 'kg' });
    } else if (mode === 'lbs') {
      await updatePreferences({ show_kg: false, show_lbs: true, primary_mass_unit: 'lbs' });
    } else {
      await updatePreferences({ show_kg: true, show_lbs: true });
    }
  };

  const setEnergyMode = async (mode: 'kcal' | 'kj' | 'both') => {
    if (mode === 'kcal') {
      await updatePreferences({
        show_kcal: true,
        show_kj: false,
        primary_energy_unit: 'kcal',
      });
    } else if (mode === 'kj') {
      await updatePreferences({ show_kcal: false, show_kj: true, primary_energy_unit: 'kj' });
    } else {
      await updatePreferences({ show_kcal: true, show_kj: true });
    }
  };

  const handleDeleteSplit = async (splitId: string) => {
    const supabase = createClient();
    const { error } = await supabase.from('splits').delete().eq('id', splitId);
    if (!error) {
      removeSplit(splitId);
      setConfirmDeleteId(null);
    }
  };

  const handleSaveDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.id) return;
    setSavingProfile(true);
    setProfileSaved(false);
    try {
      const ok = await updateDisplayName(displayName);
      if (ok) {
        setProfileSaved(true);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
    router.refresh();
  };

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'units', label: 'Units', icon: Scale },
    { id: 'themes', label: 'Themes', icon: Palette },
    { id: 'nutrition', label: 'Nutrition', icon: Flame },
    { id: 'splits', label: 'Splits', icon: Layers },
    { id: 'account', label: 'Account', icon: User },
  ];

  return (
    <AppShell
      title="Settings"
      subtitle="App Preferences"
      rightSlot={
        isSaving ? (
          <span className="text-[10px] font-mono text-accent uppercase tracking-wider">
            Syncing
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-muted">
            <Check className="w-3 h-3 text-positive" />
            Synced
          </span>
        )
      }
    >
      <div className="space-y-4">
        {saveError && (
          <div className="rounded-xl bg-danger/10 border border-danger/30 px-4 py-2.5 text-[12px] text-danger">
            {saveError}
          </div>
        )}

        {/* Categorised Settings Tabs */}
        <div className="grid grid-cols-5 gap-1 p-1 rounded-2xl bg-surface border border-line">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`h-12 sm:h-10 rounded-xl text-[10px] sm:text-[12px] font-medium flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 transition-colors px-1 ${
                  active
                    ? 'bg-canvas border border-line-strong text-accent font-semibold'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: UNITS & DISPLAY */}
        {activeTab === 'units' && (
          <section className="rounded-2xl bg-surface border border-line p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[12px] font-mono uppercase tracking-wider text-muted">
                Units &amp; Display
              </h2>
              <span className="text-[11px] font-mono text-accent">1 kcal = 4.184 kJ</span>
            </div>

            {/* Mass Units */}
            <div className="rounded-xl bg-canvas border border-line p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-ink">Mass Units</span>
                <UnitDisplay type="mass" value={100} className="text-[13px]" />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'kg', label: 'kg Only' },
                    { id: 'lbs', label: 'lbs Only' },
                    { id: 'both', label: 'Both' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMassMode(opt.id)}
                    className={`h-10 rounded-xl border text-[12px] font-mono font-medium transition-colors ${
                      massMode === opt.id
                        ? 'bg-accent/15 border-accent/50 text-accent font-semibold'
                        : 'bg-surface border-line text-muted'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => toggleMassUnit('kg')}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-mono flex items-center justify-between ${
                    preferences.show_kg
                      ? 'bg-surface border-accent/35 text-ink'
                      : 'bg-surface/50 border-line text-muted'
                  }`}
                >
                  <span>Show kg</span>
                  <span>{preferences.show_kg ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleMassUnit('lbs')}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-mono flex items-center justify-between ${
                    preferences.show_lbs
                      ? 'bg-surface border-accent/35 text-ink'
                      : 'bg-surface/50 border-line text-muted'
                  }`}
                >
                  <span>Show lbs</span>
                  <span>{preferences.show_lbs ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              {preferences.show_kg && preferences.show_lbs && (
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] font-mono text-muted">Primary Input Unit</span>
                  <div className="inline-flex rounded-lg bg-surface border border-line p-0.5">
                    {(['kg', 'lbs'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => updatePreferences({ primary_mass_unit: u })}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono ${
                          preferences.primary_mass_unit === u
                            ? 'bg-accent text-on-accent font-semibold'
                            : 'text-muted'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Energy Units */}
            <div className="rounded-xl bg-canvas border border-line p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-ink">Energy Units</span>
                <UnitDisplay type="energy" value={2400} className="text-[13px]" />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'kcal', label: 'kcal Only' },
                    { id: 'kj', label: 'kJ Only' },
                    { id: 'both', label: 'Both' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setEnergyMode(opt.id)}
                    className={`h-10 rounded-xl border text-[12px] font-mono font-medium transition-colors ${
                      energyMode === opt.id
                        ? 'bg-positive/15 border-positive/50 text-positive font-semibold'
                        : 'bg-surface border-line text-muted'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => toggleEnergyUnit('kcal')}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-mono flex items-center justify-between ${
                    preferences.show_kcal
                      ? 'bg-surface border-positive/35 text-ink'
                      : 'bg-surface/50 border-line text-muted'
                  }`}
                >
                  <span>Show kcal</span>
                  <span>{preferences.show_kcal ? 'ON' : 'OFF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleEnergyUnit('kj')}
                  className={`h-8 px-3 rounded-lg border text-[11px] font-mono flex items-center justify-between ${
                    preferences.show_kj
                      ? 'bg-surface border-positive/35 text-ink'
                      : 'bg-surface/50 border-line text-muted'
                  }`}
                >
                  <span>Show kJ</span>
                  <span>{preferences.show_kj ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              {preferences.show_kcal && preferences.show_kj && (
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] font-mono text-muted">Primary Input Unit</span>
                  <div className="inline-flex rounded-lg bg-surface border border-line p-0.5">
                    {(['kcal', 'kj'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => updatePreferences({ primary_energy_unit: u })}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono ${
                          preferences.primary_energy_unit === u
                            ? 'bg-positive text-on-positive font-semibold'
                            : 'text-muted'
                        }`}
                      >
                        {u === 'kj' ? 'kJ' : 'kcal'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 2: THEMES (FULL SYSTEM VISUAL & TYPOGRAPHIC IDENTITIES) */}
        {activeTab === 'themes' && (
          <section className="rounded-2xl bg-surface border border-line p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[12px] font-mono uppercase tracking-wider text-muted">
                  Appearance &amp; Vibe
                </h2>
                <p className="text-[11px] text-muted mt-0.5">
                  Switches surface palette, light/dark mode, typefaces, and geometry.
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-canvas border border-line text-[10px] font-mono text-accent uppercase shrink-0">
                {THEME_DEFINITIONS.find((t) => t.id === activeTheme)?.name}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {THEME_DEFINITIONS.map((t) => {
                const selected = activeTheme === t.id;
                const p = t.preview;
                const fontFamilyStyle =
                  p.displayStyle === 'condensed'
                    ? 'var(--font-barlow-condensed), sans-serif'
                    : p.displayStyle === 'mono'
                    ? 'var(--font-plex-mono), monospace'
                    : p.displayStyle === 'serif'
                    ? 'var(--font-newsreader), serif'
                    : t.id === 'chalk'
                    ? 'var(--font-space-grotesk), sans-serif'
                    : 'var(--font-inter), sans-serif';

                return (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`theme-card-${t.id}`}
                    onClick={() => void updatePreferences({ theme: t.id })}
                    className={`text-left rounded-2xl border p-3 transition-all space-y-2.5 ${
                      selected
                        ? 'bg-canvas border-accent ring-1 ring-accent/40'
                        : 'bg-canvas/70 border-line hover:border-line-strong'
                    }`}
                  >
                    {/* Live Miniature Preview Card in Target Theme's Palette & Fonts */}
                    <div
                      style={{
                        backgroundColor: p.canvas,
                        borderRadius: p.radiusPx,
                        border: `1px solid ${
                          t.mode === 'light' ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.10)'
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
                          {t.name}
                        </span>
                        <span
                          style={{
                            backgroundColor: p.surface,
                            color: p.muted,
                            borderRadius: Math.max(2, Math.round(p.radiusPx * 0.5)),
                            border: `1px solid ${
                              t.mode === 'light'
                                ? 'rgba(15,23,42,0.10)'
                                : 'rgba(255,255,255,0.08)'
                            }`,
                          }}
                          className="px-1.5 py-0.5 text-[9px] font-mono uppercase"
                        >
                          {t.mode}
                        </span>
                      </div>

                      <div
                        style={{
                          backgroundColor: p.surface,
                          borderRadius: Math.max(2, Math.round(p.radiusPx * 0.75)),
                          border: `1px solid ${
                            t.mode === 'light' ? 'rgba(15,23,42,0.09)' : 'rgba(255,255,255,0.07)'
                          }`,
                        }}
                        className="p-2 flex items-center justify-between gap-2"
                      >
                        <div className="space-y-1">
                          <div
                            style={{ color: p.ink, fontFamily: fontFamilyStyle }}
                            className="text-[12px] font-semibold leading-none"
                          >
                            100 kg × 8
                          </div>
                          <div className="flex items-center gap-1">
                            <span
                              className="w-2.5 h-1 rounded-full"
                              style={{ backgroundColor: p.accent }}
                            />
                            <span
                              className="w-2.5 h-1 rounded-full"
                              style={{ backgroundColor: p.positive }}
                            />
                            <span
                              className="w-2.5 h-1 rounded-full"
                              style={{ backgroundColor: p.danger }}
                            />
                          </div>
                        </div>
                        <span
                          style={{
                            backgroundColor: p.accent,
                            color: t.mode === 'light' ? '#ffffff' : p.canvas,
                            borderRadius: Math.max(2, Math.round(p.radiusPx * 0.55)),
                          }}
                          className="px-2 py-1 text-[9px] font-mono font-bold uppercase"
                        >
                          Log
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start justify-between gap-2 px-0.5">
                      <div className="min-w-0">
                        <div className="text-[12px] font-medium text-ink truncate">
                          {t.tagline}
                        </div>
                        <div className="text-[10px] font-mono text-muted truncate mt-0.5">
                          {t.fontSummary} · {t.shapeSummary}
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
              })}
            </div>
          </section>
        )}

        {/* TAB 3: NUTRITION MODE & CUSTOM TRACKERS */}
        {activeTab === 'nutrition' && <NutritionSettingsPanel />}

        {/* TAB 4: SPLIT & ROUTINE MANAGER + WORKOUT SHARING */}
        {activeTab === 'splits' && (
          <section className="rounded-2xl bg-surface border border-line p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[12px] font-mono uppercase tracking-wider text-muted">
                Splits &amp; Sharing ({splits.length})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShareState({ mode: 'import', split: null })}
                  className="h-8 px-2.5 rounded-lg bg-canvas border border-line-strong text-ink text-[11px] font-mono inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5 text-accent" />
                  <span>Import</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingSplit(null);
                    setBuilderOpen(true);
                  }}
                  className="h-8 px-2.5 rounded-lg bg-secondary text-on-secondary text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Split</span>
                </button>
              </div>
            </div>

            {splits.length === 0 ? (
              <div className="rounded-xl bg-canvas border border-dashed border-line-strong p-4 text-[12px] text-muted flex items-center justify-between">
                <span>No splits configured yet.</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingSplit(null);
                    setBuilderOpen(true);
                  }}
                  className="text-accent font-mono"
                >
                  + Create Split
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {splits.map((s) => {
                  const rows = splitExercises.filter((se) => se.split_id === s.id);
                  const activeCount = rows.filter((r) => r.is_active).length;
                  const archivedCount = rows.length - activeCount;

                  return (
                    <div
                      key={s.id}
                      className="rounded-xl bg-canvas border border-line p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: accentColorVar(s.accent_color) }}
                            />
                            <span className="text-[14px] font-semibold text-ink truncate">
                              {s.name}
                            </span>
                            {s.short_enabled && (
                              <span className="px-1.5 py-0.5 rounded bg-positive/15 text-positive text-[9px] font-mono uppercase">
                                Short Ready
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-muted mt-1">
                            {formatRecurrenceSummary(s)} · {activeCount} active
                            {archivedCount > 0 ? ` · ${archivedCount} archived` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShareState({ mode: 'export', split: s })}
                            aria-label={`Export ${s.name}`}
                            className="w-8 h-8 rounded-lg bg-surface border border-line flex items-center justify-center text-muted hover:text-accent"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSplit(s);
                              setBuilderOpen(true);
                            }}
                            aria-label={`Edit ${s.name}`}
                            className="w-8 h-8 rounded-lg bg-surface border border-line flex items-center justify-center text-muted hover:text-ink"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId((prev) => (prev === s.id ? null : s.id))
                            }
                            aria-label={`Delete ${s.name}`}
                            className="w-8 h-8 rounded-lg bg-surface border border-line flex items-center justify-center text-muted hover:text-danger"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {confirmDeleteId === s.id && (
                        <div className="flex items-center justify-between gap-2 rounded-lg bg-danger/10 border border-danger/35 px-3 py-2">
                          <span className="text-[11px] font-mono text-danger">
                            Delete split? Past workout logs stay intact.
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded text-[11px] font-mono text-muted"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSplit(s.id)}
                              className="px-2.5 py-1 rounded bg-danger text-on-danger text-[11px] font-semibold"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 5: ACCOUNT & SESSION */}
        {activeTab === 'account' && (
          <section className="rounded-2xl bg-surface border border-line p-4 space-y-4">
            <h2 className="text-[12px] font-mono uppercase tracking-wider text-muted">
              Account &amp; Session
            </h2>

            <form onSubmit={handleSaveDisplayName} className="space-y-3">
              <div className="rounded-xl bg-canvas border border-line p-3">
                <div className="text-[10px] font-mono uppercase text-muted">Handle</div>
                <div className="text-[14px] font-mono text-accent mt-0.5">
                  @{profile?.username ?? 'athlete'}
                </div>
              </div>

              <div className="rounded-xl bg-canvas border border-line p-3">
                <label className="block text-[10px] font-mono uppercase text-muted mb-1">
                  Display Name
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="flex-1 bg-transparent text-[14px] text-ink focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-3 h-8 rounded-lg bg-surface border border-line-strong text-[12px] font-medium text-ink"
                  >
                    {savingProfile ? 'Saving…' : profileSaved ? 'Saved' : 'Update'}
                  </button>
                </div>
              </div>
            </form>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="w-full h-11 rounded-xl bg-danger/12 border border-danger/35 text-danger text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-danger/20 transition-colors disabled:opacity-50"
            >
              <LogOut className="w-4 h-4" />
              <span>{signingOut ? 'Signing out…' : 'Sign Out'}</span>
            </button>
          </section>
        )}
      </div>

      {/* Custom Split & Routine Builder Modal */}
      {builderOpen && (
        <SplitBuilderModal
          isOpen={builderOpen}
          editingSplit={editingSplit}
          existingSplitExercises={
            editingSplit
              ? splitExercises.filter((se) => se.split_id === editingSplit.id)
              : []
          }
          exercises={exercises}
          onClose={() => {
            setBuilderOpen(false);
            setEditingSplit(null);
          }}
          onExerciseCreated={(ex) => addExercises([ex])}
          onSaved={({ split, splitExercises: savedRows }) => {
            upsertSplit(split, savedRows);
            setBuilderOpen(false);
            setEditingSplit(null);
          }}
        />
      )}

      {/* Split Share Export / Import Modal */}
      <SplitShareModal
        mode={shareState.mode}
        split={shareState.split}
        splitExercises={
          shareState.split
            ? splitExercises.filter((se) => se.split_id === shareState.split!.id)
            : []
        }
        exercises={exercises}
        onClose={() => setShareState({ mode: null, split: null })}
        onImported={({ split, splitExercises: rows, createdCustomExercises }) => {
          addExercises(createdCustomExercises);
          upsertSplit(split, rows);
          setShareState({ mode: null, split: null });
        }}
      />
    </AppShell>
  );
}
