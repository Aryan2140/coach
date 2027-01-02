# COACH Design System — Smokey Liquid Glass & Dynamic Heartbeat Aura

This specification defines the unified visual language, theme-reactive token architecture, surface depth rules, ambient motion layer, and mobile ergonomics shared across every route in COACH (`Home`, `Nutrition`, `Workout`, `Cardio`, `Progress`, and `Settings`).

---

## 1. Theme-Aware Colour Architecture

All visual styling binds strictly to CSS custom properties defined in [`src/app/globals.css`](src/app/globals.css) and paired with the theme registry in [`src/lib/themes.ts`](src/lib/themes.ts). Components must never hardcode colour hex values or fixed palette utilities (such as `emerald-*` or `white` primary CTAs).

### Core Semantic Tokens

| Role | CSS Custom Property | Tailwind Utility | Dark Example (Stone Dark) | Light Example (Stone Light) | Usage |
| --- | --- | --- | --- | --- | --- |
| Base Canvas | `--bg-canvas` | `bg-canvas` | `#0c0e10` | `#f6f5f2` | Clean neutral charcoal (dark) or warm paper (light). Never neon-tinted or muddied. |
| Solid Surface Fallback | `--bg-surface-solid` | — | `#181a1e` | `#ffffff` | Native `<select><option>` backgrounds and non-blur fallbacks. |
| Smokey Liquid Glass | `--surface-glass` | `bg-glass` / `.glass-card` | `rgba(22, 24, 28, 0.72)` | `rgba(255, 255, 255, 0.76)` | Primary cards, bento tiles, `COACH FOCUS` card, collapsible sections. |
| Recessed Groove | `--surface-recessed` | `bg-recessed` / `.glass-recessed` | `rgba(9, 11, 14, 0.62)` | `rgba(24, 24, 27, 0.06)` | Segmented toggle tracks, slide-to-log track, progress bar grooves, borderless nested stat tiles. |
| Floating Dock Surface | `--surface-dock` | `.glass-dock` | `rgba(20, 22, 26, 0.78)` | `rgba(255, 255, 255, 0.82)` | Detached bottom navigation pill and scrolled top header veil. |
| Frosted Bottom Sheet | `--surface-sheet` | `.glass-sheet` | `rgba(20, 22, 26, 0.88)` | `rgba(255, 255, 255, 0.92)` | Modal sheets (`Switch Split`, `Meal Detail`, `+ Log`, menus). |
| Glass Utility Button | `--surface-glass-button` | `.glass-button` | `rgba(255, 255, 255, 0.06)` | `rgba(255, 255, 255, 0.72)` | Settings gear, `+ Log` button, secondary pill actions. |
| Hairline Border | `--border-hairline` | `border-hairline` | `rgba(255, 255, 255, 0.08)` | `rgba(24, 24, 27, 0.09)` | Whisper-thin `1px` neutral border on glass surfaces and grooves. |
| Top Inner Highlight | `--glass-highlight` | — | `rgba(255, 255, 255, 0.08)` | `rgba(255, 255, 255, 0.78)` | Crisp `inset 0 1px 0` top rim light on glass surfaces. |
| Ring / Bar Empty Track | `--ring-track` | — | `rgba(255, 255, 255, 0.09)` | `rgba(24, 24, 27, 0.09)` | Empty neutral circular SVG calorie track and macro grooves. |
| Primary Ink | `--text-primary` | `text-ink` | `#f2f2f0` | `#18181b` | Headings, primary values, meal titles, active copy. |
| Muted Ink | `--text-muted` | `text-muted` | `#9ca3af` | `#57534e` | Metadata, units, subtitles, static icons, inactive tabs. |
| Primary Accent | `--accent-primary` | `bg-accent` / `text-accent` | `#34a88b` | `#1f6f5b` | Interactive primary actions, active toggle/tab thumbs, live progress fills `> 0`, `COACH FOCUS` vertical accent bar. |
| Accent Foreground | `--accent-on-primary` | `text-on-accent` | `#0b1714` | `#ffffff` | High-contrast label/icon colour seated inside `--accent-primary`. |
| Primary Aura Pool | `--aura-primary` | — | `#34a88b` | `#1f6f5b` | Upper hero ambient radial pool radiating behind the header and split hero. |
| Secondary Aura Pool | `--aura-secondary` | — | `#1b6654` | `#34a88b` | Mid/lower ambient radial pool drifting behind widgets and floating dock. |

### Theme Palette Binding (All 14 Themes)

Every theme in the app (`stone`, `carbon`, `iron`, `chalk`, `terminal`, `editorial`, `matcha`, `linen`, `lavender`, `honey`, `espresso`, `volt`, `sunrise`, `synth`) supplies `--accent-primary`, `--accent-on-primary`, `--aura-primary`, `--aura-secondary`, glass opacity tiers, and hairline border tokens. Switching themes immediately updates primary CTAs, active segmented toggles, slide-to-log thumbs, progress arcs/bars, the floating workout button, and the ambient heartbeat aura.

### Accent Restraint & Anti-Slop Rules

- **Strict Accent Budget:** Reserve `--accent-primary` solely for:
  1. Primary interactive CTAs (`Open Workout →`, `✓ Log` thumb, centre Workout dumbbell FAB, `Start`/`Pause`, `Complete`).
  2. Active toggles, active tabs, and active nav item labels/icons.
  3. Live progress values strictly greater than `0` (empty state at `0` renders a clean neutral track with **no** fake coloured sliver).
  4. The thin `2.5px` vertical left accent bar inside `COACH FOCUS`.
  5. The subtle ambient heartbeat aura behind the frosted glass layers.
- **Neutral Static Chrome:** Static labels (`Today's Split`, `COACH FOCUS`, `Next Meal`, `Daily Macros`, `Switch`) and decorative icons (`Utensils`, `Flame`, `CoachAiIcon`, `Settings`) stay neutral (`text-muted` / `text-ink`).
- **Zero AI Slop:**
  - Zero neon outer glows (`box-shadow: 0 0 Npx var(--accent-primary)` is forbidden).
  - Zero heavy coloured drop shadows on buttons, FABs, or cards.
  - Zero glowing coloured card outlines or full-card neon washes.
  - Zero `oklch` `color-mix()` mixes with neutrals (use `rgba(...)` variables or `color-mix(in oklab, ...)` to prevent Chromium's powerless-hue magenta bug).

---

## 2. Surface & Elevation Rules ("One Surface Depth")

Never place bordered boxes inside bordered boxes. Communicate hierarchy through glass translucency, recessed depth, hairline dividers, typography, and spacing instead of stacked outlines.

### Surface Tiers

1. **Tier 0 — Open Canvas + Ambient Heartbeat Aura**
   - `AppShell` and its resting `<header>` are transparent so the persistent `<AmbientHeartbeatAura />` radiates cleanly behind the header and open hero section.
   - Only when `<main>` scrolls (`scrollTop > 8`) does the header transition to a subtle frosted veil (`--surface-dock` + `backdrop-blur-md` + bottom `--border-hairline`).
2. **Tier 1 — Smokey Liquid Glass (`.glass-card`)**
   - Translucent dark charcoal tint (`70%–75%` opaque on dark themes; `76%` crisp paper on light themes).
   - GPU-friendly blur: `backdrop-filter: blur(16px)` with `-webkit-backdrop-filter: blur(16px)`.
   - Single neutral `1px solid var(--border-hairline)` perimeter + `inset 0 1px 0 var(--glass-highlight)` top inner rim light.
   - Border radius follows theme geometry (`--radius-card`, `16px` default `rounded-2xl`).
3. **Tier 2 — Recessed Interactive Grooves (`.glass-recessed`)**
   - Slightly darker carved interior (`--surface-recessed`) with a soft inner shadow (`--recessed-shadow`) and zero heavy border stack.
   - Used for segmented control tracks (`Regular | Short`, `Today | Meals | Ingredients`, timeframe selectors), the unified `Slide to Log →` track, macro progress tracks, and nested stat tiles inside expanded cards.
4. **Tier 3 — Floating Liquid Glass Dock (`.glass-dock`) & Bottom Sheets (`.glass-sheet`)**
   - **Floating Dock:** Detached pill (`rounded-full`, `max-w-[420px]`, `h-[60px]`) hovering `max(12px, env(safe-area-inset-bottom))` above the bottom edge with `px-4` side margins and `backdrop-filter: blur(20px) saturate(125%)`.
   - **Centre Action FAB:** Clean raised solid `64px` theme-accent circle (`bg-accent text-on-accent`) centered inside the pill so it breaks slightly above and below the edge with a grounded neutral shadow and subtle ring (`ring-[3px] ring-[var(--bg-canvas)]/60`).
   - **Bottom Sheets:** Frosted `ModalSheet` overlay with mobile drag pill handle, hairline header divider, and `blur(20px)` glass surface.

---

## 3. Global Theme-Reactive Heartbeat Aura

Mounted once inside `LocalFirstAppProvider` (and mirrored in `AppShellSkeleton`), `<AmbientHeartbeatAura />` renders in a fixed non-interactive compositor layer (`z-0`, `pointer-events-none`) beneath all routes (`Home`, `Nutrition`, `Workout`, `Cardio`, `Progress`, `Settings`).

### Layer Construction

- **Pool 1 (Upper Hero):** Large radial gradient (`--aura-primary`) anchored near the upper-right / hero region behind `Today` and `POSTERIOR`.
- **Pool 2 (Mid/Lower Canvas):** Large radial gradient (`--aura-secondary`) drifting softly behind `Next Meal`, `Daily Macros`, and scrollable content.
- **Pool 3 (Lower Periphery):** Soft radial gradient (`--aura-primary`) drifting subtly behind the lower-right bento tile and floating dock.
- **OLED Anti-Banding Grain:** Lightweight SVG `feTurbulence` noise overlay (`opacity: 0.03` dark / `0.02` light) across the viewport to prevent 8-bit gradient banding on OLED screens.

### Dual Compositor-Only Motion Loops

Motion is strictly opted in via `@media (prefers-reduced-motion: no-preference)`. Only `transform` and `opacity` are animated:

1. **Drift Loop (Organic Spatial Flow):** Three independent `translate3d` keyframe loops (`20s`, `24s`, `26s`, `ease-in-out infinite`) on outer pool wrappers.
2. **Heartbeat Pulse Loop (Physiological Lub-Dub):** A `1s` base cycle (`60 BPM`) animating `transform: scale(...)` and a restrained opacity range (`0.13` to `0.20` on dark themes; `0.07` to `0.13` on light themes) on inner pool layers so the aura never flashes or degrades legibility.

### Context-Aware Tempo

Tempo changes are ramped smoothly over ~`900ms` via the Web Animations API `updatePlaybackRate()` with zero phase jump and zero idle JS loops:

| Pace State | Playback Rate | Effective BPM | Trigger |
| --- | --- | --- | --- |
| `resting` | `1.0×` | ~60 BPM | Default (`Home`, `Nutrition`, `Progress`, `Settings`) |
| `workout` | `1.75×` | ~105 BPM | `/workout` route |
| `cardio` | `2.42×` | ~145 BPM | `/cardio` route or active running cardio timer |

### Accessibility & Forced Colors

- **Reduced Motion:** Under `prefers-reduced-motion: reduce`, animations remain inactive and pools render statically at `--aura-opacity-static`.
- **Forced Colors Mode:** Under `@media (forced-colors: active)`, `.ambient-heartbeat-aura` is hidden and `.glass-card`, `.glass-dock`, `.glass-sheet`, and `.glass-button` fall back cleanly to `CanvasText` borders.

---

## 4. Typography, Spacing & Touch Targets

- **Unified Page Padding:** `16px` (`px-4`) horizontal padding across header, main viewport, and floating dock margins.
- **Widget Rhythm:** `10px`–`12px` vertical and Bento gutter spacing (`gap-2.5 sm:gap-3`).
- **Typography Hierarchy:**
  - Page title (`Today`): `26px` bold (`tracking-[-0.025em]`, `leading-[1.12]`).
  - Hero split title (`POSTERIOR`): `30px`–`34px` extrabold uppercase (`font-display`, `tracking-[-0.02em]`).
  - Card & meal titles (`Breakfast`): `16px` semibold (`text-ink`).
  - Metadata / eyebrows: `11.5px`–`13px` medium (`text-muted`).
  - Calorie ring figure: `24px` bold (`tabular-nums`).
  - All numeric readouts (macros, energy, dates, timers, reps, weights): `tabular-nums`.
- **Touch Targets (Fitts's Law):** Minimum `44px`–`48px` tap targets on primary CTAs (`h-12`), slide-to-log track (`min-h-[44px]`), nav items (`min-h-[48px] min-w-[48px]`), header icon buttons (`w-11 h-11`), and `Switch` button (`min-h-[44px]`).
- **Homepage Zero-Scroll Budget:** On both `390×844` (iPhone 14/15) and `375×812` (iPhone mini/SE-style), the default homepage (`Header` + open `Today's Split` hero + `COACH FOCUS` card + `Open Workout →` + `Next Meal` card + 2-column `Daily Macros` Bento split) fits completely above the floating dock with zero required vertical scrolling. The optional `Remaining Macros` card defaults to hidden (users tap the calorie ring to toggle remaining values or re-enable the standalone card in `Settings → Home`).

---

## 5. Signature Homepage Interactions

- **Hero Split Cycling:** Tap `Switch` or swipe horizontally left/right on the hero split title area to cycle splits with a smooth slide/fade transition.
- **Full-Text Slide-to-Log Meal:** Dragging either the `✓ Log` thumb inside the recessed track **or** the meal text area slides the **entire meal text** (`Breakfast ›` + inline dot-separated ingredients) smoothly right in lockstep, fades in the theme-accent logging indicator, fills the recessed groove, fires light haptic vibration (`navigator.vibrate(15)`) on commit past threshold, and transitions the incoming next meal cleanly from the left. Tapping `✓ Log` acts as an accessible fallback; tapping `Breakfast ›` opens the frosted meal detail bottom sheet.
- **Interactive Calorie Ring:** Displays consumed energy by default (`0 / 2,283 kcal` + `0 / 9,552 kJ`) with an empty neutral track at `0`. Tapping the ring toggles between consumed and remaining energy values.
