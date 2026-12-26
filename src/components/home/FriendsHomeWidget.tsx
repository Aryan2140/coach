'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Flame, Trophy, Users } from 'lucide-react';
import { usePreferences } from '@/components/providers/PreferencesProvider';
import {
  buildHomeFriendsCallout,
  REACTION_EMOJI_DISPLAY,
  type FriendsOverviewPayload,
} from '@/lib/friends';
import { emitFriendsUpdated } from '@/lib/useFriendsOverview';
import type { FriendReactionEmoji } from '@/types/database';

const REACTION_KEYS: FriendReactionEmoji[] = ['fire', 'muscle', 'bolt'];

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
    }),
    [preferences.show_kg, preferences.show_lbs, preferences.primary_mass_unit]
  );

  const callout = useMemo(() => {
    if (!overview) return null;
    return buildHomeFriendsCallout({ overview, unitPrefs });
  }, [overview, unitPrefs]);

  if (!overview || !callout) return null;
  if (overview.settings.home_friends_widget_enabled === false) return null;

  const isUrgentRivalry =
    callout.kind === 'pr_taken' ||
    callout.kind === 'friend_pr' ||
    callout.kind === 'workout_ahead';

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
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border shrink-0 ${
              isUrgentRivalry
                ? 'bg-accent-tint border-accent/35 text-accent'
                : 'bg-control border-line text-muted'
            }`}
          >
            {callout.kind === 'pr_taken' || callout.kind === 'pr_won' ? (
              <Trophy className="w-2.5 h-2.5" aria-hidden="true" />
            ) : isUrgentRivalry ? (
              <Flame className="w-2.5 h-2.5" aria-hidden="true" />
            ) : null}
            <span>{callout.badge}</span>
          </span>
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
        <p className="text-[12px] text-muted leading-snug">{callout.subline}</p>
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
    </section>
  );
}
