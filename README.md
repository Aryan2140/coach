# COACH — The no-nonsense gym partner

Offline-first, portrait-first mobile PWA (`https://coach-partner.vercel.app`) built with Next.js App Router, TypeScript, Tailwind CSS v4, Framer Motion, and Supabase PostgreSQL + RLS.

## Core Features

- **COACH Progression Engine (`src/lib/progressionEngine.ts`)**: Deterministic Double Progression (`calculateNextSessionTarget`), **`Coach · Daily Priority`** hero directive on Home, and bolded per-set **`Coach Aim`** guidance during workouts.
- **Offline-First Workout Logging (`src/lib/offlineWorkoutQueue.ts`, `src/components/providers/AppDataProvider.tsx`)**: Zero-lag optimistic set logging with smooth slide transitions, client-generated UUIDs, local `localStorage` queue compaction, automatic background sync when online, and 1-tap set/exercise deletion.
- **Exercise Library & Biomechanical Postures (`src/lib/posturePatterns.ts`)**: 168+ seeded exercises plus custom exercise creation with 29 Start/End posture SVG diagrams (including Hack Squat, Squat, Leg Press, Shrug, Rear Delt Fly, Hip Adduction, Push-Up, and more) and 1-line form cues.
- **Flexible Nutrition & Day-Specific Macros (`src/components/nutrition/`)**: Switch between **Meal Plan** (ingredients, recurring meals, schedules, 1-tap/swipe logging with undo) and **Macro Tracking** (`Overall Macros Only`), plus day-specific macro profiles (e.g. Carb Loading days), Fibre, and custom tracked nutrients.
- **AI-Ready JSON Import / Export (`src/lib/nutritionShare.ts`, `src/lib/splitShare.ts`)**: Import/export meals, ingredients, and workout splits (single or multi-split). Includes one-tap **Copy AI Prompt** and **Copy Example JSON** buttons to convert any spreadsheet or notes into app-ready JSON using any AI.
- **5 Multi-Vibe Themes (`src/lib/themes.ts`)**: Switch between **Carbon**, **Iron Club**, **Chalk Studio**, **Field Ops**, and **Atelier** — changing palette, light/dark mode, typography, and corner geometry.
- **Global Unit Engine (`src/lib/units.ts`)**: Independent `kg` / `lbs` and `kcal` / `kJ` (`1 kcal = 4.184 kJ`) display and input preferences.

## Verification

```bash
npm run lint
npx tsc --noEmit
node --import ./tests/register-ts.mjs --test tests/step2.test.mjs tests/step3.test.mjs tests/step4.test.mjs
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
