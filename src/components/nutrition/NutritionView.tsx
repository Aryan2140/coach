'use client';

import React, { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Flame, Plus, X } from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { createClient } from '@/lib/supabase/client';
import { kjToKcal } from '@/lib/units';
import type { NutritionLog } from '@/types/database';

export function NutritionView({ initialLogs }: { initialLogs: NutritionLog[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { preferences } = usePreferences();

  const showLogSheet = searchParams.get('action') === 'log';

  const [logs, setLogs] = useState<NutritionLog[]>(initialLogs);
  const [label, setLabel] = useState('');
  const [energyInput, setEnergyInput] = useState('550');
  const [proteinInput, setProteinInput] = useState('45');
  const [carbsInput, setCarbsInput] = useState('55');
  const [fatInput, setFatInput] = useState('15');
  const [isEstimated, setIsEstimated] = useState(false);
  const [saving, setSaving] = useState(false);

  const totalKcal = logs.reduce((acc, l) => acc + Number(l.energy_kcal || 0), 0);
  const totalP = logs.reduce((acc, l) => acc + Number(l.protein_g || 0), 0);
  const totalC = logs.reduce((acc, l) => acc + Number(l.carbs_g || 0), 0);
  const totalF = logs.reduce((acc, l) => acc + Number(l.fat_g || 0), 0);

  const closeSheet = () => {
    router.replace('/nutrition');
  };

  const handleLogMacros = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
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

      const { data, error } = await supabase
        .from('nutrition_logs')
        .insert({
          user_id: user.id,
          logged_date: new Date().toISOString().slice(0, 10),
          entry_type: 'macro_log',
          label: label.trim(),
          energy_kcal: Number(baseKcal.toFixed(2)),
          protein_g: Math.max(0, Number(proteinInput) || 0),
          carbs_g: Math.max(0, Number(carbsInput) || 0),
          fat_g: Math.max(0, Number(fatInput) || 0),
          is_estimated: isEstimated,
        })
        .select('*')
        .single<NutritionLog>();

      if (!error && data) {
        setLogs((prev) => [data, ...prev]);
        setLabel('');
        closeSheet();
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Nutrition"
      subtitle={`Mode: ${preferences.nutrition_mode === 'meal_plan' ? 'Daily Meal Builder' : 'Overall Macros Only'}`}
      rightSlot={
        <button
          type="button"
          onClick={() => router.push('/nutrition?action=log')}
          className="h-8 px-2.5 rounded-lg bg-[#FF5A5F]/15 border border-[#FF5A5F]/40 text-[#FF5A5F] text-[11px] font-mono font-medium inline-flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Log</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* Summary Card */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
              Today&apos;s Intake
            </span>
            <span className="text-[11px] font-mono text-[#B8FF3B]">
              Target <UnitDisplay type="energy" value={preferences.daily_energy_target_kcal} className="text-[11px]" />
            </span>
          </div>

          <UnitDisplay
            type="energy"
            value={totalKcal}
            primaryClassName="text-2xl font-mono font-semibold text-[#F5F5F7] tabular-nums"
            secondaryClassName="text-sm font-mono text-[#8E8E98] tabular-nums"
          />

          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Protein', val: totalP, target: preferences.daily_protein_target_g, color: '#00E5FF' },
              { label: 'Carbs', val: totalC, target: preferences.daily_carbs_target_g, color: '#B8FF3B' },
              { label: 'Fat', val: totalF, target: preferences.daily_fat_target_g, color: '#FF5A5F' },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-xl bg-[#0A0A0C] border border-white/[0.06] p-2.5"
              >
                <div className="text-[10px] font-mono uppercase" style={{ color: m.color }}>
                  {m.label}
                </div>
                <div className="text-[14px] font-mono font-semibold text-[#F5F5F7] mt-0.5 tabular-nums">
                  {Math.round(m.val)}/{Math.round(m.target)}g
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Daily Log Entries */}
        <section className="rounded-2xl bg-[#141418] border border-white/[0.08] p-4 space-y-2.5">
          <div className="text-[12px] font-mono uppercase tracking-wider text-[#8E8E98]">
            Logged Entries ({logs.length})
          </div>

          {logs.length === 0 ? (
            <div className="rounded-xl bg-[#0A0A0C] border border-dashed border-white/[0.10] p-4 text-[12px] text-[#8E8E98] flex items-center justify-between">
              <span>No entries logged today.</span>
              <button
                type="button"
                onClick={() => router.push('/nutrition?action=log')}
                className="text-[#FF5A5F] font-mono"
              >
                + Log Meal
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {logs.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#0A0A0C] border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-medium text-[#F5F5F7] truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] font-mono text-[#8E8E98]">
                      P {Math.round(item.protein_g)}g · C {Math.round(item.carbs_g)}g · F{' '}
                      {Math.round(item.fat_g)}g{item.is_estimated ? ' · EST' : ''}
                    </div>
                  </div>
                  <UnitDisplay
                    type="energy"
                    value={Number(item.energy_kcal)}
                    className="text-[13px] shrink-0"
                  />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Log Custom Meal / Macros Sheet */}
      <AnimatePresence>
        {showLogSheet && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeSheet}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          >
            <motion.div
              initial={{ y: 36, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 36, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl bg-[#141418] border border-white/[0.10] p-5 space-y-4"
            >
              <form onSubmit={handleLogMacros} className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Flame className="w-4 h-4 text-[#FF5A5F]" />
                    <h2 className="text-[15px] font-semibold text-[#F5F5F7]">
                      Log Custom Meal / Macros
                    </h2>
                  </div>
                  <button type="button" onClick={closeSheet} className="text-[#8E8E98]">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <input
                  type="text"
                  required
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Chicken Rice Bowl, Whey Shake…"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#0A0A0C] border border-white/[0.09] text-[14px] text-[#F5F5F7] focus:outline-none focus:border-[#FF5A5F]"
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3">
                    <label className="block text-[10px] font-mono uppercase text-[#8E8E98] mb-1">
                      Energy ({preferences.primary_energy_unit === 'kj' ? 'kJ' : 'kcal'})
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={energyInput}
                      onChange={(e) => setEnergyInput(e.target.value)}
                      className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                    />
                  </div>
                  <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3">
                    <label className="block text-[10px] font-mono uppercase text-[#00E5FF] mb-1">
                      Protein (g)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      value={proteinInput}
                      onChange={(e) => setProteinInput(e.target.value)}
                      className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                    />
                  </div>
                  <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3">
                    <label className="block text-[10px] font-mono uppercase text-[#B8FF3B] mb-1">
                      Carbs (g)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      value={carbsInput}
                      onChange={(e) => setCarbsInput(e.target.value)}
                      className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                    />
                  </div>
                  <div className="rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3">
                    <label className="block text-[10px] font-mono uppercase text-[#FF5A5F] mb-1">
                      Fat (g)
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      value={fatInput}
                      onChange={(e) => setFatInput(e.target.value)}
                      className="w-full bg-transparent text-[15px] font-mono font-semibold text-[#F5F5F7] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsEstimated((prev) => !prev)}
                  className={`w-full h-10 px-3.5 rounded-xl border text-[12px] font-mono flex items-center justify-between ${
                    isEstimated
                      ? 'bg-[#B8FF3B]/10 border-[#B8FF3B]/40 text-[#B8FF3B]'
                      : 'bg-[#0A0A0C] border-white/[0.08] text-[#8E8E98]'
                  }`}
                >
                  <span>Mark as Estimated</span>
                  <span>{isEstimated ? 'TRUE' : 'FALSE'}</span>
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full h-11 rounded-xl bg-[#FF5A5F] text-[#0A0A0C] text-[14px] font-semibold"
                >
                  {saving ? 'Logging…' : 'Save Entry'}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );
}
