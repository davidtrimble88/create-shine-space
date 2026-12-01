ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS not_rescheduled_category text,
  ADD COLUMN IF NOT EXISTS not_rescheduled_reason text,
  ADD COLUMN IF NOT EXISTS not_rescheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS not_rescheduled_by uuid;

CREATE INDEX IF NOT EXISTS bookings_not_rescheduled_at_idx
  ON public.bookings (not_rescheduled_at DESC)
  WHERE not_rescheduled_at IS NOT NULL;