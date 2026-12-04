'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Edit3, Trash2, X } from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { NumericInput } from '@/components/ui/NumericInput';
import { createClient } from '@/lib/supabase/client';
import { deleteNutritionLog, updateNutritionLog } from '@/lib/nutritionMutations';
import { kcalToKj, kjToKcal } from '@/lib/units';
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
      ? preferences.primary_energy_unit === 'kj'
        ? Math.round(kcalToKj(Number(log.energy_kcal) || 0))
        : Number(log.energy_kcal) || 0
      : 0
  );
  const [protein, setProtein] = useState(Number(log?.protein_g ?? 0));
  const [carbs, setCarbs] = useState(Number(log?.carbs_g ?? 0));
  const [fat, setFat] = useState(Number(log?.fat_g ?? 0));
  const [micros, setMicros] = useState<Record<string, number>>(() => {
    const out: Record<string, number> = {};
    if (log?.micros) {
      for (const [k, v] of Object.entries(log.micros)) {
        const val = Number(v);
        if (Number.isFinite(val)) out[k] = val;
      }
    }
    return out;
  });
  const [isEstimated, setIsEstimated] = useState(Boolean(log?.is_estimated));
  const [saving, setSaving] = useState(false);

  if (!log) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const supabase = createClient();
      const rawEnergy = Math.max(0, energyInput || 0);
      const baseKcal =
        preferences.primary_energy_unit === 'kj' ? kjToKcal(rawEnergy) : rawEnergy;

      const updated = await updateNutritionLog(supabase, userId, log.id, {
        label: label.trim() || log.label,
        energy_kcal: Number(baseKcal.toFixed(2)),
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
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
      >
        <motion.div
          initial={{ y: 32, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 32, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-2xl bg-surface border border-line-strong p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-accent" />
              <h2 className="text-[15px] font-semibold text-ink">Edit Nutrition Log</h2>
            </div>
            <button type="button" onClick={onClose} className="text-muted hover:text-ink">
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSave} className="space-y-3">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-canvas border border-line-strong text-[13px] text-ink focus:outline-none focus:border-accent"
            />

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-canvas border border-line p-2.5">
                <label className="block text-[10px] font-mono uppercase text-muted">
                  Energy ({preferences.primary_energy_unit === 'kj' ? 'kJ' : 'kcal'})
                </label>
                <NumericInput
                  min={0}
                  max={100000}
                  decimals={1}
                  value={energyInput}
                  fallback={energyInput}
                  aria-label="Log energy"
                  onLiveChange={setEnergyInput}
                  onCommit={setEnergyInput}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                />
              </div>
              <div className="rounded-xl bg-canvas border border-line p-2.5">
                <label className="block text-[10px] font-mono uppercase text-accent">
                  Protein (g)
                </label>
                <NumericInput
                  min={0}
                  max={2000}
                  decimals={1}
                  value={protein}
                  fallback={protein}
                  aria-label="Log protein"
                  onLiveChange={setProtein}
                  onCommit={setProtein}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                />
              </div>
              <div className="rounded-xl bg-canvas border border-line p-2.5">
                <label className="block text-[10px] font-mono uppercase text-positive">
                  Carbs (g)
                </label>
                <NumericInput
                  min={0}
                  max={2000}
                  decimals={1}
                  value={carbs}
                  fallback={carbs}
                  aria-label="Log carbs"
                  onLiveChange={setCarbs}
                  onCommit={setCarbs}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-ink focus:outline-none tabular-nums"
                />
              </div>
              <div className="rounded-xl bg-canvas border border-line p-2.5">
                <label className="block text-[10px] font-mono uppercase text-danger">
                  Fat (g)
                </label>
                <NumericInput
                  min={0}
                  max={2000}
                  decimals={1}
                  value={fat}
                  fallback={fat}
                  aria-label="Log fat"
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
                      <label className="block text-[10px] font-mono uppercase text-muted">
                        {def.label} ({def.unit})
                      </label>
                      <NumericInput
                        min={0}
                        max={10000}
                        decimals={1}
                        value={val}
                        fallback={val}
                        aria-label={`Log ${def.label}`}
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
              type="button"
              onClick={() => setIsEstimated((p) => !p)}
              className={`w-full h-9 px-3 rounded-xl border text-[11px] font-mono flex items-center justify-between ${
                isEstimated
                  ? 'bg-positive/10 border-positive/45 text-positive'
                  : 'bg-canvas border-line text-muted'
              }`}
            >
              <span>Mark as Estimated</span>
              <span>{isEstimated ? 'TRUE' : 'FALSE'}</span>
            </button>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="h-11 px-4 rounded-xl bg-danger/15 border border-danger/40 text-danger text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 h-11 rounded-xl bg-accent text-on-accent text-[14px] font-semibold"
              >
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
