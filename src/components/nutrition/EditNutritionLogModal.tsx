'use client';

import React, { useState } from 'react';
import { Edit3, Trash2 } from 'lucide-react';
import { MacroInputsGrid } from '@/components/nutrition/MacroInputsGrid';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { ModalSheet } from '@/components/ui/ModalSheet';
import {
  displayEnergyFromKcal,
  kcalFromDisplayEnergy,
  sanitizeMicrosRecord,
} from '@/lib/macroHelpers';
import { deleteNutritionLog, updateNutritionLog } from '@/lib/nutritionMutations';
import { createClient } from '@/lib/supabase/client';
import type { NutritionLog } from '@/types/database';

export function EditNutritionLogModal({
  log,
  onClose,
  onUpdated,
  onDeleted,
}: {
  log: NutritionLog | null;
  onClose: () => void;
  onUpdated: (updated: NutritionLog) => void;
  onDeleted: (deletedId: string) => void;
}) {
  const { userId } = useAppData();
  const { preferences } = usePreferences();

  const [label, setLabel] = useState(log?.label ?? '');
  const [energyInput, setEnergyInput] = useState(() =>
    log
      ? displayEnergyFromKcal(
          Number(log.energy_kcal) || 0,
          preferences.primary_energy_unit
        )
      : 0
  );
  const [protein, setProtein] = useState(Number(log?.protein_g ?? 0));
  const [carbs, setCarbs] = useState(Number(log?.carbs_g ?? 0));
  const [fat, setFat] = useState(Number(log?.fat_g ?? 0));
  const [micros, setMicros] = useState<Record<string, number>>(() =>
    sanitizeMicrosRecord(log?.micros ?? {}, preferences.custom_nutrients ?? [], true)
  );
  const [isEstimated, setIsEstimated] = useState(Boolean(log?.is_estimated));
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!log) return;
    setSaving(true);
    try {
      const supabase = createClient();
      const baseKcal = kcalFromDisplayEnergy(
        energyInput,
        preferences.primary_energy_unit
      );

      const updated = await updateNutritionLog(supabase, userId, log.id, {
        label: label.trim() || log.label,
        energy_kcal: baseKcal,
        protein_g: Math.max(0, protein || 0),
        carbs_g: Math.max(0, carbs || 0),
        fat_g: Math.max(0, fat || 0),
        micros,
        is_estimated: isEstimated,
      });

      onUpdated(updated);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!log) return;
    setSaving(true);
    try {
      const supabase = createClient();
      await deleteNutritionLog(supabase, userId, log.id);
      onDeleted(log.id);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet
      isOpen={Boolean(log)}
      onClose={onClose}
      title="Edit Nutrition Log"
      icon={<Edit3 className="w-4 h-4 text-accent shrink-0" />}
    >
      <form onSubmit={handleSave} className="space-y-3">
        <input
          type="text"
          aria-label="Entry label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="w-full h-12 px-3.5 rounded-xl bg-elevated border border-line-strong text-[14px] text-ink focus:outline-none focus:border-accent"
        />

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
          ariaLabelPrefix="Log"
          energyInteger={false}
          energyMax={100000}
        />

        <button
          type="button"
          aria-pressed={isEstimated}
          onClick={() => setIsEstimated((p) => !p)}
          className={`w-full h-12 px-3.5 rounded-xl border text-[13px] font-medium flex items-center justify-between ${
            isEstimated
              ? 'bg-accent-tint border-positive/45 text-positive font-semibold'
              : 'bg-elevated border-line text-muted'
          }`}
        >
          <span>Estimated</span>
          <span>{isEstimated ? 'On' : 'Off'}</span>
        </button>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={handleDelete}
            className="h-12 px-4 rounded-xl bg-danger/15 border border-danger/40 text-danger text-[13px] font-medium inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 h-12 rounded-xl bg-accent text-on-accent text-[14px] font-semibold"
          >
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>
    </ModalSheet>
  );
}
