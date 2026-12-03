'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Edit3, Trash2, X } from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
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
  const { preferences } = usePreferences();

  const [label, setLabel] = useState(log?.label ?? '');
  const [energyInput, setEnergyInput] = useState(() =>
    log
      ? String(
          preferences.primary_energy_unit === 'kj'
            ? Math.round(kcalToKj(Number(log.energy_kcal) || 0))
            : Number(log.energy_kcal) || 0
        )
      : '0'
  );
  const [protein, setProtein] = useState(String(log?.protein_g ?? 0));
  const [carbs, setCarbs] = useState(String(log?.carbs_g ?? 0));
  const [fat, setFat] = useState(String(log?.fat_g ?? 0));
  const [micros, setMicros] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    if (log?.micros) {
      for (const [k, v] of Object.entries(log.micros)) {
        out[k] = String(v);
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
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const rawEnergy = Math.max(0, Number(energyInput) || 0);
      const baseKcal =
        preferences.primary_energy_unit === 'kj' ? kjToKcal(rawEnergy) : rawEnergy;

      const parsedMicros: Record<string, number> = {};
      for (const [k, raw] of Object.entries(micros)) {
        const val = Number(raw);
        if (Number.isFinite(val) && val >= 0 && raw.trim() !== '') {
          parsedMicros[k] = val;
        }
      }

      const updated = await updateNutritionLog(supabase, user.id, log.id, {
        label: label.trim() || log.label,
        energy_kcal: Number(baseKcal.toFixed(2)),
        protein_g: Math.max(0, Number(protein) || 0),
        carbs_g: Math.max(0, Number(carbs) || 0),
        fat_g: Math.max(0, Number(fat) || 0),
        micros: parsedMicros,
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
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      await deleteNutritionLog(supabase, user.id, log.id);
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
        className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
      >
        <motion.div
          initial={{ y: 32, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 32, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-2xl bg-[#141418] border border-white/[0.10] p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-[#00E5FF]" />
              <h2 className="text-[15px] font-semibold text-[#F5F5F7]">Edit Nutrition Log</h2>
            </div>
            <button type="button" onClick={onClose} className="text-[#8E8E98]">
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSave} className="space-y-3">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#0A0A0C] border border-white/[0.09] text-[13px] text-[#F5F5F7] focus:outline-none focus:border-[#00E5FF]"
            />

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5">
                <label className="block text-[10px] font-mono uppercase text-[#8E8E98]">
                  Energy ({preferences.primary_energy_unit === 'kj' ? 'kJ' : 'kcal'})
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  inputMode="numeric"
                  value={energyInput}
                  onChange={(e) => setEnergyInput(e.target.value)}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                />
              </div>
              <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5">
                <label className="block text-[10px] font-mono uppercase text-[#00E5FF]">
                  Protein (g)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={protein}
                  onChange={(e) => setProtein(e.target.value)}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                />
              </div>
              <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5">
                <label className="block text-[10px] font-mono uppercase text-[#B8FF3B]">
                  Carbs (g)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={carbs}
                  onChange={(e) => setCarbs(e.target.value)}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                />
              </div>
              <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-2.5">
                <label className="block text-[10px] font-mono uppercase text-[#FF5A5F]">
                  Fat (g)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={fat}
                  onChange={(e) => setFat(e.target.value)}
                  className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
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
                    <label className="block text-[10px] font-mono uppercase text-[#8E8E98]">
                      {def.label} ({def.unit})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={micros[def.key] ?? ''}
                      onChange={(e) =>
                        setMicros((prev) => ({ ...prev, [def.key]: e.target.value }))
                      }
                      className="w-full bg-transparent text-[14px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                    />
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setIsEstimated((p) => !p)}
              className={`w-full h-9 px-3 rounded-xl border text-[11px] font-mono flex items-center justify-between ${
                isEstimated
                  ? 'bg-[#B8FF3B]/10 border-[#B8FF3B]/45 text-[#B8FF3B]'
                  : 'bg-[#0A0A0C] border-white/[0.08] text-[#8E8E98]'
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
                className="h-11 px-4 rounded-xl bg-[#FF5A5F]/15 border border-[#FF5A5F]/40 text-[#FF5A5F] text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 h-11 rounded-xl bg-[#00E5FF] text-[#0A0A0C] text-[14px] font-semibold"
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
