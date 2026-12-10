/** First-load placeholder mirroring the AppShell frame, so the screen is never blank. */
export function AppShellSkeleton() {
  return (
    <div className="min-h-[100dvh] bg-canvas flex flex-col" aria-busy="true">
      <div
        style={{ backgroundColor: 'var(--bg-canvas)', backgroundImage: 'none' }}
        className="border-b border-line pt-[env(safe-area-inset-top)]"
      >
        <div className="h-[46px]" />
      </div>
      <div className="flex-1 mx-auto w-full max-w-5xl px-3.5 pt-2.5 space-y-2.5">
        {[112, 132, 96, 120].map((h, i) => (
          <div
            key={i}
            style={{ height: h }}
            className="rounded-2xl bg-surface border border-line animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}
