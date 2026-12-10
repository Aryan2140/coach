/** Full-screen mobile launch splash displayed during initial session/data hydration. */
export function AppShellSkeleton({ fadingOut = false }: { fadingOut?: boolean }) {
  return (
    <div
      aria-busy={!fadingOut}
      aria-label="Loading COACH"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-end overflow-hidden bg-[#162133] transition-opacity duration-300 ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/splash/app-launch-splash.jpg"
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        className="absolute inset-0 h-full w-full object-cover object-center select-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/45 via-black/15 to-transparent"
      />
      <div className="relative z-10 pb-[max(2rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-2.5">
        <div className="flex items-center gap-2 rounded-full bg-black/35 backdrop-blur-md border border-white/15 px-3.5 py-1.5">
          <span className="h-2 w-2 rounded-full bg-white/90 animate-pulse" />
          <span className="text-[11px] font-medium tracking-[0.14em] uppercase text-white/90">
            Loading
          </span>
        </div>
      </div>
    </div>
  );
}

