CREATE TABLE public.booking_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(btrim(body)) > 0 AND length(body) <= 2000),
  author_id uuid NOT NULL DEFAULT auth.uid(),
  author_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX booking_notes_booking_id_created_at_idx ON public.booking_notes (booking_id, created_at DESC);

GRANT SELECT, INSERT ON public.booking_notes TO authenticated;
GRANT ALL ON public.booking_notes TO service_role;

ALTER TABLE public.booking_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can view booking notes" ON public.booking_notes
  FOR SELECT TO authenticated
  USING ((select public.has_any_role((select auth.uid()))));

CREATE POLICY "Staff can add booking notes as themselves" ON public.booking_notes
  FOR INSERT TO authenticated
  WITH CHECK (author_id = (select auth.uid()) AND (select public.has_any_role((select auth.uid()))));