'use client';

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Download, Smartphone, X } from 'lucide-react';
import {
  detectInstallInstructions,
  INSTALL_PROMPT_EVENT,
} from '@/lib/pwaInstall';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const SCROLL_BOTTOM_THRESHOLD_PX = 160;
const MIN_SCROLLABLE_DELTA_PX = 120;
const MIN_SCROLL_OFFSET_PX = 40;
const subscribeNoop = () => () => {};

function isNearBottom(target: EventTarget | null): boolean {
  if (
    target === document ||
    target === document.documentElement ||
    target === document.body
  ) {
    const docEl = document.documentElement;
    const maxScroll = docEl.scrollHeight - window.innerHeight;
    if (maxScroll < MIN_SCROLLABLE_DELTA_PX) return false;
    return (
      window.scrollY >= MIN_SCROLL_OFFSET_PX &&
      window.scrollY >= maxScroll - SCROLL_BOTTOM_THRESHOLD_PX
    );
  }

  if (
    target instanceof HTMLElement &&
    target.matches('[data-app-scroll-container="true"]')
  ) {
    const maxScroll = target.scrollHeight - target.clientHeight;
    if (maxScroll < MIN_SCROLLABLE_DELTA_PX) return false;
    return (
      target.scrollTop >= MIN_SCROLL_OFFSET_PX &&
      target.scrollTop >= maxScroll - SCROLL_BOTTOM_THRESHOLD_PX
    );
  }

  return false;
}

export function InstallPromptModal() {
  const isClient = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );
  const [dismissed, setDismissed] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [triggered, setTriggered] = useState(false);
  const scrollTriggeredRef = useRef(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);

  const info = useMemo(
    () => (isClient ? detectInstallInstructions() : null),
    [isClient]
  );

  const canShow = Boolean(info?.shouldShow && !installed);
  const open = Boolean(canShow && triggered && !dismissed);

  useEffect(() => {
    if (!canShow) return;

    const onScroll = (e: Event) => {
      if (scrollTriggeredRef.current) return;
      if (isNearBottom(e.target)) {
        scrollTriggeredRef.current = true;
        setTriggered(true);
      }
    };

    const onPromptRequest = () => {
      setDismissed(false);
      setTriggered(true);
    };

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setInstalled(true);
      setDismissed(true);
      setDeferredPrompt(null);
    };

    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener(INSTALL_PROMPT_EVENT, onPromptRequest);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener(INSTALL_PROMPT_EVENT, onPromptRequest);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [canShow]);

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

  const closeModal = () => setDismissed(true);

  const handleNativeInstall = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalled(true);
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
    <AnimatePresence>
      {open && info && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          role="presentation"
          onClick={closeModal}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="coach-install-title"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 32, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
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
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
