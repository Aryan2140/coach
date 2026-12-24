'use client';

import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Copy,
  Download,
  FileJson,
  FileText,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { copyTextSafe, downloadJsonFile } from '@/lib/clipboard';
import { useModalScrollLock } from '@/lib/modalScrollLock';
import { createClient } from '@/lib/supabase/client';
import { importSplitFromPayload } from '@/lib/splitMutations';
import {
  WORKOUT_AI_PROMPT,
  WORKOUT_EXAMPLE_JSON,
  parseAndValidateSplitImportMany,
  serializeSplitForExport,
} from '@/lib/splitShare';
import type { Exercise, Split, SplitExercise } from '@/types/database';

type ShareTab = 'import' | 'export' | 'ai';

export function SplitShareModal({
  mode,
  split,
  splitExercises,
  exercises,
  onClose,
  onImported,
}: {
  mode: 'export' | 'import' | null;
  split: Split | null;
  splitExercises: SplitExercise[];
  exercises: Exercise[];
  onClose: () => void;
  onImported: (result: {
    split: Split;
    splitExercises: SplitExercise[];
    createdCustomExercises: Exercise[];
  }) => void;
}) {
  const {
    userId,
    splits: allSplits,
    splitExercises: allSplitExercises,
    addExercises,
    upsertSplit,
  } = useAppData();

  useModalScrollLock(Boolean(mode));

  const [tabOverride, setTabOverride] = useState<ShareTab | null>(null);
  const [selectedExportSplitId, setSelectedExportSplitId] = useState<string>('');
  const [copiedState, setCopiedState] = useState<'json' | 'prompt' | 'example' | null>(null);
  const [rawInput, setRawInput] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const activeTab: ShareTab = tabOverride ?? (mode === 'export' ? 'export' : 'import');

  const exercisesById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const exportTargetSplit = useMemo(() => {
    if (selectedExportSplitId) {
      return allSplits.find((s) => s.id === selectedExportSplitId) ?? split ?? allSplits[0] ?? null;
    }
    return split ?? allSplits[0] ?? null;
  }, [allSplits, selectedExportSplitId, split]);

  const exportTargetRows = useMemo(() => {
    if (!exportTargetSplit) return [];
    if (split && exportTargetSplit.id === split.id && splitExercises.length > 0) {
      return splitExercises;
    }
    return allSplitExercises.filter((se) => se.split_id === exportTargetSplit.id);
  }, [allSplitExercises, exportTargetSplit, split, splitExercises]);

  const exported = useMemo(() => {
    if (!exportTargetSplit) return null;
    return serializeSplitForExport(exportTargetSplit, exportTargetRows, exercisesById);
  }, [exercisesById, exportTargetRows, exportTargetSplit]);

  const parsedPreview = useMemo(() => {
    if (activeTab !== 'import' || !rawInput.trim()) return null;
    return parseAndValidateSplitImportMany(rawInput);
  }, [activeTab, rawInput]);

  if (!mode) return null;

  const markCopied = (kind: 'json' | 'prompt' | 'example') => {
    setCopiedState(kind);
    setTimeout(() => setCopiedState(null), 2000);
  };

  const handleCopyJson = async () => {
    if (!exported) return;
    if (await copyTextSafe(exported.json)) markCopied('json');
  };

  const handleCopyPrompt = async () => {
    if (await copyTextSafe(WORKOUT_AI_PROMPT)) markCopied('prompt');
  };

  const handleCopyExample = async () => {
    if (await copyTextSafe(WORKOUT_EXAMPLE_JSON)) markCopied('example');
  };

  const handleDownload = () => {
    if (!exported) return;
    downloadJsonFile(exported.json, exported.filename);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawInput(text);
    setImportError(null);
  };

  const handleImport = async () => {
    if (!parsedPreview || !parsedPreview.ok) {
      setImportError(parsedPreview?.error ?? 'Paste or upload a valid split JSON first.');
      return;
    }
    setImporting(true);
    setImportError(null);
    try {
      const supabase = createClient();
      let pool = [...exercises];
      const importedResults: Array<{
        split: Split;
        splitExercises: SplitExercise[];
        createdCustomExercises: Exercise[];
      }> = [];

      for (const payload of parsedPreview.payloads) {
        const result = await importSplitFromPayload(supabase, userId, payload, pool);
        pool = [...pool, ...result.createdCustomExercises];
        importedResults.push(result);
      }

      if (importedResults.length === 1) {
        onImported(importedResults[0]);
      } else {
        for (const r of importedResults) {
          addExercises(r.createdCustomExercises);
          upsertSplit(r.split, r.splitExercises);
        }
        onClose();
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import split.');
    } finally {
      setImporting(false);
    }
  };

  const handleClose = () => {
    setTabOverride(null);
    onClose();
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={handleClose}
        className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm overscroll-none touch-none flex items-end sm:items-center justify-center p-2 sm:p-4"
      >
        <motion.div
          initial={{ y: 32, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 32, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg max-h-[88dvh] rounded-2xl bg-surface border border-line-strong flex flex-col overflow-hidden touch-auto"
        >
          <div className="px-4 py-2.5 border-b border-line flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Share2 className="w-4 h-4 text-accent shrink-0" />
              <h2 className="text-[16px] font-semibold text-ink truncate">
                Workouts Import / Export
              </h2>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close workout share"
              className="w-12 h-12 -mr-2 rounded-xl flex items-center justify-center text-muted hover:text-ink"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-4 pt-3 shrink-0">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-elevated border border-line">
              {(
                [
                  { id: 'import', label: 'Import' },
                  { id: 'export', label: 'Export' },
                  { id: 'ai', label: 'AI Prompt' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={activeTab === t.id}
                  onClick={() => setTabOverride(t.id)}
                  className={`min-h-12 rounded-lg text-[13px] font-medium transition-colors ${
                    activeTab === t.id
                      ? 'bg-surface border border-line-strong text-accent font-semibold'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div
            style={{ WebkitOverflowScrolling: 'touch' }}
            className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y p-4 space-y-3"
          >
            {activeTab === 'export' && (
              <div className="space-y-3">
                {allSplits.length > 0 && !split && (
                  <div>
                    <label className="block text-[12px] font-medium text-muted mb-1">
                      Select Split to Export
                    </label>
                    <select
                      aria-label="Select split to export"
                      value={exportTargetSplit?.id ?? ''}
                      onChange={(e) => setSelectedExportSplitId(e.target.value)}
                      className="w-full h-12 px-3 rounded-xl bg-elevated border border-line-strong text-[13px] text-ink focus:outline-none focus:border-accent"
                    >
                      {allSplits.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {exported ? (
                  <>
                    <textarea
                      readOnly
                      aria-label="Exported split JSON"
                      rows={8}
                      value={exported.json}
                      className="w-full rounded-xl bg-elevated border border-line p-3 text-[11px] font-mono text-ink/85 focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleCopyJson}
                        className="h-12 rounded-xl bg-accent text-on-accent text-[13px] font-semibold inline-flex items-center justify-center gap-2"
                      >
                        {copiedState === 'json' ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                        <span>{copiedState === 'json' ? 'Copied' : 'Copy JSON'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleDownload}
                        className="h-12 rounded-xl bg-elevated border border-line-strong text-ink text-[13px] font-medium inline-flex items-center justify-center gap-2"
                      >
                        <Download className="w-4 h-4 text-positive" />
                        <span>Download .json</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="rounded-xl bg-elevated border border-dashed border-line-strong p-4 text-[13px] text-muted text-center">
                    No splits available to export yet.
                  </div>
                )}
              </div>
            )}

            {activeTab === 'import' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="h-12 px-3 rounded-xl bg-accent-tint border border-accent/35 text-accent text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    {copiedState === 'prompt' ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <FileText className="w-4 h-4" />
                    )}
                    <span>{copiedState === 'prompt' ? 'Prompt Copied' : 'Copy AI Prompt'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyExample}
                    className="h-12 px-3 rounded-xl bg-elevated border border-line-strong text-ink text-[12px] font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    {copiedState === 'example' ? (
                      <Check className="w-4 h-4 text-positive" />
                    ) : (
                      <FileJson className="w-4 h-4 text-positive" />
                    )}
                    <span>
                      {copiedState === 'example' ? 'Example Copied' : 'Copy Example JSON'}
                    </span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="flex-1 h-12 rounded-xl bg-elevated border border-dashed border-line-strong text-[12px] font-medium text-muted hover:text-ink flex items-center justify-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4 text-accent" />
                    <span>Upload .json File</span>
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setRawInput(WORKOUT_EXAMPLE_JSON);
                      setImportError(null);
                    }}
                    className="h-12 px-3.5 rounded-xl bg-elevated border border-line text-[12px] font-medium text-accent hover:border-accent/40 shrink-0"
                  >
                    Load Example
                  </button>
                </div>

                <textarea
                  rows={6}
                  aria-label="Paste split JSON"
                  value={rawInput}
                  onChange={(e) => {
                    setRawInput(e.target.value);
                    setImportError(null);
                  }}
                  placeholder="Paste workout JSON (1 split or multiple splits)…"
                  className="w-full rounded-xl bg-elevated border border-line p-3 text-[11px] font-mono text-ink placeholder:text-muted/60 focus:outline-none focus:border-accent/50"
                />

                {parsedPreview && parsedPreview.ok && (
                  <div className="rounded-xl bg-elevated border border-positive/35 p-3 space-y-1">
                    {parsedPreview.payloads.map((pl, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-medium text-ink truncate">
                          {pl.name}
                        </span>
                        <span className="text-[12px] text-positive shrink-0 tabular-nums">
                          {pl.exercises.length} exercises · {pl.recurrence_type.replace('_', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {(importError || (parsedPreview && !parsedPreview.ok)) && (
                  <div className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger">
                    {importError || (!parsedPreview?.ok ? parsedPreview?.error : '')}
                  </div>
                )}

                <button
                  type="button"
                  disabled={importing || !parsedPreview?.ok}
                  onClick={handleImport}
                  className="w-full h-12 rounded-xl bg-accent text-on-accent text-[14px] font-semibold disabled:opacity-50"
                >
                  {importing
                    ? 'Importing…'
                    : parsedPreview?.ok && parsedPreview.payloads.length > 1
                    ? `Import ${parsedPreview.payloads.length} Splits`
                    : 'Import to My Splits'}
                </button>
              </div>
            )}

            {activeTab === 'ai' && (
              <div className="space-y-3.5">
                <div className="rounded-xl bg-accent-tint border border-accent/35 p-3 space-y-1.5">
                  <div className="text-[13px] font-semibold text-accent">
                    Convert Any Spreadsheet or Routine with AI
                  </div>
                  <p className="text-[12px] text-ink/90 leading-snug">
                    1. Copy the AI Prompt below. 2. Paste it with your workout spreadsheet, notes,
                    or app table into ChatGPT, Claude, or Gemini. 3. Paste the returned JSON
                    into the Import tab.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-muted">
                      AI Conversion Prompt
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPrompt}
                      className="min-h-12 px-3.5 rounded-xl bg-accent text-on-accent text-[12px] font-semibold inline-flex items-center gap-1.5"
                    >
                      {copiedState === 'prompt' ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>{copiedState === 'prompt' ? 'Copied' : 'Copy AI Prompt'}</span>
                    </button>
                  </div>
                  <textarea
                    readOnly
                    aria-label="AI prompt"
                    rows={7}
                    value={WORKOUT_AI_PROMPT}
                    className="w-full rounded-xl bg-elevated border border-line p-2.5 text-[11px] text-ink/85 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-muted">
                      Example Split JSON
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyExample}
                      className="min-h-12 px-3.5 rounded-xl bg-elevated border border-line-strong text-ink text-[12px] font-medium inline-flex items-center gap-1.5"
                    >
                      {copiedState === 'example' ? (
                        <Check className="w-4 h-4 text-positive" />
                      ) : (
                        <Copy className="w-4 h-4 text-positive" />
                      )}
                      <span>{copiedState === 'example' ? 'Copied' : 'Copy Example'}</span>
                    </button>
                  </div>
                  <textarea
                    readOnly
                    aria-label="Example split JSON"
                    rows={6}
                    value={WORKOUT_EXAMPLE_JSON}
                    className="w-full rounded-xl bg-elevated border border-line p-2.5 text-[11px] font-mono text-ink/85 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}
