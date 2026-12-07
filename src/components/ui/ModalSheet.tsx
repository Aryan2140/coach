'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

export function ModalSheet({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  closeLabel = 'Close',
  maxWidthClass = 'max-w-md',
  surfaceClass = 'bg-surface',
  bodyClassName = 'flex-1 overflow-y-auto p-4',
  children,
}: {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  closeLabel?: string;
  maxWidthClass?: string;
  surfaceClass?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[60] bg-[var(--bg-overlay)] backdrop-blur-sm flex items-end sm:items-center justify-center p-2 sm:p-4"
        >
          <motion.div
            initial={{ y: 36, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full ${maxWidthClass} max-h-[88dvh] rounded-2xl ${surfaceClass} border border-line-strong flex flex-col overflow-hidden`}
          >
            <div className="px-4 py-2.5 border-b border-line bg-surface flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  {icon}
                  <h2 className="text-[16px] font-semibold text-ink truncate">{title}</h2>
                </div>
                {subtitle && (
                  <p className="text-[12px] text-muted mt-0.5 tabular-nums">{subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="w-12 h-12 min-w-12 min-h-12 -mr-2 rounded-xl flex items-center justify-center text-muted hover:text-ink shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className={bodyClassName}>{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
