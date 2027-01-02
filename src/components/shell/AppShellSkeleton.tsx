import { AmbientHeartbeatAura } from '@/components/shell/AmbientHeartbeatAura';

/** First-load placeholder mirroring the AppShell frame, so the screen is never blank. */
export function AppShellSkeleton() {
  return (
    <div className="relative min-h-[100dvh] bg-canvas flex flex-col overflow-hidden" aria-busy="true">
      <AmbientHeartbeatAura />
      <div className="relative z-10 flex-1 flex flex-col">
        <div className="pt-[env(safe-area-inset-top)]">
          <div className="h-[54px]" />
        </div>
        <div className="flex-1 mx-auto w-full max-w-5xl px-4 pt-2 space-y-3">
          {[148, 128, 176].map((h, i) => (
            <div
              key={i}
              style={{ height: h }}
              className="rounded-2xl glass-card animate-pulse"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
