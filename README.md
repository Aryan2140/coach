# KINETIC V2 — Gym & Nutrition Companion

Minimalist, mobile-first PWA (optimised for iPhone 16 Pro & desktop) built with Next.js App Router, TypeScript, Tailwind CSS, Framer Motion, and Supabase PostgreSQL + RLS.

## Step 1 Foundation

- **Authentication**: Username + password auth via Supabase Auth (`src/app/login`, `src/app/api/auth/*`, `src/proxy.ts`).
- **Global Unit Customisation Engine**: Independent `kg` / `lbs` and `kcal` / `kJ` (`1 kcal = 4.184 kJ`) visibility toggles persisted in `user_preferences`, with `<UnitDisplay />` and `src/lib/units.ts`.
- **Relational Schema & Seed**: Full 12-table PostgreSQL schema with Row Level Security and 168 seeded science-based exercises (`supabase/migrations/`), including 1-line cues and Start/End posture SVG diagrams.
- **PWA & Navigation Shell**: Standalone `manifest.json`, iOS Safari meta tags, and a fixed bottom dock with a center `+` action trigger rotating into an upward arrow with 3 context-aware quick actions.

## Step 2 Deliverables

- **Settings Module (`src/components/settings/SettingsView.tsx`)**: Categorised tabs (`Units`, `Nutrition`, `Splits`, `Account`) with live unit switches, `Daily Meal Builder` / `Overall Macros Only` mode switcher, Fibre & custom tracked nutrients with accent colours, full split CRUD, and JSON import/export sharing (`src/components/settings/SplitShareModal.tsx`).
- **Custom Split & Routine Builder (`src/components/workout/SplitBuilderModal.tsx`)**: Daily, Weekly (`Mon`–`Sun`), and Interval (`Days` / `Weeks` / `Fortnights` from anchor date) recurrence; instant exercise library autocomplete + custom exercise creation; drag/arrow reordering; `Active` / `Archive` switch preserving historical `set_logs`; and `Regular` vs `Short Session` per-exercise overrides.
- **Progressive Overload Engine (`src/lib/progressionEngine.ts`)**: Deterministic Double Progression (`calculateNextSessionTarget`) and `generateDailyPriorityGoal` analysing scheduled split exercises.

## Verification

```bash
npm run lint
npx tsc --noEmit
node --experimental-strip-types --import ./tests/register-ts.mjs --test tests/step2.test.mjs
npm run build
```

## Environment Variables

Copy `.env.example` to `.env.local` and populate:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
# Optional server-only secret key for instant username+password registration when Email Confirmation is enabled:
SUPABASE_SECRET_KEY=
```
