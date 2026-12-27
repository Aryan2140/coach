'use client';

import React, { useState } from 'react';
import { Bell, BellOff, Check, Copy, Trash2, UserPlus, Users, X } from 'lucide-react';
import { useAppData } from '@/components/providers/AppDataProvider';
import { copyTextSafe } from '@/lib/clipboard';
import { readHomeLayout, writeHomeLayout } from '@/lib/homeLayout';
import { emitFriendsUpdated, useFriendsOverview } from '@/lib/useFriendsOverview';
import { useHomeLayout } from '@/lib/useHomeLayout';
import type { FriendComparisonMode, FriendSettings } from '@/types/database';

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-ink">{label}</div>
        {description ? (
          <div className="text-[11px] text-muted">{description}</div>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 disabled:opacity-50 ${
          checked ? 'bg-accent' : 'bg-control border border-line-strong'
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-surface shadow-sm transition-transform ${
            checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
          }`}
        />
      </button>
    </div>
  );
}

const COMPARISON_OPTIONS: Array<{ id: FriendComparisonMode; label: string }> = [
  { id: 'e1rm', label: 'Top e1RM' },
  { id: 'progress_12w', label: '12W Gain %' },
  { id: 'strength_ratio', label: 'Strength / BW' },
];

export function FriendsPreferencesSection() {
  const { userId } = useAppData();
  const homeLayout = useHomeLayout(userId);
  const { data, loading, error, refresh, setData } = useFriendsOverview(true, userId);

  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [mutingFriendId, setMutingFriendId] = useState<string | null>(null);
  const [handleInput, setHandleInput] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestFeedback, setRequestFeedback] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [copiedHandle, setCopiedHandle] = useState(false);

  const updateSetting = async <K extends keyof FriendSettings>(
    key: K,
    value: FriendSettings[K]
  ) => {
    if (!data) return;
    setSavingKey(String(key));
    const optimistic = { ...data.settings, [key]: value };
    setData({ ...data, settings: optimistic });

    if (key === 'home_friends_widget_enabled' && typeof value === 'boolean') {
      const currentLayout = readHomeLayout(userId);
      writeHomeLayout(userId, {
        ...currentLayout,
        hidden: { ...currentLayout.hidden, friends: !value },
      });
    }

    try {
      const res = await fetch('/api/friends/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: value }),
      });
      if (res.ok) {
        emitFriendsUpdated();
      } else {
        refresh();
      }
    } finally {
      setSavingKey(null);
    }
  };

  const handleToggleMute = async (friendId: string, nextMuted: boolean) => {
    if (!data) return;
    setMutingFriendId(friendId);
    const nextMutedIds = nextMuted
      ? Array.from(new Set([...data.mutedFriendIds, friendId]))
      : data.mutedFriendIds.filter((id) => id !== friendId);
    setData({
      ...data,
      mutedFriendIds: nextMutedIds,
      friends: data.friends.map((f) =>
        f.user.id === friendId ? { ...f, isMuted: nextMuted } : f
      ),
    });

    try {
      const res = await fetch('/api/friends/mute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ friendId, muted: nextMuted }),
      });
      if (res.ok) {
        emitFriendsUpdated();
      } else {
        refresh();
      }
    } finally {
      setMutingFriendId(null);
    }
  };

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = handleInput.trim();
    if (!trimmed) return;
    setRequestBusy(true);
    setRequestFeedback(null);
    try {
      const res = await fetch('/api/friends/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmed }),
      });
      const json = (await res.json().catch(() => null)) as {
        error?: string;
        message?: string;
      } | null;
      if (!res.ok) {
        setRequestFeedback({
          tone: 'err',
          text: json?.error || 'Could not send request.',
        });
        return;
      }
      setHandleInput('');
      setRequestFeedback({
        tone: 'ok',
        text: json?.message || 'Friend request sent.',
      });
      emitFriendsUpdated();
    } finally {
      setRequestBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-2xl bg-surface border border-line p-4 space-y-3 animate-pulse">
        <div className="h-4 w-36 rounded bg-elevated" />
        <div className="h-12 w-full rounded-xl bg-elevated" />
        <div className="h-12 w-full rounded-xl bg-elevated" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl bg-surface border border-line p-5 text-center space-y-2.5">
        <p className="text-[13px] text-ink">{error}</p>
        <button
          type="button"
          onClick={refresh}
          className="h-9 px-4 rounded-xl bg-control border border-line text-[12px] font-semibold text-accent"
        >
          Retry
        </button>
      </div>
    );
  }

  const settings = data!.settings;
  const homeFriendsVisible =
    settings.home_friends_widget_enabled && !homeLayout.hidden.friends;
  const myUsername = data!.me.username;
  const friends = data!.friends;
  const incoming = data!.incomingRequests;
  const outgoing = data!.outgoingRequests;

  return (
    <div className="space-y-4" data-testid="settings-friends-section">
      {/* 1. Competitive Features & Placement */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-2">
        <h2 className="text-[13px] font-semibold text-ink">
          Rivalry &amp; Widgets
        </h2>
        <div className="divide-y divide-line">
          <ToggleRow
            label="Show Friends Widget on Home"
            checked={homeFriendsVisible}
            disabled={savingKey === 'home_friends_widget_enabled'}
            onChange={(next) => void updateSetting('home_friends_widget_enabled', next)}
          />
          {homeFriendsVisible && (
            <div
              data-testid="home-food-sharing-settings"
              className="pl-3 ml-1 border-l-2 border-line divide-y divide-line"
            >
              <ToggleRow
                label="View Friends' Meals"
                description="See friends' logged meals on Home."
                checked={settings.view_friend_food_logs}
                disabled={savingKey === 'view_friend_food_logs'}
                onChange={(next) => void updateSetting('view_friend_food_logs', next)}
              />
              <ToggleRow
                label="Share Logged Meals"
                description="Show meals you log on friends' Home."
                checked={settings.share_food_logs}
                disabled={savingKey === 'share_food_logs'}
                onChange={(next) => void updateSetting('share_food_logs', next)}
              />
            </div>
          )}
          <ToggleRow
            label="Workout PR Chase Pills"
            description="2-day friend PR callouts in Workout."
            checked={settings.workout_pr_pills_enabled}
            disabled={savingKey === 'workout_pr_pills_enabled'}
            onChange={(next) => void updateSetting('workout_pr_pills_enabled', next)}
          />
          <ToggleRow
            label="PR Taken Alerts"
            description="Alerts when a friend beats your PR."
            checked={settings.pr_beat_alerts_enabled}
            disabled={savingKey === 'pr_beat_alerts_enabled'}
            onChange={(next) => void updateSetting('pr_beat_alerts_enabled', next)}
          />
          <ToggleRow
            label="Allow Silent Reactions"
            description="1-tap emoji nudges on activity."
            checked={settings.allow_reactions}
            disabled={savingKey === 'allow_reactions'}
            onChange={(next) => void updateSetting('allow_reactions', next)}
          />
        </div>

        <div className="pt-2 border-t border-line space-y-1.5">
          <div className="text-[12px] font-medium text-muted">
            Default Exercise Comparison Metric
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {COMPARISON_OPTIONS.map((opt) => {
              const active = settings.default_comparison_mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => void updateSetting('default_comparison_mode', opt.id)}
                  className={`h-9 rounded-xl border text-[12px] font-medium transition-colors ${
                    active
                      ? 'bg-accent-tint border-accent/45 text-accent font-semibold'
                      : 'bg-elevated border-line text-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Privacy Controls */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-2">
        <h2 className="text-[13px] font-semibold text-ink">
          What Friends Can See
        </h2>
        <div className="divide-y divide-line">
          <ToggleRow
            label="Allow Friend Requests"
            checked={settings.allow_friend_requests}
            disabled={savingKey === 'allow_friend_requests'}
            onChange={(next) => void updateSetting('allow_friend_requests', next)}
          />
          <ToggleRow
            label="Share Exercise PRs"
            checked={settings.show_prs}
            disabled={savingKey === 'show_prs'}
            onChange={(next) => void updateSetting('show_prs', next)}
          />
          <ToggleRow
            label="Share Workout Completions"
            checked={settings.show_workout_completions}
            disabled={savingKey === 'show_workout_completions'}
            onChange={(next) => void updateSetting('show_workout_completions', next)}
          />
          <ToggleRow
            label="Share Cardio Minutes"
            checked={settings.show_cardio}
            disabled={savingKey === 'show_cardio'}
            onChange={(next) => void updateSetting('show_cardio', next)}
          />
          <ToggleRow
            label="Share Splits"
            description="Friends can copy your splits."
            checked={settings.show_splits}
            disabled={savingKey === 'show_splits'}
            onChange={(next) => void updateSetting('show_splits', next)}
          />
          <ToggleRow
            label="Share Diet"
            description="Friends can copy your meals."
            checked={settings.show_diet}
            disabled={savingKey === 'show_diet'}
            onChange={(next) => void updateSetting('show_diet', next)}
          />
          <ToggleRow
            label="Share Bodyweight Ratio"
            description="Strength/BW ratio only, never scale weight."
            checked={settings.show_bodyweight}
            disabled={savingKey === 'show_bodyweight'}
            onChange={(next) => void updateSetting('show_bodyweight', next)}
          />
        </div>
      </section>

      {/* 3. Add & Manage Friends */}
      <section className="rounded-2xl bg-surface border border-line p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-accent" aria-hidden="true" />
            <h2 className="text-[13px] font-semibold text-ink">
              Manage Friends
            </h2>
          </div>
          <button
            type="button"
            onClick={async () => {
              await copyTextSafe(`@${myUsername}`);
              setCopiedHandle(true);
              window.setTimeout(() => setCopiedHandle(false), 1800);
            }}
            className="h-8 px-2.5 rounded-lg bg-elevated border border-line text-[11.5px] font-medium text-ink inline-flex items-center gap-1"
          >
            {copiedHandle ? (
              <Check className="w-3.5 h-3.5 text-positive" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-muted" />
            )}
            <span>@{myUsername}</span>
          </button>
        </div>

        <form onSubmit={handleSendRequest} className="space-y-2">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={handleInput}
              onChange={(e) => setHandleInput(e.target.value)}
              placeholder="Add by @handle..."
              aria-label="Add friend by handle"
              autoCapitalize="none"
              autoCorrect="off"
              className="flex-1 h-10 px-3 rounded-xl bg-control border border-line text-[13px] text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <button
              type="submit"
              disabled={requestBusy || !handleInput.trim()}
              className="h-10 px-3.5 rounded-xl bg-accent text-on-accent text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{requestBusy ? 'Sending...' : 'Add'}</span>
            </button>
          </div>
          {requestFeedback && (
            <p
              className={`text-[12px] ${
                requestFeedback.tone === 'ok' ? 'text-positive' : 'text-danger'
              }`}
            >
              {requestFeedback.text}
            </p>
          )}
        </form>

        {incoming.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-line">
            <div className="text-[11px] font-semibold text-accent uppercase tracking-wider">
              Incoming Requests
            </div>
            {incoming.map((req) => (
              <div
                key={req.friendshipId}
                className="rounded-xl bg-elevated border border-line px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="text-[13px] font-medium text-ink truncate">
                  {req.user.displayName}{' '}
                  <span className="text-muted text-[11.5px]">@{req.user.username}</span>
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch('/api/friends/request', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          friendshipId: req.friendshipId,
                          action: 'decline',
                        }),
                      });
                      emitFriendsUpdated();
                    }}
                    aria-label={`Decline @${req.user.username}`}
                    className="w-8 h-8 rounded-lg bg-surface border border-line text-muted hover:text-danger flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch('/api/friends/request', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          friendshipId: req.friendshipId,
                          action: 'accept',
                        }),
                      });
                      emitFriendsUpdated();
                    }}
                    aria-label={`Accept @${req.user.username}`}
                    className="h-8 px-2.5 rounded-lg bg-accent text-on-accent text-[11.5px] font-semibold"
                  >
                    Accept
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {outgoing.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-line">
            <div className="text-[11px] font-semibold text-muted uppercase tracking-wider">
              Pending Sent
            </div>
            {outgoing.map((req) => (
              <div
                key={req.friendshipId}
                className="rounded-xl bg-elevated border border-line px-3 py-2 flex items-center justify-between gap-2"
              >
                <span className="text-[12.5px] text-ink truncate">
                  @{req.user.username}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch('/api/friends/request', {
                      method: 'DELETE',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ friendshipId: req.friendshipId }),
                    });
                    emitFriendsUpdated();
                  }}
                  className="text-[11.5px] font-medium text-muted hover:text-danger"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-1.5 pt-2 border-t border-line">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-semibold text-muted uppercase tracking-wider">
              Connected Friends ({friends.length})
            </div>
          </div>
          {friends.length > 0 && (
            <p className="text-[11px] text-muted">
              Muting hides a friend&apos;s callouts and alerts.
            </p>
          )}
          {friends.length === 0 ? (
            <p className="text-[12px] text-muted py-1">
              No friends connected yet.
            </p>
          ) : (
            friends.map((f) => {
              const busyMute = mutingFriendId === f.user.id;
              return (
                <div
                  key={f.friendshipId}
                  className="rounded-xl bg-elevated border border-line px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[13px] font-semibold text-ink truncate">
                        {f.user.displayName}
                      </span>
                      {f.isMuted && (
                        <span className="rounded-full bg-control border border-line px-1.5 py-0.5 text-[10px] font-semibold text-muted shrink-0">
                          Muted
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-muted truncate">
                      @{f.user.username}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyMute}
                      aria-pressed={f.isMuted}
                      aria-label={
                        f.isMuted
                          ? `Unmute @${f.user.username}`
                          : `Mute @${f.user.username}`
                      }
                      onClick={() => void handleToggleMute(f.user.id, !f.isMuted)}
                      className={`h-8 px-2.5 rounded-lg border text-[11.5px] font-medium inline-flex items-center gap-1 transition-colors disabled:opacity-50 ${
                        f.isMuted
                          ? 'bg-accent-tint border-accent/40 text-accent'
                          : 'bg-surface border-line text-muted hover:text-ink'
                      }`}
                    >
                      {f.isMuted ? (
                        <>
                          <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Muted</span>
                        </>
                      ) : (
                        <>
                          <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Mute</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/friends/request', {
                          method: 'DELETE',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ friendshipId: f.friendshipId }),
                        });
                        emitFriendsUpdated();
                      }}
                      aria-label={`Remove @${f.user.username}`}
                      className="w-8 h-8 rounded-lg bg-surface border border-line text-muted hover:text-danger flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
