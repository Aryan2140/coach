'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import {
  Bell,
  Check,
  Flame,
  Home,
  Layers,
  Palette,
  Scale,
  TrendingUp,
  User,
  Users,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { AccountSection } from '@/components/settings/AccountSection';
import { FriendsPreferencesSection } from '@/components/settings/FriendsPreferencesSection';
import { HomePreferencesSection } from '@/components/settings/HomePreferencesSection';
import { NotificationsSection } from '@/components/settings/NotificationsSection';
import { ProgressPreferencesSection } from '@/components/settings/ProgressPreferencesSection';
import { SplitsListSection } from '@/components/settings/SplitsListSection';
import { ThemePreferencesSection } from '@/components/settings/ThemePreferencesSection';
import { UnitPreferencesSection } from '@/components/settings/UnitPreferencesSection';
import { AppShell } from '@/components/shell/AppShell';
import type { Split } from '@/types/database';

const PanelSkeleton = () => (
  <div className="rounded-2xl bg-surface border border-line p-4 space-y-3 animate-pulse">
    <div className="h-4 w-32 rounded bg-elevated" />
    <div className="h-10 w-full rounded-xl bg-elevated" />
    <div className="h-10 w-full rounded-xl bg-elevated" />
  </div>
);

const NutritionSettingsPanel = dynamic(
  () =>
    import('@/components/nutrition/NutritionSettingsPanel').then(
      (m) => m.NutritionSettingsPanel
    ),
  { ssr: false, loading: PanelSkeleton }
);
const SplitShareModal = dynamic(
  () =>
    import('@/components/settings/SplitShareModal').then(
      (m) => m.SplitShareModal
    ),
  { ssr: false }
);
const SplitBuilderModal = dynamic(
  () =>
    import('@/components/workout/SplitBuilderModal').then(
      (m) => m.SplitBuilderModal
    ),
  { ssr: false }
);

type SettingsTab =
  | 'notifications'
  | 'home'
  | 'themes'
  | 'nutrition'
  | 'splits'
  | 'progress'
  | 'friends'
  | 'units'
  | 'account';
const VALID_SETTINGS_TABS = new Set<SettingsTab>([
  'notifications',
  'home',
  'themes',
  'nutrition',
  'splits',
  'progress',
  'friends',
  'units',
  'account',
]);

export function SettingsView() {
  const searchParams = useSearchParams();
  const { isSaving, saveError } = usePreferences();
  const {
    splits,
    splitExercises,
    exercises,
    upsertSplit,
    removeSplit,
    addExercises,
  } = useAppData();

  const sectionParam = searchParams.get('section') as SettingsTab | null;
  const initialTab: SettingsTab =
    sectionParam && VALID_SETTINGS_TABS.has(sectionParam)
      ? sectionParam
      : 'notifications';

  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [lastSectionParam, setLastSectionParam] = useState<string | null>(
    sectionParam
  );
  if (sectionParam !== lastSectionParam) {
    setLastSectionParam(sectionParam);
    if (sectionParam && VALID_SETTINGS_TABS.has(sectionParam)) {
      setActiveTab(sectionParam);
    }
  }
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingSplit, setEditingSplit] = useState<Split | null>(null);
  const [shareState, setShareState] = useState<{
    mode: 'export' | 'import' | null;
    split: Split | null;
  }>({ mode: null, split: null });

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    summary: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'notifications',
      label: 'Alerts',
      summary: 'Configure push reminders for meals, splits, hydration, and background timers.',
      icon: Bell,
    },
    {
      id: 'home',
      label: 'Home',
      summary: 'Reorder or hide Home page widgets, or reset your Home layout to default.',
      icon: Home,
    },
    {
      id: 'themes',
      label: 'Themes',
      summary: 'Pick your visual style and accent color.',
      icon: Palette,
    },
    {
      id: 'nutrition',
      label: 'Nutrition',
      summary: 'Switch between Meal Plan and Macro Tracking, or manage targets and custom nutrients.',
      icon: Flame,
    },
    {
      id: 'splits',
      label: 'Splits',
      summary: 'Build, reorder, import, or export your weekly training splits.',
      icon: Layers,
    },
    {
      id: 'progress',
      label: 'Progress',
      summary: 'Arrange and toggle chart cards for the Training and Body & Fuel Progress tabs.',
      icon: TrendingUp,
    },
    {
      id: 'friends',
      label: 'Friends',
      summary: 'Manage friends, privacy toggles, Home Friends widget, and 2-day Workout PR chase alerts.',
      icon: Users,
    },
    {
      id: 'units',
      label: 'Units',
      summary: 'Set weight (kg/lbs) and energy (kcal/kJ) display units.',
      icon: Scale,
    },
    {
      id: 'account',
      label: 'Account',
      summary: 'Update your display name, check daily AI requests, replay the tour, or sign out.',
      icon: User,
    },
  ];

  const activeTabMeta = tabs.find((t) => t.id === activeTab);

  return (
    <AppShell
      title="Settings"
      rightSlot={
        isSaving ? (
          <span className="text-[12px] font-medium text-accent">
            Saving…
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-muted">
            <Check className="w-3.5 h-3.5 text-positive" />
            <span>Synced</span>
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

        <div
          role="tablist"
          aria-label="Settings sections"
          onKeyDown={(e) => {
            if (
              e.key !== 'ArrowRight' &&
              e.key !== 'ArrowLeft' &&
              e.key !== 'Home' &&
              e.key !== 'End'
            ) {
              return;
            }
            e.preventDefault();
            const idx = tabs.findIndex((t) => t.id === activeTab);
            const nextIdx =
              e.key === 'Home'
                ? 0
                : e.key === 'End'
                ? tabs.length - 1
                : e.key === 'ArrowRight'
                ? (idx + 1) % tabs.length
                : (idx - 1 + tabs.length) % tabs.length;
            const nextId = tabs[nextIdx].id;
            setActiveTab(nextId);
            const tabEl = e.currentTarget.querySelector<HTMLButtonElement>(
              `#settings-tab-${nextId}`
            );
            tabEl?.focus();
          }}
          className="flex lg:grid lg:grid-cols-9 gap-1 p-1 rounded-2xl bg-surface border border-line overflow-x-auto no-scrollbar"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`settings-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`settings-panel-${tab.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-12 min-w-[64px] lg:min-w-0 shrink-0 lg:shrink rounded-xl text-[11px] lg:text-[12px] font-medium flex flex-col lg:flex-row items-center justify-center gap-0.5 lg:gap-1.5 transition-colors px-2 lg:px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  active
                    ? 'bg-elevated border border-line-strong text-accent font-semibold'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTabMeta && (
          <p className="text-[12px] text-muted px-1 -mt-1.5">
            {activeTabMeta.summary}
          </p>
        )}

        <div
          id={`settings-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`settings-tab-${activeTab}`}
        >
          {activeTab === 'home' && <HomePreferencesSection />}
          {activeTab === 'units' && <UnitPreferencesSection />}
          {activeTab === 'themes' && <ThemePreferencesSection />}
          {activeTab === 'nutrition' && <NutritionSettingsPanel />}
          {activeTab === 'splits' && (
            <SplitsListSection
              splits={splits}
              splitExercises={splitExercises}
              onNewSplit={() => {
                setEditingSplit(null);
                setBuilderOpen(true);
              }}
              onEditSplit={(split) => {
                setEditingSplit(split);
                setBuilderOpen(true);
              }}
              onImportSplit={() => setShareState({ mode: 'import', split: null })}
              onExportSplit={(split) => setShareState({ mode: 'export', split })}
              onDeletedSplit={removeSplit}
            />
          )}
          {activeTab === 'progress' && <ProgressPreferencesSection />}
          {activeTab === 'friends' && <FriendsPreferencesSection />}
          {activeTab === 'notifications' && <NotificationsSection />}
          {activeTab === 'account' && <AccountSection />}
        </div>
      </div>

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
