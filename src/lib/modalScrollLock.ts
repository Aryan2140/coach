'use client';

import { useEffect } from 'react';

let activeModalLocks = 0;
let prevHtmlOverflow = '';
let prevBodyOverflow = '';

/**
 * Reference-counted scroll lock for modals and sheets.
 * Sets `data-modal-open="true"` on <html> so CSS can lock both document
 * scrolling and AppShell's `<main data-app-scroll-container="true">` on iOS
 * WebKit without resetting scrollTop.
 */
export function acquireModalScrollLock(): () => void {
  if (typeof document === 'undefined') return () => {};

  if (activeModalLocks === 0) {
    prevHtmlOverflow = document.documentElement.style.overflow;
    prevBodyOverflow = document.body.style.overflow;
    document.documentElement.dataset.modalOpen = 'true';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }
  activeModalLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeModalLocks = Math.max(0, activeModalLocks - 1);
    if (activeModalLocks === 0) {
      delete document.documentElement.dataset.modalOpen;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    }
  };
}

export function useModalScrollLock(isOpen: boolean): void {
  useEffect(() => {
    if (!isOpen) return;
    return acquireModalScrollLock();
  }, [isOpen]);
}
