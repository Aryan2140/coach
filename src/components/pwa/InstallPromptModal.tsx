'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { detectInstallInstructions } from '@/lib/pwaInstall';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const subscribeNoop = () => () => {};

export function InstallPromptModal() {
  const isClient = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );
  const [dismissed, setDismissed] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);

  const info = useMemo(
    () => (isClient ? detectInstallInstructions() : null),
    [isClient]
  );

  const open = Boolean(info?.shouldShow && !dismissed);

  useEffect(() => {
    if (!info?.shouldShow) return;

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDismissed(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [info?.shouldShow]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDismissed(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open || !info) return null;

  const closeModal = () => setDismissed(true);

  const handleNativeInstall = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDismissed(true);
      }
    } catch {
      // Fall back to keeping the manual instructions visible
    } finally {
      setDeferredPrompt(null);
      setInstalling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      role="presentation"
      onClick={closeModal}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="coach-install-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-surface border border-line-strong shadow-2xl p-5 space-y-4 text-ink"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-accent-tint border border-accent/30 flex items-center justify-center text-accent shrink-0">
              <Smartphone className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="coach-install-title"
                className="text-[15px] font-semibold leading-tight text-ink"
              >
                {info.heading}
              </h2>
              <p className="text-[11px] font-medium text-accent mt-0.5">
                {info.browserLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close install instructions"
            onClick={closeModal}
            className="w-8 h-8 rounded-lg border border-line bg-elevated flex items-center justify-center text-muted hover:text-ink transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-[13px] text-muted leading-snug">{info.subtitle}</p>

        <ol className="space-y-2.5">
          {info.steps.map((step, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-[13px] text-ink leading-snug">
              <span className="w-5 h-5 rounded-full bg-elevated border border-line text-[11px] font-semibold text-accent flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                {idx + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>

        {info.note && (
          <p className="text-[11px] text-muted bg-elevated border border-line rounded-xl px-3 py-2 leading-snug">
            {info.note}
          </p>
        )}

        <div className="flex items-center gap-2 pt-1">
          {deferredPrompt && (
            <button
              type="button"
              disabled={installing}
              onClick={() => void handleNativeInstall()}
              className="flex-1 min-h-11 rounded-xl bg-accent text-on-accent text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 transition-opacity disabled:opacity-60"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>{installing ? 'Installing…' : 'Install COACH'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={closeModal}
            className={`${
              deferredPrompt ? 'px-4' : 'w-full'
            } min-h-11 rounded-xl border border-line bg-elevated text-[13px] font-medium text-ink hover:border-line-strong transition-colors`}
          >
            {deferredPrompt ? 'Not now' : 'Continue in Browser'}
          </button>
        </div>
      </div>
    </div>
  );
}
