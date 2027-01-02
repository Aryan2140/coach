'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import {
  useAppData,
  useWorkoutSession,
} from '@/components/providers/AppDataProvider';
import { CARDIO_TIMER_EVENT, readCardioTimerState } from '@/lib/cardio';

type NavTabKind = 'home' | 'nutrition' | 'cardio' | 'progress';

interface NavTab {
  href: string;
  label: string;
  kind: NavTabKind;
}

const LEFT_TABS: NavTab[] = [
  { href: '/', label: 'Home', kind: 'home' },
  { href: '/nutrition', label: 'Nutrition', kind: 'nutrition' },
];

const RIGHT_TABS: NavTab[] = [
  { href: '/cardio', label: 'Cardio', kind: 'cardio' },
  { href: '/progress', label: 'Progress', kind: 'progress' },
];

const ALL_TABS: NavTab[] = [...LEFT_TABS, ...RIGHT_TABS];

const LENS_X_SPRING = { stiffness: 460, damping: 30, mass: 0.75 };
const LENS_SCALE_SPRING = { stiffness: 520, damping: 24, mass: 0.65 };
const TACTILE_SPRING = { type: 'spring' as const, stiffness: 520, damping: 24, mass: 0.7 };

function AnimatedHomeIcon({
  active,
  reducedMotion,
}: {
  active: boolean;
  reducedMotion: boolean;
}) {
  const sw = active ? 2.2 : 1.75;
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-[19px] h-[19px]"
      initial={false}
      animate={
        reducedMotion
          ? { y: 0 }
          : { y: active ? [0, -2, 0.5, 0] : 0, scale: active ? [1, 1.06, 1] : 1 }
      }
      transition={{ duration: 0.36, ease: 'easeOut' }}
    >
      <motion.path
        d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6.5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1V21H4a1 1 0 0 1-1-1v-9.5Z"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={{ fillOpacity: active ? 0.14 : 0 }}
        fill="currentColor"
      />
      <motion.path
        d="M9.5 21v-6a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={
          reducedMotion ? undefined : { opacity: active ? [0.45, 1] : 0.78 }
        }
        transition={{ duration: 0.25 }}
      />
    </motion.svg>
  );
}

function AnimatedNutritionIcon({
  active,
  reducedMotion,
}: {
  active: boolean;
  reducedMotion: boolean;
}) {
  const sw = active ? 2.2 : 1.75;
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-[19px] h-[19px] overflow-visible">
      <motion.g
        style={{ transformOrigin: '8px 18px' }}
        initial={false}
        animate={
          reducedMotion
            ? { rotate: 0 }
            : { rotate: active ? [0, -10, 4, 0] : 0, y: active ? [0, -1, 0] : 0 }
        }
        transition={{ duration: 0.42, ease: 'easeOut' }}
      >
        <path
          d="M5 3v6a3 3 0 0 0 6 0V3M8 3v18"
          stroke="currentColor"
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </motion.g>
      <motion.g
        style={{ transformOrigin: '17px 18px' }}
        initial={false}
        animate={
          reducedMotion
            ? { rotate: 0 }
            : { rotate: active ? [0, 10, -4, 0] : 0, y: active ? [0, -1, 0] : 0 }
        }
        transition={{ duration: 0.42, ease: 'easeOut', delay: active ? 0.04 : 0 }}
      >
        <path
          d="M17.5 3c-1.8 2-2.5 5-2.5 8.5v2h2.5V21"
          stroke="currentColor"
          strokeWidth={sw}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </motion.g>
    </svg>
  );
}

function AnimatedCardioIcon({
  active,
  running,
  reducedMotion,
}: {
  active: boolean;
  running: boolean;
  reducedMotion: boolean;
}) {
  const sw = active ? 2.1 : 1.75;
  const beating = (active || running) && !reducedMotion;

  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-[20px] h-[20px] overflow-visible"
      initial={false}
      animate={
        beating
          ? { scale: [1, 1.12, 0.96, 1.05, 1] }
          : { scale: 1 }
      }
      transition={
        beating
          ? {
              duration: 0.78,
              times: [0, 0.25, 0.5, 0.78, 1],
              ease: 'easeInOut',
            }
          : { duration: 0.22 }
      }
    >
      <motion.path
        d="M12 20.2s-7.4-4.7-9.2-9C1.2 7.5 3.6 4 7.3 4c2.1 0 3.7 1.1 4.7 2.6C13 5.1 14.6 4 16.7 4c3.7 0 6.1 3.5 4.5 7.2-1.8 4.3-9.2 9-9.2 9Z"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinejoin="round"
        fill="currentColor"
        initial={false}
        animate={{ fillOpacity: active ? 0.16 : 0 }}
      />
      <motion.path
        d="M4.2 12.2h3.1l1.4-2.8 2 5.4 1.8-4 1.1 1.4h6.2"
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={
          beating
            ? {
                pathLength: [1, 0, 0, 1],
                pathOffset: [0, 1, 0, 0],
                opacity: [1, 1, 0, 1],
              }
            : { pathLength: 1, pathOffset: 0, opacity: 1 }
        }
        transition={
          beating
            ? {
                duration: 1.0,
                times: [0, 0.46, 0.47, 1],
                ease: 'easeInOut',
              }
            : { duration: 0.22 }
        }
      />
    </motion.svg>
  );
}

function AnimatedProgressIcon({
  active,
  reducedMotion,
}: {
  active: boolean;
  reducedMotion: boolean;
}) {
  const sw = active ? 2.2 : 1.75;
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-[19px] h-[19px] overflow-visible">
      <path
        d="M3.5 3.5v16a1 1 0 0 0 1 1h16"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <motion.path
        d="M7 15.5l4-4 3 2.5 5.5-6"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={
          reducedMotion
            ? { pathLength: 1 }
            : { pathLength: active ? [0, 1] : 1 }
        }
        transition={{ duration: 0.68, ease: 'easeOut' }}
      />
      <motion.circle
        cx="19.5"
        cy="8"
        r="2"
        fill="currentColor"
        initial={false}
        animate={
          reducedMotion
            ? { scale: active ? 1 : 0 }
            : { scale: active ? [0, 1.3, 1] : 0 }
        }
        transition={{ duration: 0.5, delay: active ? 0.42 : 0, ease: 'easeOut' }}
      />
    </svg>
  );
}

function BarbellIcon({
  active,
  reducedMotion,
}: {
  active: boolean;
  reducedMotion: boolean;
}) {
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      className="w-6 h-6 overflow-visible"
      initial={false}
      animate={
        reducedMotion
          ? { rotate: -45, scale: 1 }
          : {
              rotate: active ? [-55, -39, -47, -45] : -45,
              scale: active ? [0.94, 1.06, 0.99, 1] : 1,
            }
      }
      transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
    >
      <rect x="6.5" y="10.75" width="11" height="2.5" rx="1.25" fill="currentColor" />
      <motion.rect
        x="5.2"
        y="6.5"
        width="2.6"
        height="11"
        rx="1.2"
        fill="currentColor"
        initial={false}
        animate={reducedMotion ? undefined : { x: active ? [-1.8, 0.35, 0] : 0 }}
        transition={{ duration: 0.62, ease: 'easeOut' }}
      />
      <motion.g
        initial={false}
        animate={reducedMotion ? undefined : { x: active ? [-2.7, 0.25, 0] : 0 }}
        transition={{ duration: 0.68, delay: active ? 0.08 : 0, ease: 'easeOut' }}
      >
        <rect x="2.3" y="8.25" width="2.3" height="7.5" rx="1.1" fill="currentColor" />
        <rect x="0.7" y="10.75" width="1.3" height="2.5" rx="0.65" fill="currentColor" />
      </motion.g>
      <motion.rect
        x="16.2"
        y="6.5"
        width="2.6"
        height="11"
        rx="1.2"
        fill="currentColor"
        initial={false}
        animate={reducedMotion ? undefined : { x: active ? [1.8, -0.35, 0] : 0 }}
        transition={{ duration: 0.62, ease: 'easeOut' }}
      />
      <motion.g
        initial={false}
        animate={reducedMotion ? undefined : { x: active ? [2.7, -0.25, 0] : 0 }}
        transition={{ duration: 0.68, delay: active ? 0.08 : 0, ease: 'easeOut' }}
      >
        <rect x="19.4" y="8.25" width="2.3" height="7.5" rx="1.1" fill="currentColor" />
        <rect x="22" y="10.75" width="1.3" height="2.5" rx="0.65" fill="currentColor" />
      </motion.g>
    </motion.svg>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const { userId } = useAppData();
  const { loggedSlots, sessionCompleted } = useWorkoutSession();
  const [cardioRunning, setCardioRunning] = useState(false);

  const navRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Array<HTMLAnchorElement | null>>([null, null, null, null]);
  const slotMetricsRef = useRef<Array<{ left: number; width: number; center: number }>>([]);
  const initializedRef = useRef(false);

  const [lensWidth, setLensWidth] = useState<number>(0);
  const [lensReady, setLensReady] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const rawX = useMotionValue(0);
  const rawScaleX = useMotionValue(1);
  const rawScaleY = useMotionValue(1);

  const lensX = useSpring(rawX, LENS_X_SPRING);
  const lensScaleX = useSpring(rawScaleX, LENS_SCALE_SPRING);
  const lensScaleY = useSpring(rawScaleY, LENS_SCALE_SPRING);

  const gestureRef = useRef<{
    pointerId: number | null;
    startX: number;
    lastX: number;
    lastTime: number;
    gliding: boolean;
    suppressNextClick: boolean;
  }>({
    pointerId: null,
    startX: 0,
    lastX: 0,
    lastTime: 0,
    gliding: false,
    suppressNextClick: false,
  });

  useEffect(() => {
    if (!userId) return;
    const sync = () => {
      const state = readCardioTimerState(userId);
      setCardioRunning(Boolean(state?.running));
    };
    sync();
    window.addEventListener(CARDIO_TIMER_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CARDIO_TIMER_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [userId, pathname]);

  const isActive = useCallback(
    (href: string) => {
      if (href === '/') return pathname === '/';
      return pathname === href || pathname.startsWith(`${href}/`);
    },
    [pathname]
  );

  const activeTabIndex = ALL_TABS.findIndex((t) => isActive(t.href));
  const workoutActive = isActive('/workout');
  const hasInProgressWorkout =
    !workoutActive && !sessionCompleted && Object.keys(loggedSlots).length > 0;

  const measureSlots = useCallback(
    (instant: boolean) => {
      const navEl = navRef.current;
      if (!navEl) return;
      const metrics = ALL_TABS.map((_, idx) => {
        const el = tabRefs.current[idx];
        if (!el) return { left: 0, width: 0, center: 0 };
        return {
          left: el.offsetLeft,
          width: el.offsetWidth,
          center: el.offsetLeft + el.offsetWidth / 2,
        };
      });
      slotMetricsRef.current = metrics;
      const targetIdx = activeTabIndex >= 0 ? activeTabIndex : 0;
      const slot = metrics[targetIdx];
      if (!slot || slot.width <= 0) return;

      setLensWidth(slot.width);
      if (instant || !initializedRef.current || prefersReducedMotion) {
        rawX.jump(slot.left);
        lensX.jump(slot.left);
        initializedRef.current = true;
      } else {
        rawX.set(slot.left);
      }
      setLensReady(true);
    },
    [activeTabIndex, lensX, prefersReducedMotion, rawX]
  );

  useEffect(() => {
    measureSlots(!initializedRef.current);
  }, [measureSlots]);

  useEffect(() => {
    const navEl = navRef.current;
    if (!navEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      measureSlots(true);
    });
    ro.observe(navEl);
    return () => ro.disconnect();
  }, [measureSlots]);

  const findNearestSlotIndex = (localCenterX: number): number => {
    const metrics = slotMetricsRef.current;
    if (metrics.length === 0) return 0;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < metrics.length; i++) {
      const d = Math.abs(metrics[i].center - localCenterX);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const handleNavPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    // Ignore presses on the central Workout FAB
    if (target?.closest('[data-nav-fab="true"]')) return;

    const navEl = navRef.current;
    if (!navEl || slotMetricsRef.current.length === 0) return;

    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      lastX: e.clientX,
      lastTime: performance.now(),
      gliding: false,
      suppressNextClick: false,
    };

    const rect = navEl.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const idx = findNearestSlotIndex(localX);
    const slot = slotMetricsRef.current[idx];
    if (slot) {
      setIsInteracting(true);
      setHoverIdx(idx);
      if (!prefersReducedMotion) {
        rawX.set(slot.left);
        rawScaleX.set(1.06);
        rawScaleY.set(1.08);
      }
    }
  };

  const handleNavPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const g = gestureRef.current;
    if (g.pointerId !== e.pointerId) return;
    const navEl = navRef.current;
    const metrics = slotMetricsRef.current;
    if (!navEl || metrics.length === 0) return;

    const dx = e.clientX - g.startX;
    if (!g.gliding && Math.abs(dx) > 6) {
      g.gliding = true;
      g.suppressNextClick = true;
      try {
        navEl.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture failures on synthetic events
      }
    }

    if (!g.gliding) return;

    const rect = navEl.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const first = metrics[0];
    const last = metrics[metrics.length - 1];
    const halfW = (first?.width || lensWidth || 64) / 2;
    const clampedLeft = Math.max(
      first.left,
      Math.min(last.left, localX - halfW)
    );

    const now = performance.now();
    const dt = Math.max(1, now - g.lastTime);
    const speed = Math.abs(e.clientX - g.lastX) / dt;
    g.lastX = e.clientX;
    g.lastTime = now;

    const nearestIdx = findNearestSlotIndex(localX);
    setHoverIdx(nearestIdx);

    if (prefersReducedMotion) {
      rawX.jump(metrics[nearestIdx].left);
      return;
    }

    rawX.set(clampedLeft);
    const stretch = Math.min(0.14, speed * 0.08);
    rawScaleX.set(1.06 + stretch);
    rawScaleY.set(Math.max(0.93, 1.04 - stretch * 0.55));
  };

  const finishNavGesture = (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
    const g = gestureRef.current;
    if (g.pointerId !== e.pointerId) return;
    g.pointerId = null;

    const wasGliding = g.gliding;
    g.gliding = false;

    setIsInteracting(false);
    rawScaleX.set(1);
    rawScaleY.set(1);

    const metrics = slotMetricsRef.current;
    const navEl = navRef.current;

    if (wasGliding && !cancelled && navEl && metrics.length > 0) {
      const rect = navEl.getBoundingClientRect();
      const targetIdx = findNearestSlotIndex(e.clientX - rect.left);
      const targetSlot = metrics[targetIdx];
      const targetTab = ALL_TABS[targetIdx];
      if (targetSlot) {
        rawX.set(targetSlot.left);
      }
      setHoverIdx(null);

      if (targetTab && !isActive(targetTab.href)) {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try {
            navigator.vibrate(8);
          } catch {
            // ignore vibration errors
          }
        }
        router.push(targetTab.href);
      }
      return;
    }

    setHoverIdx(null);
    if (activeTabIndex >= 0 && metrics[activeTabIndex]) {
      rawX.set(metrics[activeTabIndex].left);
    }
  };

  const renderIcon = (kind: NavTabKind, active: boolean) => {
    switch (kind) {
      case 'home':
        return <AnimatedHomeIcon active={active} reducedMotion={prefersReducedMotion} />;
      case 'nutrition':
        return (
          <AnimatedNutritionIcon active={active} reducedMotion={prefersReducedMotion} />
        );
      case 'cardio':
        return (
          <AnimatedCardioIcon
            active={active}
            running={cardioRunning}
            reducedMotion={prefersReducedMotion}
          />
        );
      case 'progress':
        return (
          <AnimatedProgressIcon active={active} reducedMotion={prefersReducedMotion} />
        );
    }
  };

  const renderTab = (tab: NavTab, index: number) => {
    const active = isActive(tab.href);
    const highlighted = isInteracting ? hoverIdx === index : active;

    return (
      <Link
        key={tab.href}
        ref={(el) => {
          tabRefs.current[index] = el;
        }}
        href={tab.href}
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
        aria-current={active ? 'page' : undefined}
        onClick={(e) => {
          if (gestureRef.current.suppressNextClick) {
            gestureRef.current.suppressNextClick = false;
            e.preventDefault();
          }
        }}
        className={`relative z-10 flex flex-col items-center justify-center gap-0.5 h-[48px] min-h-[48px] min-w-[48px] rounded-full transition-colors select-none touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
          highlighted ? 'text-accent' : 'text-muted hover:text-ink'
        }`}
      >
        <motion.div
          whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
          transition={TACTILE_SPRING}
          className="relative flex flex-col items-center justify-center gap-0.5"
        >
          <div className="relative flex items-center justify-center">
            {renderIcon(tab.kind, highlighted)}
            {tab.kind === 'cardio' && cardioRunning && (
              <span
                aria-label="Cardio timer running"
                className="absolute -top-0.5 -right-1 w-1.5 h-1.5 rounded-full bg-accent"
              />
            )}
          </div>
          <span className="text-[10px] font-medium tracking-tight leading-none">
            {tab.label}
          </span>
        </motion.div>
      </Link>
    );
  };

  const showLens = lensReady && (activeTabIndex >= 0 || isInteracting);

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 pointer-events-none px-4 pb-[max(12px,env(safe-area-inset-bottom))]">
      <nav
        ref={navRef}
        aria-label="Primary Navigation"
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={handleNavPointerDown}
        onPointerMove={handleNavPointerMove}
        onPointerUp={(e) => finishNavGesture(e, false)}
        onPointerCancel={(e) => finishNavGesture(e, true)}
        className="pointer-events-auto relative mx-auto max-w-[420px] h-[60px] rounded-full glass-dock px-1.5 grid grid-cols-[1fr_1fr_auto_1fr_1fr] items-center gap-0.5 touch-none"
      >
        {/* Reactive Liquid Glass Lens Indicator (GPU-composited transform + opacity only) */}
        <motion.div
          aria-hidden="true"
          data-testid="nav-glass-lens"
          style={{
            width: lensWidth > 0 ? lensWidth : undefined,
            x: lensX,
            scaleX: lensScaleX,
            scaleY: lensScaleY,
            willChange: 'transform, opacity',
          }}
          animate={{ opacity: showLens ? 1 : 0 }}
          transition={{ duration: 0.16 }}
          className={`pointer-events-none absolute top-[6px] left-0 h-[48px] rounded-full transition-[background-color,border-color,box-shadow] duration-150 ${
            isInteracting
              ? 'bg-white/[0.16] border border-white/[0.32] shadow-[inset_0_1px_0_rgba(255,255,255,0.42),inset_0_-1px_0_rgba(255,255,255,0.10),0_4px_16px_rgba(0,0,0,0.28)]'
              : 'bg-[var(--nav-active-pill)] border border-white/[0.16] shadow-[inset_0_1px_0_rgba(255,255,255,0.24),inset_0_-1px_0_rgba(255,255,255,0.05)]'
          }`}
        />

        {LEFT_TABS.map((tab, i) => renderTab(tab, i))}

        <div className="relative z-10 flex items-center justify-center px-1.5">
          <Link
            href="/workout"
            data-nav-fab="true"
            aria-label="Workout"
            aria-current={workoutActive ? 'page' : undefined}
            className="relative flex items-center justify-center min-w-[68px] min-h-[68px] -my-2.5 rounded-full touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <motion.div
              whileTap={prefersReducedMotion ? undefined : { scale: 0.93 }}
              animate={
                prefersReducedMotion ? undefined : { y: workoutActive ? -1 : 0 }
              }
              transition={TACTILE_SPRING}
              className="relative flex items-center justify-center"
            >
              {hasInProgressWorkout && !prefersReducedMotion && (
                <motion.span
                  aria-hidden="true"
                  animate={{ opacity: [0.3, 0, 0.3], scale: [1, 1.12, 1] }}
                  transition={{
                    duration: 3.5,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  }}
                  className="absolute inset-0 rounded-full border border-accent/60 pointer-events-none"
                />
              )}

              {/* Subtle translucent glass halo ring framing the tactile theme-accent dumbbell FAB */}
              <div
                className={`p-[4px] rounded-full bg-white/[0.08] border backdrop-blur-md shadow-[0_10px_28px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.2)] transition-colors ${
                  workoutActive ? 'border-accent/50' : 'border-white/14'
                }`}
              >
                <div className="w-[58px] h-[58px] rounded-full glass-pill-accent flex items-center justify-center">
                  <BarbellIcon
                    active={workoutActive}
                    reducedMotion={prefersReducedMotion}
                  />
                </div>
              </div>
            </motion.div>
          </Link>
        </div>

        {RIGHT_TABS.map((tab, i) => renderTab(tab, i + LEFT_TABS.length))}
      </nav>
    </div>
  );
}
