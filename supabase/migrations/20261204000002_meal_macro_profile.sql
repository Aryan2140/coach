-- Allow meals to be scoped to a specific Macro Profile (e.g. Carb Loading, Rest Day) or NULL for all days.
ALTER TABLE public.meals
  ADD COLUMN IF NOT EXISTS macro_profile_id text NULL;
