'use client';

import React, { useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  RotateCcw,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import {
  createDefaultProgressLayout,
  moveProgressChart,
  PROGRESS_CHARTS_META,
  readProgressLayout,
  writeProgressLayout,
  type ProgressChartId,
  type ProgressLayoutPreferences,
} from '@/lib/progressLayout';

function ProgressChartReorderRow({
  chartId,
  idx,
  total,
  isExpanded,
  isHidden,
  onToggleHidden,
  onToggleExpanded,
  onMove,
}: {
  chartId: ProgressChartId;
  idx: number;
  total: number;
  isExpanded: boolean;
  isHidden: boolean;
  onToggleHidden: (chartId: ProgressChartId) => void;
  onToggleExpanded: (chartId: ProgressChartId) => void;
  onMove: (idx: number, delta: -1 | 1) => void;
}) {
  const dragControls = useDragControls();
  const meta = PROGRESS_CHARTS_META[chartId];

  return (
    <Reorder.Item
      value={chartId}
      dragListener={false}
      dragControls={dragControls}
      className={`rounded-xl bg-elevated border border-line px-3 py-2.5 flex items-center justify-between gap-2 select-none ${
        isHidden ? 'opacity-60' : ''
      }`}
    >
      <div className="flex items-center gap-1 min-w-0">
        <button
          type="button"
          onPointerDown={(e) => dragControls.start(e)}
          aria-label={`Drag to reorder ${meta.label}`}
          className="touch-none w-9 h-9 -ml-1.5 rounded-lg flex items-center justify-center text-muted hover:text-ink cursor-grab active:cursor-grabbing shrink-0"
        >
          <GripVertical className="w-4 h-4" aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-ink truncate">
            {meta.label}
          </div>
          <div className="text-[11px] text-muted truncate">
            {isHidden ? 'Hidden from Progress' : meta.description}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onToggleHidden(chartId)}
          aria-label={`${isHidden ? 'Show' : 'Hide'} ${meta.label}`}
          title={isHidden ? 'Show on Progress' : 'Hide from Progress'}
          className={`h-9 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
            isHidden
              ? 'bg-danger/10 border-danger/30 text-danger'
              : 'bg-surface border-line text-muted hover:text-ink'
          }`}
        >
          {isHidden ? (
            <EyeOff className="w-3.5 h-3.5" />
          ) : (
            <Eye className="w-3.5 h-3.5" />
          )}
        </button>

        {!isHidden && (
          <button
            type="button"
            onClick={() => onToggleExpanded(chartId)}
            aria-label={`${isExpanded ? 'Minimise' : 'Maximise'} ${meta.label}`}
            title={isExpanded ? 'Open by default' : 'Closed by default'}
            className={`h-9 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
              isExpanded
                ? 'bg-accent-tint border-accent/40 text-accent'
                : 'bg-surface border-line text-muted hover:text-ink'
            }`}
          >
            {isExpanded ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {isExpanded ? 'Open' : 'Min'}
            </span>
          </button>
        )}

        <button
          type="button"
          disabled={idx === 0}
          onClick={() => onMove(idx, -1)}
          aria-label={`Move ${meta.label} up`}
          className="w-9 h-9 rounded-lg bg-surface border border-line flex items-center justify-center text-muted hover:text-ink disabled:opacity-30"
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={idx === total - 1}
          onClick={() => onMove(idx, 1)}
          aria-label={`Move ${meta.label} down`}
          className="w-9 h-9 rounded-lg bg-surface border border-line flex items-center justify-center text-muted hover:text-ink disabled:opacity-30"
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
      </div>
    </Reorder.Item>
  );
}

export function ProgressPreferencesSection() {
  const { userId } = useAppData();
  const [layout, setLayout] = useState<ProgressLayoutPreferences>(() =>
    readProgressLayout(userId)
  );

  const commitLayout = (next: ProgressLayoutPreferences) => {
    const saved = writeProgressLayout(userId, next);
    setLayout(saved);
  };

  const trainingOrder = layout.order.filter(
    (id) => PROGRESS_CHARTS_META[id]?.tab === 'training'
  );
  const bodyOrder = layout.order.filter(
    (id) => PROGRESS_CHARTS_META[id]?.tab === 'body'
  );

  const handleTabReorder = (tab: 'training' | 'body', nextTabOrder: ProgressChartId[]) => {
    const combined =
      tab === 'training'
        ? [...nextTabOrder, ...bodyOrder]
        : [...trainingOrder, ...nextTabOrder];
    commitLayout({ ...layout, order: combined });
  };

  const handleTabMove = (tab: 'training' | 'body', idx: number, delta: -1 | 1) => {
    const currentTabOrder = tab === 'training' ? trainingOrder : bodyOrder;
    const nextTabOrder = moveProgressChart(currentTabOrder, idx, delta);
    if (nextTabOrder === currentTabOrder) return;
    handleTabReorder(tab, nextTabOrder);
  };

  const handleToggleExpanded = (chartId: ProgressChartId) => {
    commitLayout({
      ...layout,
      expanded: {
        ...layout.expanded,
        [chartId]: !layout.expanded[chartId],
      },
    });
  };

  const handleToggleHidden = (chartId: ProgressChartId) => {
    commitLayout({
      ...layout,
      hidden: {
        ...layout.hidden,
        [chartId]: !layout.hidden[chartId],
      },
    });
  };

  const handleReset = () => {
    commitLayout(createDefaultProgressLayout());
  };

  const sections: Array<{
    tab: 'training' | 'body';
    title: string;
    subtitle: string;
    items: ProgressChartId[];
  }> = [
    {
      tab: 'training',
      title: 'Training Tab',
      subtitle: 'Consistency, strength, PRs, overload velocity, volume & balance',
      items: trainingOrder,
    },
    {
      tab: 'body',
      title: 'Body & Fuel Tab',
      subtitle: 'Bodyweight, Adaptive TDEE, macro adherence, nutrition & cardio',
      items: bodyOrder,
    },
  ];

  return (
    <section className="rounded-2xl bg-surface border border-line p-4 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-ink">
            Progress Charts Layout
          </h2>
          <p className="text-[11px] text-muted mt-0.5">
            Hold the 6 dots or use arrows to reorder cards within each Progress tab.
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="min-h-10 px-3 rounded-xl bg-elevated border border-line text-[12px] font-medium text-muted hover:text-ink inline-flex items-center gap-1.5 shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>

      {sections.map((sec) => (
        <div key={sec.tab} className="space-y-2.5">
          <div className="px-0.5">
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-accent">
              {sec.title}
            </h3>
            <p className="text-[11px] text-muted">{sec.subtitle}</p>
          </div>

          <Reorder.Group
            axis="y"
            values={sec.items}
            onReorder={(next) => handleTabReorder(sec.tab, next)}
            className="space-y-2"
          >
            {sec.items.map((chartId, idx) => (
              <ProgressChartReorderRow
                key={chartId}
                chartId={chartId}
                idx={idx}
                total={sec.items.length}
                isExpanded={Boolean(layout.expanded[chartId])}
                isHidden={Boolean(layout.hidden[chartId])}
                onToggleHidden={handleToggleHidden}
                onToggleExpanded={handleToggleExpanded}
                onMove={(rowIdx, delta) => handleTabMove(sec.tab, rowIdx, delta)}
              />
            ))}
          </Reorder.Group>
        </div>
      ))}

      <div className="rounded-xl bg-elevated border border-line px-3.5 py-2.5 text-[11.5px] text-muted">
        <strong className="text-ink font-semibold">Feedback Tab:</strong> Includes your weekly Sunday check-in and Coach AI Q&amp;A automatically.
      </div>
    </section>
  );
}
