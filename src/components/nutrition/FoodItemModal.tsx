'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { PackagePlus, X } from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { NumericInput } from '@/components/ui/NumericInput';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { createClient } from '@/lib/supabase/client';
import { upsertFoodItem } from '@/lib/nutritionMutations';
import { kcalToKj, kjToKcal } from '@/lib/units';
import type { FoodItem } from '@/types/database';

const SERVING_UNITS = ['g', 'ml', 'scoop', 'slice', 'biscuit', 'piece', 'serving'];

export function FoodItemModal({
  isOpen,
  editingItem,
  onClose,
  onSaved,
}: {
  isOpen: boolean;
  editingItem: FoodItem | null;
  onClose: () => void;
  onSaved: (item: FoodItem) => void;
}) {
  const { userId } = useAppData();
  const { preferences } = usePreferences();

  const initialEnergyDisplay = editingItem
    ? preferences.primary_energy_unit === 'kj'
      ? Math.round(kcalToKj(Number(editingItem.energy_kcal) || 0))
      : Number(editingItem.energy_kcal) || 0
    : 150;

  const [name, setName] = useState(editingItem?.name ?? '');
  const [brand, setBrand] = useState(editingItem?.brand ?? '');
  const [servingSize, setServingSize] = useState(Number(editingItem?.serving_size ?? 100));
  const [servingUnit, setServingUnit] = useState(editingItem?.serving_unit ?? 'g');
  const [energyInput, setEnergyInput] = useState(initialEnergyDisplay);
  const [protein, setProtein] = useState(Number(editingItem?.protein_g ?? 10));
  const [carbs, setCarbs] = useState(Number(editingItem?.carbs_g ?? 20));
  const [fat, setFat] = useState(Number(editingItem?.fat_g ?? 3));
  const [micros, setMicros] = useState<Record<string, number>>(() => {
    const out: Record<string, number> = {};
    if (editingItem?.micros) {
      for (const [k, v] of Object.entries(editingItem.micros)) {
        const val = Number(v);
        if (Number.isFinite(val)) out[k] = val;
      }
    }
    return out;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const baseKcalPreview =
    preferences.primary_energy_unit === 'kj'
      ? kjToKcal(Math.max(0, energyInput || 0))
      : Math.max(0, energyInput || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Ingredient name is required.');
      return;
    }
    setSaving(true);
    setError(null);

    try {
      const supabase = createClient();
      const saved = await upsertFoodItem(supabase, userId, {
        id: editingItem?.id,
        name,
        brand,
        serving_size: servingSize || 100,
        serving_unit: servingUnit,
        energy_kcal: Number(baseKcalPreview.toFixed(2)),
        protein_g: protein || 0,
        carbs_g: carbs || 0,
        fat_g: fat || 0,
        micros,
      });

      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save ingredient.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
      >
        <motion.div
          initial={{ y: 36, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 36, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl bg-surface border border-line-strong p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PackagePlus className="w-4 h-4 text-accent" />
              <h2 className="text-[15px] font-semibold text-ink">
                {editingItem ? 'Edit Ingredient' : 'New Ingredient'}
              </h2>
            </div>
            <button type="button" onClick={onClose} className="text-muted hover:text-ink">
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name (e.g. Weet-Bix, Lite Milk, Chicken Breast)"
              className="w-full h-10 px-3 rounded-xl bg-canvas border border-line-strong text-[13px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent/60"
            />

            <div className="grid grid-cols-12 gap-2">
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Brand (optional)"
                className="col-span-6 h-10 px-3 rounded-xl bg-canvas border border-line text-[13px] text-ink placeholder:text-muted/60 focus:outline-none"
              />
              <NumericInput
                min={0.01}
                max={10000}
                decimals={2}
                value={servingSize}
                fallback={servingSize}
                placeholder="100"
                aria-label="Serving size"
                onLiveChange={setServingSize}
                onCommit={setServingSize}
                className="col-span-3 h-10 px-2.5 rounded-xl bg-canvas border border-line text-[13px] font-mono text-ink focus:outline-none tabular-nums"
              />
              <select
                value={servingUnit}
                onChange={(e) => setServingUnit(e.target.value)}
                className="col-span-3 h-10 px-2 rounded-xl bg-canvas border border-line text-[12px] font-mono text-ink focus:outline-none"
              >
                {SERVING_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-canvas border border-line p-2.5">
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[10px] font-mono uppercase text-muted">
                    Energy ({preferences.primary_energy_unit === 'kj' ? 'kJ' : 'kcal'})
                  </label>
                  {preferences.show_kcal && preferences.show_kj && (
                    <UnitDisplay type="energy" value={baseKcalPreview} className="text-[10px]" />
                  )}
                </div>
                <NumericInput
                  min={0}
                  max={100000}
                  decimals={1}
                  value={energyInput}
                  fallback={energyInput}
                  aria-label="Ingredient energy"
                  onLiveChange={setEnergyInput}
                  onCommit={setEnergyInput}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                />
              </div>

              <div className="rounded-xl bg-canvas border border-line p-2.5">
                <label className="block text-[10px] font-mono uppercase text-accent mb-0.5">
                  Protein (g)
                </label>
                <NumericInput
                  min={0}
                  max={2000}
                  decimals={1}
                  value={protein}
                  fallback={protein}
                  aria-label="Ingredient protein"
                  onLiveChange={setProtein}
                  onCommit={setProtein}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                />
              </div>

              <div className="rounded-xl bg-canvas border border-line p-2.5">
                <label className="block text-[10px] font-mono uppercase text-positive mb-0.5">
                  Carbs (g)
                </label>
                <NumericInput
                  min={0}
                  max={2000}
                  decimals={1}
                  value={carbs}
                  fallback={carbs}
                  aria-label="Ingredient carbs"
                  onLiveChange={setCarbs}
                  onCommit={setCarbs}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                />
              </div>

              <div className="rounded-xl bg-canvas border border-line p-2.5">
                <label className="block text-[10px] font-mono uppercase text-danger mb-0.5">
                  Fat (g)
                </label>
                <NumericInput
                  min={0}
                  max={2000}
                  decimals={1}
                  value={fat}
                  fallback={fat}
                  aria-label="Ingredient fat"
                  onLiveChange={setFat}
                  onCommit={setFat}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                />
              </div>
            </div>

            {(preferences.custom_nutrients ?? []).length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {preferences.custom_nutrients.map((def) => {
                  const val = micros[def.key] ?? 0;
                  return (
                    <div
                      key={def.key}
                      className="rounded-xl bg-canvas border border-line p-2.5"
                    >
                      <label className="block text-[10px] font-mono uppercase text-muted mb-0.5">
                        {def.label} ({def.unit})
                      </label>
                      <NumericInput
                        min={0}
                        max={10000}
                        decimals={1}
                        value={val}
                        fallback={val}
                        aria-label={`Ingredient ${def.label}`}
                        onLiveChange={(v) => setMicros((prev) => ({ ...prev, [def.key]: v }))}
                        onCommit={(v) => setMicros((prev) => ({ ...prev, [def.key]: v }))}
                        className="w-full bg-transparent text-[14px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full h-11 rounded-xl bg-accent text-on-accent text-[14px] font-semibold disabled:opacity-60"
            >
              {saving ? 'Saving…' : editingItem ? 'Save Ingredient' : 'Create Ingredient'}
            </button>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
