'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Copy,
  Download,
  FileJson,
  Share2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { importNutritionPayload } from '@/lib/nutritionMutations';
import {
  NUTRITION_AI_PROMPT,
  NUTRITION_EXAMPLE_JSON,
  parseAndValidateNutritionImport,
  serializeNutritionForExport,
} from '@/lib/nutritionShare';
import { createClient } from '@/lib/supabase/client';

type ShareTab = 'import' | 'export' | 'ai';

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function NutritionShareModal({
  isOpen,
  initialTab = 'import',
  singleMealId,
  onClose,
}: {
  isOpen: boolean;
  initialTab?: ShareTab;
  singleMealId?: string;
  onClose: () => void;
}) {
  const {
    userId,
    foodItems,
    meals,
    mealIngredients,
    mealSchedules,
    upsertFoodItem,
    upsertMeal,
  } = useAppData();

  const [tabOverride, setTabOverride] = useState<ShareTab | null>(null);
  const [exportScope, setExportScope] = useState<'all' | 'single'>(
    singleMealId ? 'single' : 'all'
  );
  const [copiedState, setCopiedState] = useState<'json' | 'prompt' | 'example' | null>(null);
  const [rawInput, setRawInput] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccessNote, setImportSuccessNote] = useState<string | null>(null);

  const activeTab: ShareTab = tabOverride ?? initialTab;

  const exported = useMemo(() => {
    return serializeNutritionForExport({
      foodItems,
      meals,
      mealIngredients,
      mealSchedules,
      singleMealId: exportScope === 'single' ? singleMealId : undefined,
    });
  }, [exportScope, foodItems, mealIngredients, mealSchedules, meals, singleMealId]);

  const parsedPreview = useMemo(() => {
    if (activeTab !== 'import' || !rawInput.trim()) return null;
    return parseAndValidateNutritionImport(rawInput);
  }, [activeTab, rawInput]);

  if (!isOpen) return null;

  const markCopied = (kind: 'json' | 'prompt' | 'example') => {
    setCopiedState(kind);
    setTimeout(() => setCopiedState(null), 2000);
  };

  const handleCopyJson = async () => {
    if (await copyTextSafe(exported.json)) markCopied('json');
  };

  const handleCopyPrompt = async () => {
    if (await copyTextSafe(NUTRITION_AI_PROMPT)) markCopied('prompt');
  };

  const handleCopyExample = async () => {
    if (await copyTextSafe(NUTRITION_EXAMPLE_JSON)) markCopied('example');
  };

  const handleDownload = () => {
    const blob = new Blob([exported.json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exported.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawInput(text);
    setImportError(null);
    setImportSuccessNote(null);
  };

  const handleImport = async () => {
    if (!parsedPreview || !parsedPreview.ok) {
      setImportError(parsedPreview?.error ?? 'Paste or upload valid nutrition JSON first.');
      return;
    }
    setImporting(true);
    setImportError(null);
    setImportSuccessNote(null);
    try {
      const supabase = createClient();
      const res = await importNutritionPayload(
        supabase,
        userId,
        parsedPreview.payload,
        foodItems
      );
      for (const fi of res.createdFoodItems) {
        upsertFoodItem(fi);
      }
      for (const m of res.importedMeals) {
        upsertMeal(m.meal, m.ingredients, m.schedule);
      }
      setTabOverride(null);
      onClose();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import nutrition data.');
    } finally {
      setImporting(false);
    }
  };

  const handleClose = () => {
    setTabOverride(null);
    setImportError(null);
    setImportSuccessNote(null);
    onClose();
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={handleClose}
        className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
      >
        <motion.div
          initial={{ y: 32, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 32, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg max-h-[88dvh] rounded-2xl bg-surface border border-line-strong flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Share2 className="w-4 h-4 text-positive shrink-0" />
              <h2 className="text-[15px] font-semibold text-ink truncate">
                Meals &amp; Ingredients JSON
              </h2>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close nutrition import/export"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-ink"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-4 pt-3 shrink-0">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-canvas border border-line">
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
                  onClick={() => setTabOverride(t.id)}
                  className={`h-9 rounded-lg text-[12px] font-medium transition-colors ${
                    activeTab === t.id
                      ? 'bg-surface border border-line-strong text-positive font-semibold'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {activeTab === 'export' && (
              <div className="space-y-3">
                {singleMealId && (
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-canvas border border-line">
                    <button
                      type="button"
                      onClick={() => setExportScope('single')}
                      className={`h-8 rounded-lg text-[11px] font-mono ${
                        exportScope === 'single'
                          ? 'bg-surface border border-line-strong text-positive font-semibold'
                          : 'text-muted'
                      }`}
                    >
                      This Meal Only
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportScope('all')}
                      className={`h-8 rounded-lg text-[11px] font-mono ${
                        exportScope === 'all'
                          ? 'bg-surface border border-line-strong text-positive font-semibold'
                          : 'text-muted'
                      }`}
                    >
                      All Meals &amp; Items
                    </button>
                  </div>
                )}

                <div className="text-[11px] font-mono text-muted">
                  Includes {exported.payload.ingredients.length} ingredient
                  {exported.payload.ingredients.length === 1 ? '' : 's'} &amp;{' '}
                  {exported.payload.meals.length} meal
                  {exported.payload.meals.length === 1 ? '' : 's'}
                </div>

                <textarea
                  readOnly
                  rows={8}
                  value={exported.json}
                  className="w-full rounded-xl bg-canvas border border-line p-3 text-[11px] font-mono text-muted focus:outline-none"
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="h-11 rounded-xl bg-positive text-on-positive text-[13px] font-semibold inline-flex items-center justify-center gap-2"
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
                    className="h-11 rounded-xl bg-canvas border border-line-strong text-ink text-[13px] font-medium inline-flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4 text-accent" />
                    <span>Download .json</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'import' && (
              <div className="space-y-3">
                {/* Quick-copy AI prompt & Example JSON right at top */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="h-10 px-3 rounded-xl bg-accent/12 border border-accent/35 text-accent text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    {copiedState === 'prompt' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedState === 'prompt' ? 'Prompt Copied' : 'Copy AI Prompt'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyExample}
                    className="h-10 px-3 rounded-xl bg-canvas border border-line-strong text-ink text-[12px] font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    {copiedState === 'example' ? (
                      <Check className="w-3.5 h-3.5 text-positive" />
                    ) : (
                      <FileJson className="w-3.5 h-3.5 text-positive" />
                    )}
                    <span>
                      {copiedState === 'example' ? 'Example Copied' : 'Copy Example JSON'}
                    </span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label className="flex-1 h-10 rounded-xl bg-canvas border border-dashed border-line-strong text-[12px] font-medium text-muted hover:text-ink flex items-center justify-center gap-2 cursor-pointer">
                    <Upload className="w-4 h-4 text-positive" />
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
                      setRawInput(NUTRITION_EXAMPLE_JSON);
                      setImportError(null);
                    }}
                    className="h-10 px-3 rounded-xl bg-canvas border border-line text-[11px] font-mono text-positive hover:border-positive/40 shrink-0"
                  >
                    Load Example
                  </button>
                </div>

                <textarea
                  rows={6}
                  value={rawInput}
                  onChange={(e) => {
                    setRawInput(e.target.value);
                    setImportError(null);
                  }}
                  placeholder="Paste ingredients/meals JSON generated by AI or exported earlier…"
                  className="w-full rounded-xl bg-canvas border border-line p-3 text-[11px] font-mono text-ink placeholder:text-muted/50 focus:outline-none focus:border-positive/50"
                />

                {parsedPreview && parsedPreview.ok && (
                  <div className="rounded-xl bg-canvas border border-positive/35 p-3 space-y-1">
                    <div className="text-[12px] font-mono text-positive">
                      Ready: {parsedPreview.payload.ingredients.length} ingredient
                      {parsedPreview.payload.ingredients.length === 1 ? '' : 's'} ·{' '}
                      {parsedPreview.payload.meals.length} meal
                      {parsedPreview.payload.meals.length === 1 ? '' : 's'}
                    </div>
                    <div className="text-[11px] text-muted truncate">
                      {parsedPreview.payload.meals.length > 0
                        ? parsedPreview.payload.meals.map((m) => m.name).join(', ')
                        : parsedPreview.payload.ingredients.map((i) => i.name).join(', ')}
                    </div>
                  </div>
                )}

                {importSuccessNote && (
                  <div className="rounded-xl bg-positive/10 border border-positive/35 px-3 py-2 text-[12px] text-positive">
                    {importSuccessNote}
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
                  className="w-full h-11 rounded-xl bg-positive text-on-positive text-[14px] font-semibold disabled:opacity-50"
                >
                  {importing ? 'Importing…' : 'Import to Nutrition'}
                </button>
              </div>
            )}

            {activeTab === 'ai' && (
              <div className="space-y-3.5">
                <div className="rounded-xl bg-positive/10 border border-positive/35 p-3 space-y-1.5">
                  <div className="text-[12px] font-semibold text-positive">
                    Turn Your Food Spreadsheet into Ready-to-Use Meals
                  </div>
                  <p className="text-[12px] text-ink/90 leading-snug">
                    1. Tap Copy AI Prompt. 2. Paste it with your ingredient table, CSV, or recipe
                    notes into ChatGPT, Claude, or Gemini. 3. Copy the JSON output and paste it
                    under Import.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase text-muted">
                      AI Conversion Prompt
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPrompt}
                      className="h-8 px-2.5 rounded-lg bg-accent text-on-accent text-[11px] font-semibold inline-flex items-center gap-1.5"
                    >
                      {copiedState === 'prompt' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedState === 'prompt' ? 'Copied' : 'Copy AI Prompt'}</span>
                    </button>
                  </div>
                  <textarea
                    readOnly
                    rows={7}
                    value={NUTRITION_AI_PROMPT}
                    className="w-full rounded-xl bg-canvas border border-line p-2.5 text-[10px] font-mono text-ink/85 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase text-muted">
                      Example JSON Format
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyExample}
                      className="h-8 px-2.5 rounded-lg bg-canvas border border-line-strong text-ink text-[11px] font-medium inline-flex items-center gap-1.5"
                    >
                      {copiedState === 'example' ? (
                        <Check className="w-3.5 h-3.5 text-positive" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-positive" />
                      )}
                      <span>{copiedState === 'example' ? 'Copied' : 'Copy Example'}</span>
                    </button>
                  </div>
                  <textarea
                    readOnly
                    rows={6}
                    value={NUTRITION_EXAMPLE_JSON}
                    className="w-full rounded-xl bg-canvas border border-line p-2.5 text-[10px] font-mono text-muted focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
