'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Copy, Download, Share2, Upload, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { importSplitFromPayload } from '@/lib/splitMutations';
import { parseAndValidateSplitImport, serializeSplitForExport } from '@/lib/splitShare';
import type { Exercise, Split, SplitExercise } from '@/types/database';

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
  const [copied, setCopied] = useState(false);
  const [rawInput, setRawInput] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const exercisesById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises]
  );

  const exported = useMemo(() => {
    if (mode !== 'export' || !split) return null;
    return serializeSplitForExport(split, splitExercises, exercisesById);
  }, [exercisesById, mode, split, splitExercises]);

  const parsedPreview = useMemo(() => {
    if (mode !== 'import' || !rawInput.trim()) return null;
    return parseAndValidateSplitImport(rawInput);
  }, [mode, rawInput]);

  if (!mode) return null;

  const handleCopy = async () => {
    if (!exported) return;
    await navigator.clipboard.writeText(exported.json);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    if (!exported) return;
    const blob = new Blob([JSON.stringify(exported.payload, null, 2)], {
      type: 'application/json',
    });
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
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const result = await importSplitFromPayload(
        supabase,
        user.id,
        parsedPreview.payload,
        exercises
      );
      onImported(result);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import split.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
      >
        <motion.div
          initial={{ y: 32, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 32, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-2xl bg-[#141418] border border-white/[0.10] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[#00E5FF]" />
              <h2 className="text-[15px] font-semibold text-[#F5F5F7]">
                {mode === 'export' ? `Export "${split?.name}"` : 'Import Shared Split'}
              </h2>
            </div>
            <button type="button" onClick={onClose} className="text-[#8E8E98] hover:text-[#F5F5F7]">
              <X className="w-4 h-4" />
            </button>
          </div>

          {mode === 'export' && exported ? (
            <div className="space-y-3">
              <textarea
                readOnly
                rows={6}
                value={exported.json}
                className="w-full rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3 text-[11px] font-mono text-[#8E8E98] focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="h-10 rounded-xl bg-[#00E5FF] text-[#0A0A0C] text-[13px] font-semibold inline-flex items-center justify-center gap-2"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? 'Copied' : 'Copy JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="h-10 rounded-xl bg-[#0A0A0C] border border-white/[0.10] text-[#F5F5F7] text-[13px] font-medium inline-flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4 text-[#B8FF3B]" />
                  <span>Download .json</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="w-full h-10 rounded-xl bg-[#0A0A0C] border border-dashed border-white/[0.16] text-[12px] font-medium text-[#8E8E98] hover:text-[#F5F5F7] flex items-center justify-center gap-2 cursor-pointer">
                <Upload className="w-4 h-4 text-[#00E5FF]" />
                <span>Upload .json File</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <textarea
                rows={5}
                value={rawInput}
                onChange={(e) => {
                  setRawInput(e.target.value);
                  setImportError(null);
                }}
                placeholder='Paste shared split JSON here…'
                className="w-full rounded-xl bg-[#0A0A0C] border border-white/[0.08] p-3 text-[11px] font-mono text-[#F5F5F7] placeholder:text-[#8E8E98]/50 focus:outline-none focus:border-[#00E5FF]/50"
              />

              {parsedPreview && parsedPreview.ok && (
                <div className="rounded-xl bg-[#0A0A0C] border border-[#B8FF3B]/35 p-3 space-y-1">
                  <div className="text-[13px] font-medium text-[#F5F5F7]">
                    {parsedPreview.payload.name}
                  </div>
                  <div className="text-[11px] font-mono text-[#B8FF3B]">
                    {parsedPreview.payload.exercises.length} exercises ·{' '}
                    {parsedPreview.payload.recurrence_type.replace('_', ' ')}
                  </div>
                </div>
              )}

              {(importError || (parsedPreview && !parsedPreview.ok)) && (
                <div className="rounded-xl bg-[#FF5A5F]/10 border border-[#FF5A5F]/35 px-3 py-2 text-[12px] text-[#FF5A5F]">
                  {importError || (!parsedPreview?.ok ? parsedPreview?.error : '')}
                </div>
              )}

              <button
                type="button"
                disabled={importing || !parsedPreview?.ok}
                onClick={handleImport}
                className="w-full h-11 rounded-xl bg-[#00E5FF] text-[#0A0A0C] text-[14px] font-semibold disabled:opacity-50"
              >
                {importing ? 'Importing…' : 'Import to My Splits'}
              </button>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
