CREATE OR REPLACE FUNCTION public.recount_schedule_spots(_schedule_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  -- Open seats = seat limit - students holding a seat - live seat reservations.
  -- The running +1/-1 counter drifted when it was clamped at zero.
  UPDATE public.schedules s
  SET spots_available = GREATEST(
        s.total_seats
        - (SELECT count(*) FROM public.bookings b
           WHERE b.schedule_id = s.id
             AND public.booking_occupies_seat(b.archived, b.dropped, b.schedule_id, b.is_retest, b.pending_payment))
        - (SELECT count(*) FROM public.seat_holds h
           WHERE h.schedule_id = s.id AND h.released_at IS NULL AND h.expires_at > now()),
        0)
  WHERE s.id = _schedule_id
    AND s.total_seats IS NOT NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.recount_schedule_spots(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recount_schedule_spots(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.create_seat_hold(_schedule_id uuid, _visitor_id text, _minutes integer DEFAULT 30)
 RETURNS TABLE(id uuid, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_spots integer;
  v_id uuid;
  v_expires timestamptz;
  v_minutes integer := LEAST(GREATEST(COALESCE(_minutes, 30), 5), 60);
BEGIN
  IF _visitor_id IS NULL OR length(_visitor_id) < 8 OR length(_visitor_id) > 200 THEN
    RAISE EXCEPTION 'Invalid visitor identifier';
  END IF;

  PERFORM public.expire_seat_holds();

  -- One active hold per visitor at a time.
  PERFORM public.release_seat_hold(sh.id, _visitor_id, false)
  FROM public.seat_holds sh
  WHERE sh.visitor_id = _visitor_id AND sh.released_at IS NULL;

  -- Lock the class, then recount its real open seats before trusting the counter.
  PERFORM 1 FROM public.schedules s WHERE s.id = _schedule_id FOR UPDATE;
  PERFORM public.recount_schedule_spots(_schedule_id);

  SELECT s.spots_available INTO v_spots
  FROM public.schedules s
  WHERE s.id = _schedule_id AND s.cancelled_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CLASS_UNAVAILABLE';
  END IF;

  IF v_spots <= 0 THEN
    RAISE EXCEPTION 'CLASS_FULL';
  END IF;

  v_expires := now() + make_interval(mins => v_minutes);

  INSERT INTO public.seat_holds (schedule_id, visitor_id, expires_at)
  VALUES (_schedule_id, _visitor_id, v_expires)
  RETURNING seat_holds.id INTO v_id;

  UPDATE public.schedules SET spots_available = GREATEST(spots_available - 1, 0) WHERE schedules.id = _schedule_id;

  RETURN QUERY SELECT v_id, v_expires;
END;
$function$;

CREATE OR REPLACE FUNCTION public.release_seat_hold(_id uuid, _visitor_id text, _converted boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE h RECORD;
BEGIN
  IF _id IS NULL OR _visitor_id IS NULL THEN RETURN; END IF;

  UPDATE public.seat_holds
  SET released_at = now(), converted = COALESCE(_converted, false)
  WHERE seat_holds.id = _id
    AND seat_holds.visitor_id = _visitor_id
    AND seat_holds.released_at IS NULL
  RETURNING seat_holds.schedule_id AS schedule_id INTO h;

  IF FOUND THEN
    UPDATE public.schedules SET spots_available = spots_available + 1 WHERE schedules.id = h.schedule_id;
    PERFORM public.recount_schedule_spots(h.schedule_id);
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.expire_seat_holds()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE h RECORD;
BEGIN
  FOR h IN
    SELECT id, schedule_id FROM public.seat_holds
    WHERE released_at IS NULL AND expires_at <= now()
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.seat_holds SET released_at = now() WHERE id = h.id;
    UPDATE public.schedules SET spots_available = spots_available + 1 WHERE id = h.schedule_id;
    PERFORM public.recount_schedule_spots(h.schedule_id);
  END LOOP;
END;
$function$;