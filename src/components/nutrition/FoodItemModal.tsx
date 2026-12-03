'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { PackagePlus, X } from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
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
  const { preferences } = usePreferences();

  const initialEnergyDisplay = editingItem
    ? preferences.primary_energy_unit === 'kj'
      ? Math.round(kcalToKj(Number(editingItem.energy_kcal) || 0))
      : Number(editingItem.energy_kcal) || 0
    : 150;

  const [name, setName] = useState(editingItem?.name ?? '');
  const [brand, setBrand] = useState(editingItem?.brand ?? '');
  const [servingSize, setServingSize] = useState(
    String(editingItem?.serving_size ?? 100)
  );
  const [servingUnit, setServingUnit] = useState(editingItem?.serving_unit ?? 'g');
  const [energyInput, setEnergyInput] = useState(String(initialEnergyDisplay));
  const [protein, setProtein] = useState(String(editingItem?.protein_g ?? 10));
  const [carbs, setCarbs] = useState(String(editingItem?.carbs_g ?? 20));
  const [fat, setFat] = useState(String(editingItem?.fat_g ?? 3));
  const [micros, setMicros] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    if (editingItem?.micros) {
      for (const [k, v] of Object.entries(editingItem.micros)) {
        out[k] = String(v);
      }
    }
    return out;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const baseKcalPreview =
    preferences.primary_energy_unit === 'kj'
      ? kjToKcal(Math.max(0, Number(energyInput) || 0))
      : Math.max(0, Number(energyInput) || 0);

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
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const parsedMicros: Record<string, number> = {};
      for (const [k, raw] of Object.entries(micros)) {
        const val = Number(raw);
        if (Number.isFinite(val) && val >= 0 && raw.trim() !== '') {
          parsedMicros[k] = val;
        }
      }

      const saved = await upsertFoodItem(supabase, user.id, {
        id: editingItem?.id,
        name,
        brand,
        serving_size: Number(servingSize) || 100,
        serving_unit: servingUnit,
        energy_kcal: Number(baseKcalPreview.toFixed(2)),
        protein_g: Number(protein) || 0,
        carbs_g: Number(carbs) || 0,
        fat_g: Number(fat) || 0,
        micros: parsedMicros,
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
        className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
      >
        <motion.div
          initial={{ y: 36, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 36, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl bg-[#141418] border border-white/[0.10] p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PackagePlus className="w-4 h-4 text-[#00E5FF]" />
              <h2 className="text-[15px] font-semibold text-[#F5F5F7]">
                {editingItem ? 'Edit Ingredient' : 'New Ingredient'}
              </h2>
            </div>
            <button type="button" onClick={onClose} className="text-[#8E8E98]">
              <X className="w-4 h-4" />
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/35 px-3 py-2 text-[12px] text-[#FF5A5F]">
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
              className="w-full h-10 px-3 rounded-xl bg-[#0A0A0C] border border-white/[0.09] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E98]/60 focus:outline-none focus:border-[#00E5FF]/60"
            />

            <div className="grid grid-cols-12 gap-2">
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Brand (optional)"
                className="col-span-6 h-10 px-3 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E98]/60 focus:outline-none"
              />
              <input
                type="number"
                step="any"
                min="0.01"
                value={servingSize}
                onChange={(e) => setServingSize(e.target.value)}
                placeholder="100"
                className="col-span-3 h-10 px-2.5 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[13px] font-mono text-[#F5F5F7] focus:outline-none"
              />
              <select
                value={servingUnit}
                onChange={(e) => setServingUnit(e.target.value)}
                className="col-span-3 h-10 px-2 rounded-xl bg-[#0A0A0C] border border-white/[0.08] text-[12px] font-mono text-[#F5F5F7] focus:outline-none"
              >
                {SERVING_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5">
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[10px] font-mono uppercase text-[#8E8E98]">
                    Energy ({preferences.primary_energy_unit === 'kj' ? 'kJ' : 'kcal'})
                  </label>
                  {preferences.show_kcal && preferences.show_kj && (
                    <UnitDisplay type="energy" value={baseKcalPreview} className="text-[10px]" />
                  )}
                </div>
                <input
                  type="number"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  value={energyInput}
                  onChange={(e) => setEnergyInput(e.target.value)}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                />
              </div>

              <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5">
                <label className="block text-[10px] font-mono uppercase text-[#00E5FF] mb-0.5">
                  Protein (g)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  value={protein}
                  onChange={(e) => setProtein(e.target.value)}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                />
              </div>

              <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5">
                <label className="block text-[10px] font-mono uppercase text-[#B8FF3B] mb-0.5">
                  Carbs (g)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  value={carbs}
                  onChange={(e) => setCarbs(e.target.value)}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                />
              </div>

              <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5">
                <label className="block text-[10px] font-mono uppercase text-[#FF5A5F] mb-0.5">
                  Fat (g)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  value={fat}
                  onChange={(e) => setFat(e.target.value)}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                />
              </div>
            </div>

            {(preferences.custom_nutrients ?? []).length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {preferences.custom_nutrients.map((def) => (
                  <div
                    key={def.key}
                    className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5"
                  >
                    <label className="block text-[10px] font-mono uppercase text-[#8E8E98] mb-0.5">
                      {def.label} ({def.unit})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      inputMode="decimal"
                      placeholder="0"
                      value={micros[def.key] ?? ''}
                      onChange={(e) =>
                        setMicros((prev) => ({ ...prev, [def.key]: e.target.value }))
                      }
                      className="w-full bg-transparent text-[14px] font-mono font-semibold text-[#F5F5F7] focus:outline-none tabular-nums"
                    />
                  </div>
                ))}
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full h-11 rounded-xl bg-[#00E5FF] text-[#0A0A0C] text-[14px] font-semibold disabled:opacity-60"
            >
              {saving ? 'Saving…' : editingItem ? 'Save Ingredient' : 'Create Ingredient'}
            </button>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
