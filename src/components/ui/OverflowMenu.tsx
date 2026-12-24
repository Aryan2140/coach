'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';

export interface OverflowMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  tone?: 'default' | 'danger' | 'accent';
  onSelect: () => void;
}

interface MenuPosition {
  top: number;
  left: number;
  maxHeight: number;
  ready: boolean;
}

export function OverflowMenu({
  items,
  ariaLabel = 'More actions',
  buttonClassName = 'w-12 h-12 min-w-12 min-h-12 rounded-xl bg-surface border border-line flex items-center justify-center text-muted hover:text-ink',
}: {
  items: OverflowMenuItem[];
  ariaLabel?: string;
  buttonClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<MenuPosition>({
    top: 0,
    left: 0,
    maxHeight: 320,
    ready: false,
  });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = useCallback(() => {
    if (!buttonRef.current || !menuRef.current) return;
    const btnRect = buttonRef.current.getBoundingClientRect();
    const menuRect = menuRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Keep clear of top status bar and bottom navigation bar (~84px)
    const topMargin = 12;
    const bottomSafe = 84;
    const usableBottom = Math.max(topMargin + 120, vh - bottomSafe);
    const maxMenuH = Math.max(120, usableBottom - topMargin);
    const naturalH = Math.min(menuRect.height || 180, maxMenuH);
    const menuW = Math.max(176, menuRect.width || 176);

    const spaceBelow = usableBottom - btnRect.bottom - 6;
    const spaceAbove = btnRect.top - topMargin - 6;

    let top: number;
    if (spaceBelow >= naturalH || spaceBelow >= spaceAbove) {
      top = Math.min(btnRect.bottom + 6, usableBottom - naturalH);
    } else {
      top = Math.max(topMargin, btnRect.top - 6 - naturalH);
    }
    top = Math.max(topMargin, Math.min(top, usableBottom - naturalH));

    const left = Math.max(
      12,
      Math.min(btnRect.right - menuW, vw - menuW - 12)
    );

    setPos({
      top,
      left,
      maxHeight: maxMenuH,
      ready: true,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition, items.length]);

  useEffect(() => {
    if (!open) return;

    const rafId = window.requestAnimationFrame(() => {
      const firstItem = menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
      firstItem?.focus();
    });

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      const inTrigger = containerRef.current?.contains(target);
      const inMenu = menuRef.current?.contains(target);
      if (!inTrigger && !inMenu) {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
        return;
      }

      if (
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp' ||
        e.key === 'Home' ||
        e.key === 'End'
      ) {
        const menuItems = Array.from(
          menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []
        );
        if (menuItems.length === 0) return;
        e.preventDefault();
        const currentIdx = menuItems.indexOf(
          document.activeElement as HTMLButtonElement
        );
        let nextIdx = 0;
        if (e.key === 'Home') {
          nextIdx = 0;
        } else if (e.key === 'End') {
          nextIdx = menuItems.length - 1;
        } else if (e.key === 'ArrowDown') {
          nextIdx = currentIdx < 0 ? 0 : (currentIdx + 1) % menuItems.length;
        } else {
          nextIdx =
            currentIdx <= 0 ? menuItems.length - 1 : currentIdx - 1;
        }
        menuItems[nextIdx]?.focus();
      }
    };
    const handleReposition = () => {
      updatePosition();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [open, updatePosition]);

  if (items.length === 0) return null;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          setPos((prev) => ({ ...prev, ready: false }));
          setOpen((prev) => !prev);
        }}
        className={buttonClassName}
      >
        <MoreHorizontal className="w-5 h-5" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              maxHeight: pos.maxHeight,
              visibility: pos.ready ? 'visible' : 'hidden',
            }}
            className="z-[90] min-w-[176px] overflow-y-auto rounded-xl bg-surface border border-line-strong [box-shadow:var(--shadow-nav)] p-1"
          >
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className={`w-full min-h-12 px-3 rounded-lg text-left text-[13px] font-medium flex items-center gap-2.5 hover:bg-elevated focus-visible:outline-none focus-visible:bg-elevated focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent transition-colors ${
                  item.tone === 'danger'
                    ? 'text-danger'
                    : item.tone === 'accent'
                    ? 'text-accent'
                    : 'text-ink'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>,
          document.body
        )}
    </div>
  );
}
