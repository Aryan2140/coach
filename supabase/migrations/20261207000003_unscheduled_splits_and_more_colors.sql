ALTER TABLE public.splits DROP CONSTRAINT IF EXISTS splits_recurrence_type_check;
ALTER TABLE public.splits
  ADD CONSTRAINT splits_recurrence_type_check
  CHECK (recurrence_type IN ('daily', 'weekdays', 'interval_days', 'interval_weeks', 'fortnightly', 'unscheduled'));

ALTER TABLE public.splits DROP CONSTRAINT IF EXISTS splits_accent_color_check;
ALTER TABLE public.splits
  ADD CONSTRAINT splits_accent_color_check
  CHECK (accent_color IN ('cyan', 'lime', 'coral', 'violet', 'amber', 'rose', 'emerald', 'sky', 'indigo', 'orange', 'teal', 'slate'));
