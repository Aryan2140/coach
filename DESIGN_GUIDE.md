# Coach — Stone & Slate Design Guide

`WorkoutView.tsx` (`Workout` tab) is our visual benchmark for calm hierarchy, tactile ergonomics, and visual restraint. All top-level views (`Today`, `Cardio`, `Nutrition`, `Progress`) adhere to this Stone & Slate system.

---

## 1. Color Tokens (Stone & Slate)

| Role | CSS Variable | Tailwind Token | Light | Dark | Usage |
| --- | --- | --- | --- | --- | --- |
| Canvas | `--bg-canvas` | `bg-canvas` | `#F6F5F2` | `#111214` | Page background |
| Card Surface | `--bg-surface` | `bg-surface` | `#FFFFFF` | `#181A1E` | All primary content cards |
| Secondary Control Fill | `--bg-control` | `bg-control` | `#ECEAE4` | `#1A1C20` | Neutral secondary pills, segmented tracks, inputs, icon buttons |
| Elevated Surface | `--bg-elevated` | `bg-elevated` | `#EFECE6` | `#22252A` | Nested chips, drawers, hover surfaces |
| Hairline Border | `--border-subtle` | `border-line` | `#E5E2DC` | `#272A2F` | Default `1px` card & control borders |
| Strong Border | `--border-strong` | `border-line-strong` | `#D4CFC7` | `#363A42` | Interactive hover/selected borders |
| Primary Ink | `--text-primary` | `text-ink` | `#18181B` | `#F2F2F0` | Titles, primary values, active labels |
| Muted Ink | `--text-muted` | `text-muted` | `#57534E` | `#9CA3AF` | Metadata, units, subtitles, inactive tabs |
| Primary Accent (Emerald) | `--accent-cyan` (`--accent-primary`) | `bg-accent` / `text-accent` | `#1F6F5B` | `#34A88B` | **At most ONE primary CTA per screen** + primary chart series |
| Accent Soft Tint | `--accent-tint` | `bg-accent-tint` | `#E6F2EE` | `#172B27` | Subtle status banners & positive delta badges (never full-card washes) |
| Data Tones | `--tone-sage`, `--tone-slate`, `--tone-ochre`, `--tone-terracotta` | `bg-tone-*` | `#34A88B` / `#4A7FB5` / `#D98A2B` / `#C85A48` | same | Progress bars, chart series, small semantic dots only |

### Dynamic Accent & Restraint Rules
- **No Hardcoded Colours:** Never hardcode `emerald-*` Tailwind classes or fixed hex codes inside view components. Always bind accents to semantic theme tokens (`bg-accent`, `text-accent`, `border-accent`, `bg-accent-tint`, `text-on-accent`, or `var(--accent-cyan)`), which automatically adapt across all themes and Light/Dark modes.
- **Featured Card Tints:** Primary action cards on Home (`Today's Focus`, `Next Meal`) use `bg-accent-tint` (or `bg-accent-tint/70`) with `border-accent/35` and `text-accent` headers/badges so they stand out purposefully while adapting to the active theme.
- **Active Controls & Primary CTAs:**
  - **Today (`HomeView`):** `Train [Exercise] →` (`bg-accent text-on-accent`), active `Regular/Short` toggle (`bg-accent text-on-accent`), `✓ Log` (`bg-accent text-on-accent`), and active macro profile pill (`bg-accent-tint border-accent/30 text-accent`).
  - **Cardio (`CardioView`):** Active modality pill (`bg-accent-tint border-accent text-accent`), active timer `Start`/`Pause` (`bg-accent text-on-accent`), and `Complete & Log Cardio` (`bg-accent text-on-accent`).
  - **Nutrition (`NutritionView`):** Active macro profile pill (`bg-accent-tint border-accent/30 text-accent`), `+ Log` (`bg-accent text-on-accent`), `Complete` on Next Meal (`bg-accent text-on-accent`), and active sub-tab/chart pills (`border-accent/40 text-accent`).
  - **Progress (`ProgressView`):** Active timeframe/metric pills (`border-accent/40 text-accent`), positive e1RM delta badges (`bg-accent-tint border-accent/30 text-accent`), and primary trend lines (`var(--accent-cyan)`).

---

## 2. Header Pattern

Every top-level non-workout view (`Today`, `Cardio`, `Nutrition`, `Progress`) uses `AppShell` with identical geometry:

- **Height:** `56px` (`h-[56px]`), sticky with `border-b border-line` and opaque `var(--bg-canvas)` background.
- **Title Scale:** `24px` semibold (`text-[24px] font-semibold leading-none tracking-[-0.02em] text-ink`).
- **Optional Subtitle:** `12px` muted (`text-[12px] text-muted leading-tight mt-0.5 tabular-nums`).
- **Right Slot:** At most one right-aligned `36px` icon button (`w-9 h-9 rounded-xl bg-control border border-line flex items-center justify-center text-muted hover:text-ink hover:border-line-strong`). Page-specific secondary actions (`Targets`, `Set Nutrition Phase`, `…`) live in a single compact sub-header row below the header, never crowded into the title bar.

> `WorkoutView.tsx` uses `AppShell lockViewport` and remains completely unchanged.

---

## 3. Spacing, Radius & Control Density (8pt Rhythm)

- **Card Radius:** `16px` (`rounded-2xl`) everywhere.
- **Control / Input Radius:** `12px` (`rounded-xl`) for buttons, inputs, and segmented tracks; `8px` (`rounded-lg`) for nested pills.
- **Card Padding:** `16px` (`p-4`) standard (`p-3.5` permitted only on above-the-fold compact Home widgets to maintain zero-scroll fit on iPhone 16 Pro).
- **Internal Card Gaps:** `12px` (`space-y-3` / `gap-3`).
- **Section Stack Gaps:** `12px` (`gap-3` / `space-y-3`) on mobile, `16px` (`space-y-4`) on deeper scroll views.
- **Control Heights:**
  - `48px` (`h-12`) — Primary emerald CTA.
  - `44px` (`h-11`) — Compact parameter input rows (e.g., Cardio Incline/Speed/Distance).
  - `40px` (`h-10`) — Secondary action buttons, segmented controls, and sub-header pills.
  - `36px` (`h-9` / `w-9 h-9`) — Header icon buttons and compact inline card actions (`+ Log`).

---

## 4. Typography, Numerals & Accessibility

- **Numeric Alignment:** Apply `tabular-nums` to all timers, macro readouts, weights, reps, dates, counts, percentages, and chart axis ticks.
- **Sentence Case:** Prefer calm sentence-case labels over noisy all-caps eyebrows.
- **Copy Punctuation:** Use `…` (U+2026) instead of `...` in loading states and placeholders.
- **Reduced Motion & Focus:** Respect `prefers-reduced-motion`; never use `transition-all` (specify `transition-colors` or `transition-transform`); always provide visible `focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none`.
- **Touch Ergonomics:** Use `touch-manipulation` on interactive buttons and `aria-label` on all icon-only buttons; mark decorative icons with `aria-hidden="true"`.

---

## 5. Data Visualization & Sparse Data Rules

- **Never Plot Empty Charts for `< 2` Points:** When a time-series or weekly trend has only 1 data point, replace the SVG canvas with a clean, well-proportioned **Baseline Summary State** showing the single recorded data point and an explicit prompt (e.g. `"Log 1 more session to plot trend line"`).
- **Multi-Point Charts (`>= 2` Points):**
  - Always include readable Y-axis scale ticks (`tabular-nums`) and subtle horizontal hairline guides (`var(--border-subtle)`).
  - Use balanced padding (`padL >= 40px` for Y-axis labels, `padB = 24px` for X-axis dates) and clean proportions so plotted series feel intentional at any viewport width.
