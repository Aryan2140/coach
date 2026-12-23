'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  CheckCircle2,
  Flame,
  Send,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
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
  'Should I adjust my calories this week?',
  'Do I need a deload week soon?',
  'Which muscle groups need more weekly sets?',
  'Is my protein intake enough for my phase?',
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

  const verdictStyle =
    report.verdict === 'on_track'
      ? {
          badge: 'On Track',
          cardCls: 'bg-accent-tint/70 border-accent/35',
          badgeCls: 'bg-surface border-accent/40 text-accent',
          Icon: CheckCircle2,
        }
      : report.verdict === 'deload_watch'
      ? {
          badge: 'Deload Watch',
          cardCls: 'bg-danger/8 border-danger/30',
          badgeCls: 'bg-danger/15 border-danger/35 text-danger',
          Icon: AlertTriangle,
        }
      : report.verdict === 'adjust'
      ? {
          badge: 'Adjustments Ready',
          cardCls: 'bg-surface border-accent/35',
          badgeCls: 'bg-accent-tint border-accent/35 text-accent',
          Icon: TrendingUp,
        }
      : {
          badge: 'Building Data',
          cardCls: 'bg-surface border-line',
          badgeCls: 'bg-control border-line text-muted',
          Icon: CalendarCheck,
        };

  const VerdictIcon = verdictStyle.Icon;

  return (
    <div className="space-y-3">
      {/* 1. Sunday Weekly Check-In Verdict */}
      <section
        data-testid="weekly-feedback-card"
        className={`rounded-2xl border p-4 space-y-3 ${verdictStyle.cardCls}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-accent">
              <CalendarCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{report.schedule.label}</span>
            </div>
            <h2 className="text-[16px] font-semibold text-ink leading-snug">
              {report.verdictTitle}
            </h2>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-semibold shrink-0 ${verdictStyle.badgeCls}`}
          >
            {verdictStyle.badge}
          </span>
        </div>

        <p className="text-[12.5px] text-ink/90 leading-relaxed">
          {report.verdictSummary}
        </p>

        {/* Actionable one-tap buttons when suggested */}
        {(report.recommendedCaloriesKcal !== null || report.suggestDeload) && (
          <div className="flex flex-wrap gap-2 pt-1">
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
                    <span>Updated target</span>
                  </>
                ) : (
                  <>
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      Apply {formatEnergy(report.recommendedCaloriesKcal)}
                    </span>
                  </>
                )}
              </button>
            )}
            {report.suggestDeload && (
              <Link
                href="/nutrition"
                className="h-9 px-3.5 rounded-xl bg-surface border border-line-strong text-ink text-[12px] font-semibold inline-flex items-center gap-1.5 hover:border-accent/45"
              >
                <VerdictIcon className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                <span>Start Deload Week</span>
              </Link>
            )}
          </div>
        )}
      </section>

      {/* 2. Science-Based Breakdown Items */}
      {report.items.length > 0 && (
        <section className="rounded-2xl bg-surface border border-line p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold text-ink">
              Weekly Breakdown
            </h3>
            <span className="text-[11px] text-muted">
              Evidence-based check-in
            </span>
          </div>

          <div className="space-y-2">
            {report.items.map((item) => {
              const pill =
                item.tone === 'focus'
                  ? 'bg-danger/10 border-danger/30 text-danger'
                  : item.tone === 'tweak'
                  ? 'bg-accent-tint border-accent/35 text-accent'
                  : 'bg-control border-line text-muted';
              const pillText =
                item.tone === 'focus'
                  ? 'Priority'
                  : item.tone === 'tweak'
                  ? 'Tweak'
                  : 'Good';

              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-elevated border border-line p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-ink">
                      {item.title}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${pill}`}
                    >
                      {pillText}
                    </span>
                  </div>
                  <p className="text-[12.5px] font-medium text-ink leading-snug">
                    {item.action}
                  </p>
                  <p className="text-[11.5px] text-muted leading-snug">
                    {item.rationale}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Ask Coach AI (Gemini Q&A) */}
      <section
        data-testid="progress-ai-coach"
        className="rounded-2xl bg-surface border border-line p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h3 className="text-[14px] font-semibold text-ink truncate">
                Ask Coach AI
              </h3>
              <p className="text-[11px] text-muted truncate">
                Uses your current training, bodyweight, and macro trends
              </p>
            </div>
          </div>
          {remaining !== null && (
            <span className="text-[11px] font-medium text-muted tabular-nums shrink-0">
              {remaining}/{limit} left
            </span>
          )}
        </div>

        {/* Low-Quota Warning (when <= 10 AI requests remaining) */}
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
                ? `0 of ${limit} AI requests remaining today. Resets at ${formatQuotaResetLocalTime(
                    quota.resetAt
                  )}.`
                : `Low AI quota: ${remaining} of ${limit} AI requests remaining today. Resets at ${formatQuotaResetLocalTime(
                    quota.resetAt
                  )}.`}
            </span>
          </div>
        )}

        {/* Quick Prompt Chips */}
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={asking || isQuotaExhausted}
              onClick={() => void submitQuestion(chip)}
              className="px-2.5 py-1.5 rounded-lg bg-elevated border border-line text-[11.5px] font-medium text-ink hover:border-accent/45 hover:text-accent transition-colors disabled:opacity-40 text-left"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Question Form */}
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
                : 'Ask about volume, calories, plateaus, or recovery...'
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
            <span>{asking ? 'Thinking' : 'Ask'}</span>
          </button>
        </form>

        {askError && (
          <div
            role="alert"
            className="rounded-xl bg-danger/10 border border-danger/35 px-3 py-2 text-[12px] text-danger"
          >
            {askError}
          </div>
        )}

        {/* Responses */}
        {messages.length > 0 && (
          <div className="space-y-2.5 pt-1">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className="rounded-xl bg-elevated border border-line p-3 space-y-2 select-text"
              >
                <div className="text-[12px] font-semibold text-accent">
                  Q: {msg.question}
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
