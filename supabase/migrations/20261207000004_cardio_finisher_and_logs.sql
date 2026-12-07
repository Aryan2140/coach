ALTER TABLE public.splits
  ADD COLUMN IF NOT EXISTS cardio_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cardio_modality text NOT NULL DEFAULT 'treadmill'
    CHECK (cardio_modality IN ('treadmill', 'stairmaster', 'bike', 'rower', 'elliptical', 'outdoor')),
  ADD COLUMN IF NOT EXISTS cardio_duration_minutes integer NOT NULL DEFAULT 15
    CHECK (cardio_duration_minutes >= 1 AND cardio_duration_minutes <= 240),
  ADD COLUMN IF NOT EXISTS cardio_incline numeric(4, 1) DEFAULT 10.0,
  ADD COLUMN IF NOT EXISTS cardio_speed numeric(5, 2) DEFAULT 5.0,
  ADD COLUMN IF NOT EXISTS cardio_resistance integer DEFAULT 5,
  ADD COLUMN IF NOT EXISTS cardio_include_in_short boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cardio_notes text;

CREATE TABLE IF NOT EXISTS public.cardio_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  split_id uuid REFERENCES public.splits(id) ON DELETE SET NULL,
  modality text NOT NULL CHECK (modality IN ('treadmill', 'stairmaster', 'bike', 'rower', 'elliptical', 'outdoor')),
  duration_seconds integer NOT NULL CHECK (duration_seconds >= 0 AND duration_seconds <= 86400),
  incline_percent numeric(4, 1),
  speed_kmh numeric(5, 2),
  distance_km numeric(6, 2),
  resistance_level integer,
  estimated_kcal numeric(7, 1) NOT NULL DEFAULT 0,
  notes text,
  logged_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cardio_logs_user_logged_at
  ON public.cardio_logs (user_id, logged_at DESC);

ALTER TABLE public.cardio_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own cardio logs" ON public.cardio_logs;
CREATE POLICY "Users can read own cardio logs"
  ON public.cardio_logs FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own cardio logs" ON public.cardio_logs;
CREATE POLICY "Users can insert own cardio logs"
  ON public.cardio_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own cardio logs" ON public.cardio_logs;
CREATE POLICY "Users can update own cardio logs"
  ON public.cardio_logs FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own cardio logs" ON public.cardio_logs;
CREATE POLICY "Users can delete own cardio logs"
  ON public.cardio_logs FOR DELETE
  USING (auth.uid() = user_id);
