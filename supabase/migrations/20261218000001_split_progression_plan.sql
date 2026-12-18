-- Persist once-per-split Gemini progression rotation plans on public.splits
-- so each split is planned once on save (or backfilled once) without repeated API calls.

alter table public.splits
  add column if not exists progression_plan jsonb,
  add column if not exists progression_plan_hash text;

comment on column public.splits.progression_plan is
  'Cached science-based wave progression rotation plan generated once per split layout (Gemini or deterministic fallback).';

comment on column public.splits.progression_plan_hash is
  'Deterministic hash of active split_exercises used to skip re-planning unchanged splits.';
