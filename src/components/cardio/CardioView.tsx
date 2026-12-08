'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Check,
  Minus,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { AppShell } from '@/components/shell/AppShell';
import { useAppData } from '@/components/providers/AppDataProvider';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import { UnitDisplay } from '@/components/ui/UnitDisplay';
import { createClient } from '@/lib/supabase/client';
import {
  CARDIO_MODALITIES,
  type CardioTimerMode,
  type CardioTimerState,
  adjustTargetSeconds,
  clearCardioTimerState,
  computeElapsedMs,
  computeRemainingMs,
  createDefaultCardioTimerState,
  estimateCardioKcal,
  formatDurationClock,
  getModalityMeta,
  kmToMiles,
  kmhToMph,
  milesToKm,
  mphToKmh,
  pauseTimer,
  readCardioTimerState,
  resetTimer,
  splitCardioPreset,
  startTimer,
  writeCardioTimerState,
} from '@/lib/cardio';
import type { CardioLog, CardioModality, SessionType } from '@/types/database';

export function CardioView() {
  const { userId, splits } = useAppData();
  const { preferences } = usePreferences();
  const searchParams = useSearchParams();
  const useImperial = preferences.primary_mass_unit === 'lbs';

  const [timer, setTimer] = useState<CardioTimerState>(() => {
    const saved = userId ? readCardioTimerState(userId) : null;
    if (saved?.running) return saved;

    const splitId = searchParams.get('split');
    const modeParam = (searchParams.get('mode') === 'short'
      ? 'short'
      : 'regular') as SessionType;
    if (splitId) {
      const split = splits.find((s) => s.id === splitId);
      if (split) {
        const preset = splitCardioPreset(split, modeParam);
        return createDefaultCardioTimerState({
          mode: 'countdown',
          targetSeconds: preset.durationMinutes * 60,
          modality: preset.modality,
          inclinePercent: preset.inclinePercent,
          speedKmh: preset.speedKmh,
          resistanceLevel: preset.resistanceLevel,
          splitId: preset.splitId,
          notes: preset.notes,
        });
      }
    }
    return saved ?? createDefaultCardioTimerState();
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [logs, setLogs] = useState<CardioLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(() => {
    const splitId = searchParams.get('split');
    if (!splitId) return null;
    const split = splits.find((s) => s.id === splitId);
    return split ? `Loaded ${split.name} cardio finisher` : null;
  });
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editMinutes, setEditMinutes] = useState<number>(15);
  const [editNotes, setEditNotes] = useState<string>('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [editingDuration, setEditingDuration] = useState(false);
  const [hoursDraft, setHoursDraft] = useState('0');
  const [minutesDraft, setMinutesDraft] = useState('30');
  const [secondsDraft, setSecondsDraft] = useState('0');
  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const holdTimeoutRef = useRef<number | null>(null);
  const holdIntervalRef = useRef<number | null>(null);

  const stopStepHold = useCallback(() => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  useEffect(() => stopStepHold, [stopStepHold]);

  const stepTargetMinutes = useCallback(
    (deltaMinutes: number) => {
      setTimer((prev) => adjustTargetSeconds(prev, deltaMinutes * 60));
    },
    []
  );

  const startStepHold = useCallback(
    (deltaMinutes: number) => {
      stopStepHold();
      stepTargetMinutes(deltaMinutes);
      holdTimeoutRef.current = window.setTimeout(() => {
        holdIntervalRef.current = window.setInterval(() => {
          stepTargetMinutes(deltaMinutes);
        }, 90);
      }, 360);
    },
    [stepTargetMinutes, stopStepHold]
  );

  const commitDurationDraft = useCallback(() => {
    const rawH = Number.parseInt(hoursDraft || '0', 10);
    const rawM = Number.parseInt(minutesDraft || '0', 10);
    const rawS = Number.parseInt(secondsDraft || '0', 10);
    const h = Number.isFinite(rawH) ? Math.max(0, Math.min(23, rawH)) : 0;
    const m = Number.isFinite(rawM) ? Math.max(0, Math.min(59, rawM)) : 0;
    const s = Number.isFinite(rawS) ? Math.max(0, Math.min(59, rawS)) : 0;
    const totalSeconds = Math.max(5, h * 3600 + m * 60 + s);
    setTimer((prev) => ({
      ...prev,
      targetSeconds: totalSeconds,
      accumulatedMs: 0,
      startedAtIso: null,
      running: false,
    }));
    setEditingDuration(false);
  }, [hoursDraft, minutesDraft, secondsDraft]);

  useEffect(() => {
    if (!editingDuration) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (
        editorContainerRef.current &&
        !editorContainerRef.current.contains(e.target as Node)
      ) {
        commitDurationDraft();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [editingDuration, commitDurationDraft]);

  // Auto-clear reset confirmation after 4 seconds
  useEffect(() => {
    if (!confirmReset) return;
    const id = window.setTimeout(() => setConfirmReset(false), 4000);
    return () => window.clearTimeout(id);
  }, [confirmReset]);

  // Persist timer state changes
  useEffect(() => {
    if (!userId) return;
    writeCardioTimerState(userId, timer);
  }, [userId, timer]);

  // Tick every 250ms while running
  useEffect(() => {
    if (!timer.running) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [timer.running]);

  // Fetch recent cardio logs
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    const load = async () => {
      setLoadingLogs(true);
      try {
        const supabase = createClient();
        const { data } = await supabase
          .from('cardio_logs')
          .select('*')
          .eq('user_id', userId)
          .order('logged_at', { ascending: false })
          .limit(20);
        if (!cancelled && data) {
          setLogs(data as CardioLog[]);
        }
      } finally {
        if (!cancelled) setLoadingLogs(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const elapsedMs = computeElapsedMs(timer, nowMs);
  const remainingMs = computeRemainingMs(timer, nowMs);
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const displaySeconds =
    timer.mode === 'countdown'
      ? Math.ceil(remainingMs / 1000)
      : elapsedSeconds;

  const estimatedKcal = useMemo(() => {
    const calcSeconds =
      elapsedSeconds > 0
        ? elapsedSeconds
        : timer.mode === 'countdown'
          ? timer.targetSeconds
          : 0;
    return estimateCardioKcal({
      modality: timer.modality,
      durationSeconds: calcSeconds,
      inclinePercent: timer.inclinePercent,
      speedKmh: timer.speedKmh,
      resistanceLevel: timer.resistanceLevel,
    });
  }, [
    elapsedSeconds,
    timer.mode,
    timer.targetSeconds,
    timer.modality,
    timer.inclinePercent,
    timer.speedKmh,
    timer.resistanceLevel,
  ]);

  const meta = getModalityMeta(timer.modality);

  const handleToggleRun = () => {
    const now = Date.now();
    setNowMs(now);
    setConfirmReset(false);
    setTimer((prev) => (prev.running ? pauseTimer(prev, now) : startTimer(prev, now)));
  };

  const handleReset = () => {
    if (timer.running && !confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    setTimer((prev) => resetTimer(prev));
  };

  const handleModeChange = (mode: CardioTimerMode) => {
    setConfirmReset(false);
    setTimer((prev) => ({
      ...resetTimer(prev),
      mode,
    }));
  };

  const handleCompleteAndLog = async () => {
    if (!userId || saving) return;
    const durationSeconds =
      elapsedSeconds >= 10
        ? elapsedSeconds
        : timer.mode === 'countdown'
          ? timer.targetSeconds
          : Math.max(60, elapsedSeconds);

    setSaving(true);
    setStatusMsg(null);
    try {
      const supabase = createClient();
      const kcal = estimateCardioKcal({
        modality: timer.modality,
        durationSeconds,
        inclinePercent: timer.inclinePercent,
        speedKmh: timer.speedKmh,
        resistanceLevel: timer.resistanceLevel,
      });

      const payload = {
        user_id: userId,
        split_id: timer.splitId,
        modality: timer.modality,
        duration_seconds: durationSeconds,
        incline_percent: meta.hasIncline ? timer.inclinePercent : null,
        speed_kmh: meta.hasSpeed ? timer.speedKmh : null,
        distance_km: meta.hasDistance ? timer.distanceKm : null,
        resistance_level: meta.hasResistance ? timer.resistanceLevel : null,
        estimated_kcal: kcal,
        notes: timer.notes.trim() || null,
        logged_at: new Date().toISOString(),
      };

      const { data, error } = await supabase
        .from('cardio_logs')
        .insert(payload)
        .select('*')
        .single();

      if (error) throw error;
      if (data) {
        setLogs((prev) => [data as CardioLog, ...prev]);
      }
      clearCardioTimerState(userId);
      setTimer((prev) => ({
        ...resetTimer(prev),
        splitId: null,
        notes: '',
      }));
      setStatusMsg('Cardio session logged.');
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : 'Failed to log cardio session.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLog = async (id: string) => {
    if (!userId) return;
    const prev = logs;
    setLogs((curr) => curr.filter((l) => l.id !== id));
    const supabase = createClient();
    const { error } = await supabase
      .from('cardio_logs')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) {
      setLogs(prev);
    }
  };

  const handleSaveEdit = async (log: CardioLog) => {
    if (!userId) return;
    const durationSeconds = Math.max(60, Math.round(editMinutes * 60));
    const kcal = estimateCardioKcal({
      modality: log.modality,
      durationSeconds,
      inclinePercent: log.incline_percent,
      speedKmh: log.speed_kmh,
      resistanceLevel: log.resistance_level,
    });
    const supabase = createClient();
    const { data, error } = await supabase
      .from('cardio_logs')
      .update({
        duration_seconds: durationSeconds,
        estimated_kcal: kcal,
        notes: editNotes.trim() || null,
      })
      .eq('id', log.id)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (!error && data) {
      setLogs((curr) => curr.map((l) => (l.id === log.id ? (data as CardioLog) : l)));
      setEditingLogId(null);
    }
  };

  const speedDisplay =
    timer.speedKmh == null
      ? ''
      : useImperial
        ? kmhToMph(timer.speedKmh)
        : timer.speedKmh;

  const distanceDisplay =
    timer.distanceKm == null
      ? ''
      : useImperial
        ? kmToMiles(timer.distanceKm)
        : timer.distanceKm;

  return (
    <AppShell title="Cardio" compactHeader>
      <div className="space-y-4 pb-6">
        {statusMsg && (
          <div className="rounded-xl border border-accent/30 bg-accent-soft px-3.5 py-2.5 text-[13px] text-ink">
            {statusMsg}
          </div>
        )}

        {/* Timer Card */}
        <section className="rounded-2xl border border-line bg-surface p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-elevated p-1 border border-line">
              {(['countdown', 'stopwatch'] as CardioTimerMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => handleModeChange(m)}
                  className={`min-h-[40px] px-3 rounded-lg text-[12px] font-semibold capitalize transition-colors ${
                    timer.mode === m
                      ? 'bg-surface text-ink shadow-sm'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="text-right">
              <span className="text-[11px] text-muted block">Est. Energy</span>
              <span className="text-[14px] font-semibold text-ink tabular-nums">
                <UnitDisplay value={estimatedKcal} type="energy" />
              </span>
            </div>
          </div>

          <div className="text-center py-2">
            {timer.mode === 'countdown' && !timer.running && editingDuration ? (
              <div
                ref={editorContainerRef}
                className="inline-flex flex-wrap items-end justify-center gap-2"
              >
                <div className="flex flex-col items-center">
                  <label className="text-[10px] font-medium uppercase tracking-wider text-muted mb-1">
                    Hours
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={23}
                    aria-label="Hours"
                    value={hoursDraft}
                    onChange={(e) => setHoursDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitDurationDraft();
                      } else if (e.key === 'Escape') {
                        setEditingDuration(false);
                      }
                    }}
                    className="w-16 h-12 rounded-xl border border-line bg-elevated px-2 text-center text-[20px] font-bold text-ink tabular-nums focus:outline-none focus:border-accent"
                  />
                </div>
                <span className="pb-2.5 text-[20px] font-bold text-muted">:</span>
                <div className="flex flex-col items-center">
                  <label className="text-[10px] font-medium uppercase tracking-wider text-muted mb-1">
                    Minutes
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={59}
                    autoFocus
                    aria-label="Minutes"
                    value={minutesDraft}
                    onChange={(e) => setMinutesDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitDurationDraft();
                      } else if (e.key === 'Escape') {
                        setEditingDuration(false);
                      }
                    }}
                    className="w-16 h-12 rounded-xl border border-accent bg-elevated px-2 text-center text-[20px] font-bold text-ink tabular-nums focus:outline-none"
                  />
                </div>
                <span className="pb-2.5 text-[20px] font-bold text-muted">:</span>
                <div className="flex flex-col items-center">
                  <label className="text-[10px] font-medium uppercase tracking-wider text-muted mb-1">
                    Seconds
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={59}
                    aria-label="Seconds"
                    value={secondsDraft}
                    onChange={(e) => setSecondsDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitDurationDraft();
                      } else if (e.key === 'Escape') {
                        setEditingDuration(false);
                      }
                    }}
                    className="w-16 h-12 rounded-xl border border-line bg-elevated px-2 text-center text-[20px] font-bold text-ink tabular-nums focus:outline-none focus:border-accent"
                  />
                </div>
                <button
                  type="button"
                  onClick={commitDurationDraft}
                  className="h-12 px-4 rounded-xl bg-accent text-on-accent text-[13px] font-semibold hover:brightness-105"
                >
                  Set
                </button>
              </div>
            ) : timer.mode === 'countdown' && !timer.running ? (
              <button
                type="button"
                aria-label="Edit countdown duration"
                onClick={() => {
                  const total = Math.max(0, displaySeconds);
                  setHoursDraft(String(Math.floor(total / 3600)));
                  setMinutesDraft(String(Math.floor((total % 3600) / 60)));
                  setSecondsDraft(String(total % 60));
                  setEditingDuration(true);
                }}
                className="inline-flex items-center justify-center rounded-xl px-4 py-1 hover:bg-elevated/70 transition-colors min-h-[48px]"
              >
                <span className="text-[52px] leading-none font-bold tracking-tight text-ink tabular-nums">
                  {formatDurationClock(displaySeconds)}
                </span>
              </button>
            ) : (
              <div className="text-[52px] leading-none font-bold tracking-tight text-ink tabular-nums">
                {formatDurationClock(displaySeconds)}
              </div>
            )}
          </div>

          <div className="flex items-center justify-center gap-2.5">
            {timer.mode === 'countdown' && (
              <button
                type="button"
                aria-label="Subtract 5 minutes"
                onPointerDown={() => startStepHold(-5)}
                onPointerUp={stopStepHold}
                onPointerLeave={stopStepHold}
                onPointerCancel={stopStepHold}
                className="min-h-[48px] min-w-[48px] px-3 rounded-xl border border-line bg-elevated text-ink text-[13px] font-semibold inline-flex items-center justify-center gap-1 hover:border-line-strong select-none touch-manipulation"
              >
                <Minus className="w-4 h-4" />
                <span>5m</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleRun}
              className="min-h-[48px] px-6 rounded-xl bg-accent text-on-accent text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.98] transition-all"
            >
              {timer.running ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>{elapsedSeconds > 0 ? 'Resume' : 'Start'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              aria-label={
                confirmReset && timer.running
                  ? 'Confirm reset timer'
                  : 'Reset timer'
              }
              onClick={handleReset}
              className={`min-h-[48px] min-w-[48px] rounded-xl border inline-flex items-center justify-center gap-1.5 transition-colors ${
                confirmReset && timer.running
                  ? 'px-3 border-danger bg-danger/10 text-danger text-[12px] font-semibold'
                  : 'border-line bg-elevated text-muted hover:text-ink'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              {confirmReset && timer.running && <span>Reset?</span>}
            </button>

            {timer.mode === 'countdown' && (
              <button
                type="button"
                aria-label="Add 5 minutes"
                onPointerDown={() => startStepHold(5)}
                onPointerUp={stopStepHold}
                onPointerLeave={stopStepHold}
                onPointerCancel={stopStepHold}
                className="min-h-[48px] min-w-[48px] px-3 rounded-xl border border-line bg-elevated text-ink text-[13px] font-semibold inline-flex items-center justify-center gap-1 hover:border-line-strong select-none touch-manipulation"
              >
                <Plus className="w-4 h-4" />
                <span>5m</span>
              </button>
            )}
          </div>
        </section>

        {/* Modality & Parameters */}
        <section className="rounded-2xl border border-line bg-surface p-4 space-y-3.5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-muted mb-2">
              Modality
            </label>
            <div className="grid grid-cols-3 gap-2">
              {CARDIO_MODALITIES.map((m) => {
                const selected = timer.modality === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setTimer((p) => ({
                        ...p,
                        modality: m.id as CardioModality,
                      }))
                    }
                    className={`min-h-[48px] px-2.5 rounded-xl text-[12px] font-semibold border transition-colors ${
                      selected
                        ? 'bg-accent-soft border-accent text-accent'
                        : 'bg-elevated border-line text-muted hover:text-ink'
                    }`}
                  >
                    {m.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {meta.hasIncline && (
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Average Incline (%)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Decrease incline"
                    onClick={() =>
                      setTimer((p) => ({
                        ...p,
                        inclinePercent: Math.max(
                          0,
                          Math.round(((p.inclinePercent ?? 15) - 0.5) * 10) / 10
                        ),
                      }))
                    }
                    className="min-h-[48px] min-w-[48px] rounded-xl border border-line bg-elevated text-ink inline-flex items-center justify-center hover:border-line-strong"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    step={0.5}
                    min={0}
                    max={25}
                    value={timer.inclinePercent ?? ''}
                    onChange={(e) =>
                      setTimer((p) => ({
                        ...p,
                        inclinePercent:
                          e.target.value === ''
                            ? null
                            : Math.max(0, Math.min(25, Number(e.target.value))),
                      }))
                    }
                    className="w-full h-12 rounded-xl border border-line bg-elevated px-3 text-center text-[14px] text-ink tabular-nums focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    aria-label="Increase incline"
                    onClick={() =>
                      setTimer((p) => ({
                        ...p,
                        inclinePercent: Math.min(
                          25,
                          Math.round(((p.inclinePercent ?? 15) + 0.5) * 10) / 10
                        ),
                      }))
                    }
                    className="min-h-[48px] min-w-[48px] rounded-xl border border-line bg-elevated text-ink inline-flex items-center justify-center hover:border-line-strong"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {meta.hasSpeed && (
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Average Speed ({useImperial ? 'mph' : 'km/h'})
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Decrease speed"
                    onClick={() =>
                      setTimer((p) => {
                        const currDisplay =
                          p.speedKmh == null
                            ? 3.5
                            : useImperial
                              ? kmhToMph(p.speedKmh)
                              : p.speedKmh;
                        const nextDisplay = Math.max(
                          0.5,
                          Math.round((currDisplay - 0.5) * 10) / 10
                        );
                        return {
                          ...p,
                          speedKmh: useImperial
                            ? mphToKmh(nextDisplay)
                            : nextDisplay,
                        };
                      })
                    }
                    className="min-h-[48px] min-w-[48px] rounded-xl border border-line bg-elevated text-ink inline-flex items-center justify-center hover:border-line-strong"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    step={0.5}
                    min={0.5}
                    max={40}
                    value={speedDisplay}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTimer((p) => ({
                        ...p,
                        speedKmh:
                          val === ''
                            ? null
                            : useImperial
                              ? mphToKmh(Number(val))
                              : Number(val),
                      }));
                    }}
                    className="w-full h-12 rounded-xl border border-line bg-elevated px-3 text-center text-[14px] text-ink tabular-nums focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    aria-label="Increase speed"
                    onClick={() =>
                      setTimer((p) => {
                        const currDisplay =
                          p.speedKmh == null
                            ? 3.5
                            : useImperial
                              ? kmhToMph(p.speedKmh)
                              : p.speedKmh;
                        const nextDisplay = Math.min(
                          40,
                          Math.round((currDisplay + 0.5) * 10) / 10
                        );
                        return {
                          ...p,
                          speedKmh: useImperial
                            ? mphToKmh(nextDisplay)
                            : nextDisplay,
                        };
                      })
                    }
                    className="min-h-[48px] min-w-[48px] rounded-xl border border-line bg-elevated text-ink inline-flex items-center justify-center hover:border-line-strong"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {meta.hasResistance && (
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Average Level / Resistance
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Decrease resistance"
                    onClick={() =>
                      setTimer((p) => ({
                        ...p,
                        resistanceLevel: Math.max(
                          1,
                          (p.resistanceLevel ?? 5) - 1
                        ),
                      }))
                    }
                    className="min-h-[48px] min-w-[48px] rounded-xl border border-line bg-elevated text-ink inline-flex items-center justify-center hover:border-line-strong"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={timer.resistanceLevel ?? ''}
                    onChange={(e) =>
                      setTimer((p) => ({
                        ...p,
                        resistanceLevel:
                          e.target.value === ''
                            ? null
                            : Math.max(1, Math.min(20, Number(e.target.value))),
                      }))
                    }
                    className="w-full h-12 rounded-xl border border-line bg-elevated px-3 text-center text-[14px] text-ink tabular-nums focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    aria-label="Increase resistance"
                    onClick={() =>
                      setTimer((p) => ({
                        ...p,
                        resistanceLevel: Math.min(
                          20,
                          (p.resistanceLevel ?? 5) + 1
                        ),
                      }))
                    }
                    className="min-h-[48px] min-w-[48px] rounded-xl border border-line bg-elevated text-ink inline-flex items-center justify-center hover:border-line-strong"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {meta.hasDistance && (
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  Distance ({useImperial ? 'mi' : 'km'})
                </label>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  placeholder="Optional"
                  value={distanceDisplay}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTimer((p) => ({
                      ...p,
                      distanceKm:
                        val === ''
                          ? null
                          : useImperial
                            ? milesToKm(Number(val))
                            : Number(val),
                    }));
                  }}
                  className="w-full h-12 rounded-xl border border-line bg-elevated px-3 text-[14px] text-ink tabular-nums focus:outline-none focus:border-accent"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-muted mb-1">
              Notes (optional)
            </label>
            <input
              type="text"
              maxLength={200}
              value={timer.notes}
              onChange={(e) =>
                setTimer((p) => ({ ...p, notes: e.target.value }))
              }
              placeholder="e.g. Zone 2 steady state"
              className="w-full h-12 rounded-xl border border-line bg-elevated px-3 text-[14px] text-ink focus:outline-none focus:border-accent"
            />
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleCompleteAndLog}
            className="w-full min-h-[48px] rounded-xl bg-accent text-on-accent text-[14px] font-semibold inline-flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.99] transition-all disabled:opacity-60"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'Logging…' : 'Complete & Log Cardio'}</span>
          </button>
        </section>

        {/* Recent Sessions */}
        <section className="rounded-2xl border border-line bg-surface p-4 space-y-3">
          <h2 className="text-[14px] font-semibold text-ink">
            Recent Sessions
          </h2>

          {loadingLogs ? (
            <p className="text-[13px] text-muted">Loading sessions…</p>
          ) : logs.length === 0 ? (
            <p className="text-[13px] text-muted">
              No cardio sessions logged yet.
            </p>
          ) : (
            <div className="space-y-2">
              {logs.map((log) => {
                const modMeta = getModalityMeta(log.modality);
                const mins = Math.round(log.duration_seconds / 60);
                const isEditing = editingLogId === log.id;

                return (
                  <div
                    key={log.id}
                    className="rounded-xl border border-line bg-elevated p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-semibold text-ink">
                          {modMeta.label} ·{' '}
                          <span className="tabular-nums">{mins} min</span>
                        </p>
                        <p className="text-[12px] text-muted tabular-nums">
                          <UnitDisplay
                            value={log.estimated_kcal}
                            type="energy"
                          />
                          {log.incline_percent != null
                            ? ` · ${log.incline_percent}% incline`
                            : ''}
                          {log.speed_kmh != null
                            ? ` · ${
                                useImperial
                                  ? `${kmhToMph(log.speed_kmh)} mph`
                                  : `${log.speed_kmh} km/h`
                              }`
                            : ''}
                          {log.distance_km != null
                            ? ` · ${
                                useImperial
                                  ? `${kmToMiles(log.distance_km)} mi`
                                  : `${log.distance_km} km`
                              }`
                            : ''}
                        </p>
                        {log.notes && (
                          <p className="text-[12px] text-muted mt-0.5">
                            {log.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Edit session"
                          onClick={() => {
                            if (isEditing) {
                              setEditingLogId(null);
                            } else {
                              setEditingLogId(log.id);
                              setEditMinutes(Math.max(1, mins));
                              setEditNotes(log.notes ?? '');
                            }
                          }}
                          className="min-h-[40px] min-w-[40px] rounded-lg text-muted hover:text-ink inline-flex items-center justify-center"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete session"
                          onClick={() => handleDeleteLog(log.id)}
                          className="min-h-[40px] min-w-[40px] rounded-lg text-muted hover:text-danger inline-flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="pt-2 border-t border-line flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={240}
                          value={editMinutes}
                          onChange={(e) =>
                            setEditMinutes(
                              Math.max(1, Number(e.target.value) || 1)
                            )
                          }
                          className="w-20 h-10 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink tabular-nums"
                        />
                        <input
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="Notes"
                          className="flex-1 min-w-[120px] h-10 rounded-lg border border-line bg-surface px-2.5 text-[13px] text-ink"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(log)}
                          className="h-10 px-3 rounded-lg bg-accent text-on-accent text-[12px] font-semibold"
                        >
                          Save
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
