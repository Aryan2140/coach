'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Users, UtensilsCrossed } from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import {
  buildHomeFriendsCallout,
  formatFriendMealMacrosLine,
  getVisibleFriendMeals,
  REACTION_EMOJI_DISPLAY,
  type FriendsOverviewPayload,
} from '@/lib/friends';
import { emitFriendsUpdated } from '@/lib/useFriendsOverview';
import type { FriendReactionEmoji } from '@/types/database';

const REACTION_KEYS: FriendReactionEmoji[] = ['fire', 'muscle', 'bolt'];

function formatMealAgeShort(iso: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.round(diffMs / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return 'yesterday';
}

export function FriendsHomeWidget({
  overview,
}: {
  overview: FriendsOverviewPayload | null;
}) {
  const { preferences } = usePreferences();
  const [reacting, setReacting] = useState<string | null>(null);

  const unitPrefs = useMemo(
    () => ({
      show_kg: preferences.show_kg,
      show_lbs: preferences.show_lbs,
      primary_mass_unit: preferences.primary_mass_unit,
      show_kcal: preferences.show_kcal,
      show_kj: preferences.show_kj,
      primary_energy_unit: preferences.primary_energy_unit,
    }),
    [
      preferences.show_kg,
      preferences.show_lbs,
      preferences.primary_mass_unit,
      preferences.show_kcal,
      preferences.show_kj,
      preferences.primary_energy_unit,
    ]
  );

  const callout = useMemo(() => {
    if (!overview) return null;
    return buildHomeFriendsCallout({ overview, unitPrefs });
  }, [overview, unitPrefs]);

  const visibleMeals = useMemo(
    () => (overview ? getVisibleFriendMeals(overview) : []),
    [overview]
  );

  if (!overview || !callout) return null;
  if (overview.settings.home_friends_widget_enabled === false) return null;

  const extraMeals = visibleMeals
    .filter(
      (m) => !(callout.kind === 'friend_meal' && callout.reactTarget?.targetId === m.id)
    )
    .slice(0, 2);

  const handleReact = async (emoji: FriendReactionEmoji) => {
    const target = callout.reactTarget;
    if (!target) return;
    setReacting(emoji);
    try {
      await fetch('/api/friends/reactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: target.targetType,
          targetId: target.targetId,
          recipientId: target.recipientId,
          emoji,
        }),
      });
      emitFriendsUpdated();
    } finally {
      setReacting(null);
    }
  };

  return (
    <section
      data-testid="widget-friends"
      className="rounded-2xl bg-surface border border-line p-4 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Users className="w-3.5 h-3.5 text-accent shrink-0" aria-hidden="true" />
          <span className="text-[12px] font-medium text-muted">Friends</span>
        </div>

        <Link
          href={callout.ctaHref}
          className="h-7 px-2.5 rounded-lg bg-control border border-line hover:border-accent/45 text-[11px] font-semibold text-ink inline-flex items-center gap-1 shrink-0 transition-colors"
        >
          <span>{callout.ctaLabel}</span>
          <ArrowRight className="w-3 h-3 text-accent" aria-hidden="true" />
        </Link>
      </div>

      <div className="space-y-0.5">
        <p className="text-[13.5px] font-semibold text-ink leading-snug text-pretty">
          {callout.headline}
        </p>
        <p className="text-[12px] text-muted leading-snug tabular-nums">{callout.subline}</p>
      </div>

      {callout.reactTarget && callout.reactTarget.allowReactions && (
        <div className="flex items-center gap-1.5 pt-0.5">
          {REACTION_KEYS.map((emoji) => {
            const info = REACTION_EMOJI_DISPLAY[emoji];
            const active = callout.reactTarget!.myReaction === emoji;
            const count = callout.reactTarget!.reactions[emoji] ?? 0;
            return (
              <button
                key={emoji}
                type="button"
                disabled={reacting === emoji}
                aria-pressed={active}
                aria-label={`React ${info.label}`}
                onClick={() => void handleReact(emoji)}
                className={`h-7 px-2 rounded-lg text-[11.5px] border inline-flex items-center gap-1 transition-colors tabular-nums ${
                  active
                    ? 'bg-accent-tint border-accent/45 text-accent font-semibold'
                    : 'bg-control border-line text-muted hover:text-ink'
                }`}
              >
                <span aria-hidden="true">{info.glyph}</span>
                {count > 0 && <span>{count}</span>}
              </button>
            );
          })}
        </div>
      )}

      {extraMeals.length > 0 && (
        <div
          data-testid="friends-home-meals"
          className="border-t border-line pt-2.5 space-y-2"
        >
          {extraMeals.map((m) => (
            <div key={m.id} className="space-y-0.5">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <UtensilsCrossed
                    className="w-3.5 h-3.5 text-accent shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-[12.5px] font-medium text-ink truncate">
                    @{m.username} ate {m.label}
                  </span>
                </div>
                <span className="text-[11px] text-muted shrink-0 tabular-nums">
                  {formatMealAgeShort(m.loggedAt)}
                </span>
              </div>
              <p className="text-[11.5px] text-muted tabular-nums pl-5">
                {formatFriendMealMacrosLine(m, unitPrefs)}
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
