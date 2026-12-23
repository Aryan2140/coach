'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Send,
} from 'lucide-react';
import { CoachAiIcon } from '@/components/ui/CoachAiIcon';
import {
  formatQuotaResetLocalTime,
  GEMINI_DAILY_LIMIT,
  GEMINI_LOW_QUOTA_WARNING_THRESHOLD,
} from '@/lib/geminiRateLimit';
import { displayEnergyFromKcal } from '@/lib/macroHelpers';
import type { WeeklyFeedbackReport } from '@/lib/weeklyFeedbackEngine';

interface QuotaSnapshot {
  used: number;
  limit: number;
  remaining: number;
  resetAt: string;
}

interface CoachMessage {
  id: string;
  question: string;
  answer: string;
}

const QUICK_PROMPTS = [
  { label: 'Calories?', query: 'Should I adjust my calories this week?' },
  { label: 'Deload?', query: 'Do I need a deload week soon?' },
  { label: 'Volume?', query: 'Which muscle groups need more or fewer weekly sets?' },
  { label: 'Protein?', query: 'Is my protein intake enough for my current phase?' },
];

export function ProgressFeedbackTab({
  report,
  energyUnit,
  onApplyCalories,
}: {
  report: WeeklyFeedbackReport;
  energyUnit: 'kcal' | 'kj';
  onApplyCalories: (kcal: number) => Promise<void>;
}) {
  const [applyingKcal, setApplyingKcal] = useState(false);
  const [appliedKcal, setAppliedKcal] = useState(false);
  const [showPrimaryWhy, setShowPrimaryWhy] = useState(false);
  const [expandedSecondaryId, setExpandedSecondaryId] = useState<string | null>(null);

  const [quota, setQuota] = useState<QuotaSnapshot | null>(null);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [messages, setMessages] = useState<CoachMessage[]>([]);

  useEffect(() => {
    let cancelled = false;
    const loadQuota = async () => {
      try {
        const res = await fetch('/api/ai/quota', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as QuotaSnapshot;
        if (!cancelled && typeof data.remaining === 'number') {
          setQuota(data);
        }
      } catch {
        // non-fatal
      }
    };
    void loadQuota();
    return () => {
      cancelled = true;
    };
  }, []);

  const formatEnergy = (kcal: number) => {
    const val = Math.round(displayEnergyFromKcal(kcal, energyUnit));
    return `${val.toLocaleString()} ${energyUnit}`;
  };

  const handleApplyRecommendedKcal = async (kcal: number) => {
    setApplyingKcal(true);
    try {
      await onApplyCalories(kcal);
      setAppliedKcal(true);
      window.setTimeout(() => setAppliedKcal(false), 2600);
    } finally {
      setApplyingKcal(false);
    }
  };

  const submitQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || asking) return;
    if (quota && quota.remaining <= 0) {
      setAskError(
        `Daily AI limit reached (0/${quota.limit} left). Resets at ${formatQuotaResetLocalTime(
          quota.resetAt
        )}.`
      );
      return;
    }

    setAsking(true);
    setAskError(null);
    try {
      const res = await fetch('/api/progress-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          contextSummary: report.contextSummaryForAi,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        answer?: string;
        error?: string;
        quota?: QuotaSnapshot;
      };
      if (data.quota) {
        setQuota(data.quota);
      }
      if (!res.ok || !data.answer) {
        setAskError(data.error || 'Could not get an answer right now.');
        return;
      }

      setMessages((prev) => [
        {
          id: `${Date.now()}-${prev.length}`,
          question: trimmed,
          answer: data.answer!,
        },
        ...prev,
      ]);
      setQuestion('');
    } catch {
      setAskError('Network error while asking Coach AI.');
    } finally {
      setAsking(false);
    }
  };

  const remaining = quota?.remaining ?? null;
  const limit = quota?.limit ?? GEMINI_DAILY_LIMIT;
  const showLowQuotaWarning =
    remaining !== null && remaining <= GEMINI_LOW_QUOTA_WARNING_THRESHOLD;
  const isQuotaExhausted = remaining !== null && remaining <= 0;

  const primary = report.primaryItem;
  const heroTitle = primary ? primary.title : report.verdictTitle;
  const heroAction = primary ? primary.action : report.verdictSummary;
  const heroWhy = primary ? primary.rationale : null;

  const scheduleCaption = report.schedule.isSunday
    ? 'Sunday Check-In'
    : `Next Sunday check-in in ${report.schedule.daysUntilSunday}d`;

  return (
    <div className="space-y-3">
      {/* 1. Hero Takeaway: #1 highest-impact action or clean On Track status */}
      <section
        data-testid="weekly-feedback-card"
        className="rounded-2xl bg-surface border border-line p-4 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-muted">
            {scheduleCaption}
          </span>
          {heroWhy && (
            <button
              type="button"
              onClick={() => setShowPrimaryWhy((v) => !v)}
              aria-expanded={showPrimaryWhy}
              className="text-[11px] font-medium text-accent inline-flex items-center gap-0.5 hover:underline"
            >
              <span>Why</span>
              {showPrimaryWhy ? (
                <ChevronUp className="w-3 h-3" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3 h-3" aria-hidden="true" />
              )}
            </button>
          )}
        </div>

        <div className="space-y-1">
          <h2 className="text-[18px] font-semibold tracking-tight text-ink leading-snug">
            {heroTitle}
          </h2>
          <p className="text-[13px] text-muted leading-relaxed">
            {heroAction}
          </p>
        </div>

        {showPrimaryWhy && heroWhy && (
          <p className="rounded-xl bg-elevated border border-line px-3 py-2 text-[12px] text-ink/90 leading-relaxed">
            {heroWhy}
          </p>
        )}

        {(report.recommendedCaloriesKcal !== null || report.suggestDeload) && (
          <div className="flex flex-wrap gap-2">
            {report.recommendedCaloriesKcal !== null && (
              <button
                type="button"
                disabled={applyingKcal}
                onClick={() =>
                  void handleApplyRecommendedKcal(report.recommendedCaloriesKcal!)
                }
                className="h-9 px-3.5 rounded-xl bg-accent text-on-accent text-[12px] font-semibold inline-flex items-center gap-1.5 hover:brightness-105 disabled:opacity-50"
              >
                {appliedKcal ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Target updated</span>
                  </>
                ) : (
                  <>
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Apply {formatEnergy(report.recommendedCaloriesKcal)}</span>
                  </>
                )}
              </button>
            )}
            {report.suggestDeload && (
              <Link
                href="/nutrition"
                className="h-9 px-3.5 rounded-xl bg-control border border-line text-ink text-[12px] font-semibold inline-flex items-center hover:border-accent/45"
              >
                Start Deload Week
              </Link>
            )}
          </div>
        )}

        {/* 3-Tile Scannable Signal Strip */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-line tabular-nums">
          <div className="rounded-xl bg-elevated border border-line px-2.5 py-2">
            <div className="text-[10px] font-medium text-muted">Weight</div>
            <div className="text-[12.5px] font-semibold text-ink truncate mt-0.5">
              {report.signals.weightRateLabel}
            </div>
          </div>
          <div className="rounded-xl bg-elevated border border-line px-2.5 py-2">
            <div className="text-[10px] font-medium text-muted">Protein</div>
            <div className="text-[12.5px] font-semibold text-ink truncate mt-0.5">
              {report.signals.proteinLabel}
            </div>
          </div>
          <div className="rounded-xl bg-elevated border border-line px-2.5 py-2">
            <div className="text-[10px] font-medium text-muted">Lifts</div>
            <div className="text-[12.5px] font-semibold text-ink truncate mt-0.5">
              {report.signals.liftsLabel}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Secondary Actionable Notes (ONLY shown when additional changes matter; max 2) */}
      {report.secondaryItems.length > 0 && (
        <section className="rounded-2xl bg-surface border border-line divide-y divide-line overflow-hidden">
          {report.secondaryItems.map((item) => {
            const expanded = expandedSecondaryId === item.id;
            return (
              <div key={item.id} className="p-3.5 space-y-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedSecondaryId(expanded ? null : item.id)
                  }
                  aria-expanded={expanded}
                  className="w-full flex items-start justify-between gap-2 text-left"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[13px] font-semibold text-ink leading-snug">
                      {item.title}
                    </div>
                    <p className="text-[12px] text-muted leading-snug">
                      {item.action}
                    </p>
                  </div>
                  {expanded ? (
                    <ChevronUp className="w-4 h-4 text-muted shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-muted shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                </button>
                {expanded && (
                  <p className="text-[11.5px] text-ink/85 bg-elevated border border-line rounded-xl px-3 py-2 leading-relaxed">
                    {item.rationale}
                  </p>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* 3. Ask Coach AI (Clean, compact conversational query) */}
      <section
        data-testid="progress-ai-coach"
        className="rounded-2xl bg-surface border border-line p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CoachAiIcon className="w-4 h-4 text-accent shrink-0" />
            <h3 className="text-[14px] font-semibold text-ink truncate">
              Ask Coach
            </h3>
          </div>
          {remaining !== null && (
            <span className="text-[11px] font-medium text-muted tabular-nums shrink-0">
              {remaining}/{limit} left
            </span>
          )}
        </div>

        {/* Low-Quota Warning (shown when <= 10 AI requests remaining) */}
        {showLowQuotaWarning && quota && (
          <div
            role="status"
            data-testid="ai-low-quota-warning"
            className={`rounded-xl border px-3 py-2 flex items-start gap-2 text-[12px] leading-snug ${
              isQuotaExhausted
                ? 'bg-danger/10 border-danger/35 text-danger'
                : 'bg-accent-tint border-accent/40 text-ink'
            }`}
          >
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                isQuotaExhausted ? 'text-danger' : 'text-accent'
              }`}
              aria-hidden="true"
            />
            <span>
              {isQuotaExhausted
                ? `0 of ${limit} AI requests left today. Resets ${formatQuotaResetLocalTime(
                    quota.resetAt
                  )}.`
                : `${remaining} of ${limit} AI requests left today. Resets ${formatQuotaResetLocalTime(
                    quota.resetAt
                  )}.`}
            </span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(question);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={question}
            maxLength={600}
            disabled={asking || isQuotaExhausted}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              isQuotaExhausted
                ? 'Daily AI limit reached'
                : 'Ask about calories, lifts, or recovery...'
            }
            aria-label="Ask Coach AI a question"
            className="flex-1 min-w-0 h-10 rounded-xl bg-control border border-line px-3 text-[13px] text-ink placeholder:text-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={asking || isQuotaExhausted || question.trim().length < 3}
            aria-label="Send question to Coach AI"
            className="h-10 px-3.5 rounded-xl bg-accent text-on-accent text-[12px] font-semibold inline-flex items-center gap-1.5 hover:brightness-105 disabled:opacity-45 shrink-0"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{asking ? '...' : 'Ask'}</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={asking || isQuotaExhausted}
              onClick={() => void submitQuestion(chip.query)}
              className="px-2.5 py-1 rounded-lg bg-elevated border border-line text-[11.5px] font-medium text-muted hover:text-ink hover:border-accent/45 transition-colors disabled:opacity-40"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {askError && (
          <div
            role="alert"
            className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger"
          >
            {askError}
          </div>
        )}

        {messages.length > 0 && (
          <div className="space-y-2 pt-1 border-t border-line">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className="rounded-xl bg-elevated border border-line p-3 space-y-1.5 select-text"
              >
                <div className="text-[11.5px] font-semibold text-accent">
                  {msg.question}
                </div>
                <p className="text-[12.5px] text-ink leading-relaxed whitespace-pre-line">
                  {msg.answer}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
