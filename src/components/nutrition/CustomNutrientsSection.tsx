'use client';

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { NumericInput } from '@/components/ui/NumericInput';
import { ACCENT_OPTIONS, accentColorVar, nextAccentColor } from '@/lib/accentColors';
import { formatNumber } from '@/lib/units';
import type { AccentColor, CustomNutrientDefinition } from '@/types/database';

export function CustomNutrientsSection() {
  const { preferences, updatePreferences } = usePreferences();

  const [newLabel, setNewLabel] = useState('');
  const [newUnit, setNewUnit] = useState('g');
  const [newTarget, setNewTarget] = useState(35);
  const [newColor, setNewColor] = useState<AccentColor>('cyan');

  const fiberItem = (preferences.custom_nutrients ?? []).find((n) => n.key === 'fiber');
  const fiberTracked = Boolean(fiberItem);

  const handleToggleFiber = async () => {
    const current = preferences.custom_nutrients ?? [];
    if (fiberTracked) {
      await updatePreferences({
        custom_nutrients: current.filter((n) => n.key !== 'fiber'),
      });
    } else {
      await updatePreferences({
        custom_nutrients: [
          ...current,
          { key: 'fiber', label: 'Fibre', unit: 'g', target: 35, color: 'lime' },
        ],
      });
    }
  };

  const handleUpdateNutrient = async (
    key: string,
    patch: Partial<Pick<CustomNutrientDefinition, 'target' | 'color'>>
  ) => {
    const updated = (preferences.custom_nutrients ?? []).map((item) =>
      item.key === key ? { ...item, ...patch } : item
    );
    await updatePreferences({ custom_nutrients: updated });
  };

  const handleAddCustomNutrient = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = newLabel.trim();
    if (!cleanLabel) return;
    const key = cleanLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!key) return;

    const existing = preferences.custom_nutrients ?? [];
    if (existing.some((n) => n.key === key)) return;

    const item: CustomNutrientDefinition = {
      key,
      label: cleanLabel,
      unit: newUnit.trim() || 'g',
      target: Math.max(0, newTarget || 0),
      color: newColor,
    };

    await updatePreferences({ custom_nutrients: [...existing, item] });
    setNewLabel('');
  };

  const handleRemoveCustomNutrient = async (key: string) => {
    await updatePreferences({
      custom_nutrients: (preferences.custom_nutrients ?? []).filter((n) => n.key !== key),
    });
  };

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] text-muted">
          Track extra nutrients
        </span>
        <button
          type="button"
          aria-pressed={fiberTracked}
          onClick={handleToggleFiber}
          className={`px-3.5 min-h-12 rounded-xl border text-[12px] font-medium transition-colors tabular-nums ${
            fiberTracked
              ? 'bg-accent-tint border-positive/45 text-positive font-semibold'
              : 'bg-elevated border-line text-muted'
          }`}
        >
          {fiberItem
            ? `Fibre: On (${formatNumber(fiberItem.target, 0)}${fiberItem.unit})`
            : '+ Fibre'}
        </button>
      </div>

      {(preferences.custom_nutrients ?? []).length > 0 && (
        <div className="space-y-2">
          {preferences.custom_nutrients.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-2 pl-3 pr-1 py-1.5 rounded-xl bg-elevated border border-line"
            >
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateNutrient(item.key, {
                      color: nextAccentColor(item.color),
                    })
                  }
                  aria-label={`Change ${item.label} color`}
                  className="w-10 h-12 rounded-lg flex items-center justify-center shrink-0"
                >
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: accentColorVar(item.color) }}
                  />
                </button>
                <span className="text-[13px] font-medium text-ink truncate">
                  {item.label}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <div className="inline-flex items-center gap-1 rounded-lg bg-surface border border-line px-2.5 h-12">
                  <NumericInput
                    min={0}
                    max={10000}
                    decimals={1}
                    value={Number(item.target)}
                    fallback={Number(item.target)}
                    aria-label={`${item.label} target`}
                    onCommit={(val) => void handleUpdateNutrient(item.key, { target: val })}
                    className="w-14 bg-transparent text-right text-[13px] font-semibold text-ink focus:outline-none tabular-nums"
                  />
                  <span className="text-[12px] text-muted">{item.unit}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveCustomNutrient(item.key)}
                  aria-label={`Remove ${item.label}`}
                  className="w-12 h-12 rounded-lg flex items-center justify-center text-muted hover:text-danger"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleAddCustomNutrient} className="space-y-2.5 pt-1">
        <div className="grid grid-cols-12 gap-2">
          <input
            type="text"
            aria-label="New nutrient name"
            placeholder="Nutrient (e.g. Sodium)"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            className="col-span-6 h-12 px-3 rounded-xl bg-elevated border border-line text-[13px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent"
          />
          <NumericInput
            min={0}
            max={10000}
            decimals={1}
            value={newTarget}
            fallback={newTarget}
            placeholder="Target"
            aria-label="New nutrient target"
            onLiveChange={setNewTarget}
            onCommit={setNewTarget}
            className="col-span-3 h-12 px-2.5 rounded-xl bg-elevated border border-line text-[14px] text-ink focus:outline-none tabular-nums"
          />
          <input
            type="text"
            aria-label="New nutrient unit"
            placeholder="g/mg"
            value={newUnit}
            onChange={(e) => setNewUnit(e.target.value)}
            className="col-span-3 h-12 px-2.5 rounded-xl bg-elevated border border-line text-[13px] text-ink focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {ACCENT_OPTIONS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={newColor === c.id}
                onClick={() => setNewColor(c.id)}
                aria-label={`Color ${c.label}`}
                className={`w-10 h-12 rounded-xl border flex items-center justify-center ${
                  newColor === c.id
                    ? 'border-accent bg-surface ring-1 ring-accent/30'
                    : 'border-line bg-elevated'
                }`}
              >
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.cssVar }} />
              </button>
            ))}
          </div>
          <button
            type="submit"
            className="h-12 px-4 rounded-xl bg-accent text-on-accent text-[13px] font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </div>
      </form>
    </div>
  );
}
