'use client';

import React, { useState } from 'react';
import { PackagePlus } from 'lucide-react';
import { MacroInputsGrid } from '@/components/nutrition/MacroInputsGrid';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ModalSheet } from '@/components/ui/ModalSheet';
import { NumericInput } from '@/components/ui/NumericInput';
import {
  displayEnergyFromKcal,
  kcalFromDisplayEnergy,
  sanitizeMicrosRecord,
} from '@/lib/macroHelpers';
import { upsertFoodItem } from '@/lib/nutritionMutations';
import { createClient } from '@/lib/supabase/client';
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
    ? displayEnergyFromKcal(
        Number(editingItem.energy_kcal) || 0,
        preferences.primary_energy_unit
      )
    : 150;

  const [name, setName] = useState(editingItem?.name ?? '');
  const [brand, setBrand] = useState(editingItem?.brand ?? '');
  const [servingSize, setServingSize] = useState(Number(editingItem?.serving_size ?? 100));
  const [servingUnit, setServingUnit] = useState(editingItem?.serving_unit ?? 'g');
  const [energyInput, setEnergyInput] = useState(initialEnergyDisplay);
  const [protein, setProtein] = useState(Number(editingItem?.protein_g ?? 10));
  const [carbs, setCarbs] = useState(Number(editingItem?.carbs_g ?? 20));
  const [fat, setFat] = useState(Number(editingItem?.fat_g ?? 3));
  const [micros, setMicros] = useState<Record<string, number>>(() =>
    sanitizeMicrosRecord(
      editingItem?.micros ?? {},
      preferences.custom_nutrients ?? [],
      true
    )
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const baseKcalPreview = kcalFromDisplayEnergy(
    energyInput,
    preferences.primary_energy_unit
  );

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
        energy_kcal: baseKcalPreview,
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
    <ModalSheet
      isOpen={isOpen}
      onClose={onClose}
      title={editingItem ? 'Edit Ingredient' : 'New Ingredient'}
      icon={<PackagePlus className="w-4 h-4 text-accent shrink-0" />}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {error && (
          <div className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
            {error}
          </div>
        )}

        <input
          type="text"
          required
          aria-label="Ingredient name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name (e.g. Weet-Bix, Lite Milk, Chicken Breast)"
          className="w-full h-12 px-3.5 rounded-xl bg-elevated border border-line-strong text-[14px] text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent"
        />

        <div className="grid grid-cols-12 gap-2">
          <input
            type="text"
            aria-label="Brand"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            placeholder="Brand (optional)"
            className="col-span-6 h-12 px-3 rounded-xl bg-elevated border border-line text-[13px] text-ink placeholder:text-muted/60 focus:outline-none"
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
            className="col-span-3 h-12 px-2.5 rounded-xl bg-elevated border border-line text-[14px] font-medium text-ink focus:outline-none tabular-nums"
          />
          <select
            aria-label="Serving unit"
            value={servingUnit}
            onChange={(e) => setServingUnit(e.target.value)}
            className="col-span-3 h-12 px-2 rounded-xl bg-elevated border border-line text-[13px] font-medium text-ink focus:outline-none"
          >
            {SERVING_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        <MacroInputsGrid
          primaryEnergyUnit={preferences.primary_energy_unit}
          energy={energyInput}
          onEnergyChange={setEnergyInput}
          protein={protein}
          onProteinChange={setProtein}
          carbs={carbs}
          onCarbsChange={setCarbs}
          fat={fat}
          onFatChange={setFat}
          customNutrients={preferences.custom_nutrients ?? []}
          microValues={micros}
          onMicroChange={(k, v) => setMicros((prev) => ({ ...prev, [k]: v }))}
          ariaLabelPrefix="Ingredient"
          energyInteger={false}
          energyMax={100000}
          energyPreviewKcal={
            preferences.show_kcal && preferences.show_kj ? baseKcalPreview : undefined
          }
        />

        <button
          type="submit"
          disabled={saving}
          className="w-full h-12 rounded-xl bg-accent text-on-accent text-[14px] font-semibold disabled:opacity-60"
        >
          {saving ? 'Saving…' : editingItem ? 'Save Ingredient' : 'Create Ingredient'}
        </button>
      </form>
    </ModalSheet>
  );
}
