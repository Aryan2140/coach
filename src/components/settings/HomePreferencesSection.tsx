'use client';

import React, { useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  RotateCcw,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import {
  HOME_WIDGETS_META,
  moveHomeWidget,
  readHomeLayout,
  resetHomeLayout,
  writeHomeLayout,
  type HomeLayoutPreferences,
  type HomeWidgetId,
} from '@/lib/homeLayout';
import { emitFriendsUpdated } from '@/lib/useFriendsOverview';

function HomeWidgetReorderRow({
  widgetId,
  idx,
  total,
  isHidden,
  onToggleHidden,
  onMove,
}: {
  widgetId: HomeWidgetId;
  idx: number;
  total: number;
  isHidden: boolean;
  onToggleHidden: (widgetId: HomeWidgetId) => void;
  onMove: (idx: number, delta: -1 | 1) => void;
}) {
  const dragControls = useDragControls();
  const meta = HOME_WIDGETS_META[widgetId];

  return (
    <Reorder.Item
      value={widgetId}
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
            {isHidden ? 'Hidden from Home' : meta.description}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onToggleHidden(widgetId)}
          aria-label={`${isHidden ? 'Show' : 'Hide'} ${meta.label}`}
          title={isHidden ? 'Show on Home' : 'Hide from Home'}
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

export function HomePreferencesSection() {
  const { userId } = useAppData();
  const [layout, setLayout] = useState<HomeLayoutPreferences>(() =>
    readHomeLayout(userId)
  );

  const commitLayout = (next: HomeLayoutPreferences) => {
    const saved = writeHomeLayout(userId, next);
    setLayout(saved);
  };

  const handleToggleHidden = (widgetId: HomeWidgetId) => {
    const nextHidden = !layout.hidden[widgetId];
    commitLayout({
      ...layout,
      hidden: { ...layout.hidden, [widgetId]: nextHidden },
    });

    // Keep Friends widget setting synced with server preference
    if (widgetId === 'friends') {
      void fetch('/api/friends/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ home_friends_widget_enabled: !nextHidden }),
      }).then(() => emitFriendsUpdated());
    }
  };

  const handleMove = (idx: number, delta: -1 | 1) => {
    commitLayout({
      ...layout,
      order: moveHomeWidget(layout.order, idx, delta),
    });
  };

  const handleReset = () => {
    const defaults = resetHomeLayout(userId);
    setLayout(defaults);
    void fetch('/api/friends/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ home_friends_widget_enabled: true }),
    }).then(() => emitFriendsUpdated());
  };

  return (
    <section
      data-testid="settings-home-layout"
      className="rounded-2xl bg-surface border border-line p-4 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-semibold text-ink">
            Home Page Layout
          </h2>
          <p className="text-[11.5px] text-muted mt-0.5">
            Drag the 6-dot handle or tap arrows to reorder widgets. Hide any card you do not use.
          </p>
        </div>
        <button
          type="button"
          data-testid="reset-home-layout-btn"
          onClick={handleReset}
          className="h-9 px-3 rounded-xl bg-control border border-line text-[12px] font-medium text-muted hover:text-ink inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      <Reorder.Group
        axis="y"
        values={layout.order}
        onReorder={(nextOrder) => commitLayout({ ...layout, order: nextOrder })}
        className="space-y-2"
      >
        {layout.order.map((widgetId, idx) => (
          <HomeWidgetReorderRow
            key={widgetId}
            widgetId={widgetId}
            idx={idx}
            total={layout.order.length}
            isHidden={Boolean(layout.hidden[widgetId])}
            onToggleHidden={handleToggleHidden}
            onMove={handleMove}
          />
        ))}
      </Reorder.Group>
    </section>
  );
}
