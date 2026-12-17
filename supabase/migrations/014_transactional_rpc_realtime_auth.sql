-- 014: transactional draw/create RPCs, DB rate limits, realtime authorization.
-- Draw and room creation were multi-step app flows: a crash between steps
-- could pay out partially or strand a deducted prize pool. Both now run as
-- ONE database transaction; any error rolls everything back.
BEGIN;

-- ── 1. create_room_tx: deduct pool + log + insert room atomically ────────
CREATE OR REPLACE FUNCTION public.create_room_tx(
  p_host_id uuid, p_title text, p_description text,
  p_min_number integer, p_max_number integer, p_deadline timestamptz,
  p_total_winners integer, p_prize_pool integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_credits integer;
  v_room public.rooms;
BEGIN
  IF p_prize_pool < 0 OR p_prize_pool > 100000 THEN
    RAISE EXCEPTION 'INVALID_POOL';
  END IF;
  IF p_max_number - p_min_number + 1 > 999 OR p_min_number > p_max_number THEN
    RAISE EXCEPTION 'INVALID_RANGE';
  END IF;
  IF p_total_winners < 1 THEN RAISE EXCEPTION 'INVALID_WINNERS'; END IF;

  -- Lock the host row: serializes pool deduction against balance changes.
  SELECT credits INTO v_credits FROM public.users
  WHERE id = p_host_id FOR UPDATE;
  IF v_credits IS NULL THEN RAISE EXCEPTION 'USER_NOT_FOUND'; END IF;

  IF EXISTS (SELECT 1 FROM public.rooms
             WHERE host_id = p_host_id AND state = 'active') THEN
    RAISE EXCEPTION 'ACTIVE_ROOM_EXISTS';
  END IF;
  IF v_credits < p_prize_pool THEN
    RAISE EXCEPTION 'INSUFFICIENT_CREDITS';
  END IF;

  IF p_prize_pool > 0 THEN
    UPDATE public.users SET credits = credits - p_prize_pool
    WHERE id = p_host_id;
    INSERT INTO public.transactions (user_id, amount, description)
    VALUES (p_host_id, -p_prize_pool, 'Prize Pool');
  END IF;

  INSERT INTO public.rooms (host_id, title, description, min_number,
    max_number, deadline, total_winners, prize_pool, state)
  VALUES (p_host_id, p_title, p_description, p_min_number, p_max_number,
    p_deadline, p_total_winners, p_prize_pool, 'active')
  RETURNING * INTO v_room;

  RETURN to_jsonb(v_room);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_room_tx(uuid,text,text,integer,integer,timestamptz,integer,integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_room_tx(uuid,text,text,integer,integer,timestamptz,integer,integer)
  TO service_role;

-- ── 2. draw_room_tx: claim + winners + payout/refund + finish, one tx ────
CREATE OR REPLACE FUNCTION public.draw_room_tx(p_room_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_room public.rooms;
  v_count integer;
  v_actual integer;
  v_base integer;
  v_remainder integer;
  v_seq integer := 0;
  v_winners jsonb := '[]'::jsonb;
  w RECORD;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE id = p_room_id FOR UPDATE;
  IF v_room.id IS NULL THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;

  -- Idempotent: a second draw returns the recorded result, pays nothing.
  IF v_room.state <> 'active' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
      'user_id', wn.user_id, 'username', u.username,
      'avatar_url', u.avatar_url, 'selected_number', wn.selected_number,
      'sequence', wn.sequence) ORDER BY wn.sequence), '[]'::jsonb)
    INTO v_winners
    FROM public.winners wn LEFT JOIN public.users u ON u.id = wn.user_id
    WHERE wn.room_id = p_room_id;
    RETURN jsonb_build_object('status', 'already', 'winners', v_winners,
      'participant_count', coalesce(v_room.drawing_participant_count, 0),
      'prize_pool', coalesce(v_room.prize_pool, 0));
  END IF;

  UPDATE public.rooms SET state = 'drawing', drawing_started_at = now()
  WHERE id = p_room_id;

  SELECT count(*) INTO v_count FROM public.participants
  WHERE room_id = p_room_id;

  IF v_count = 0 THEN
    IF v_room.host_id IS NOT NULL AND coalesce(v_room.prize_pool,0) > 0 THEN
      PERFORM public.adjust_credits(v_room.host_id, v_room.prize_pool,
        'Refund: Empty Room');
    END IF;
  ELSE
    v_actual := LEAST(v_room.total_winners, v_count);
    FOR w IN
      SELECT p.user_id, p.selected_number, u.username, u.avatar_url
      FROM public.participants p
      LEFT JOIN public.users u ON u.id = p.user_id
      WHERE p.room_id = p_room_id
      ORDER BY random() LIMIT v_actual
    LOOP
      v_seq := v_seq + 1;
      INSERT INTO public.winners (room_id, user_id, selected_number, sequence)
      VALUES (p_room_id, w.user_id, w.selected_number, v_seq);
      v_winners := v_winners || jsonb_build_object(
        'user_id', w.user_id, 'username', w.username,
        'avatar_url', w.avatar_url, 'selected_number', w.selected_number,
        'sequence', v_seq);
    END LOOP;

    IF coalesce(v_room.prize_pool,0) > 0 AND v_actual > 0 THEN
      v_base := v_room.prize_pool / v_actual;
      v_remainder := v_room.prize_pool % v_actual;
      FOR w IN SELECT user_id, sequence FROM public.winners
               WHERE room_id = p_room_id ORDER BY sequence
      LOOP
        IF v_base + (CASE WHEN w.sequence <= v_remainder THEN 1 ELSE 0 END) > 0 THEN
          PERFORM public.adjust_credits(w.user_id,
            v_base + (CASE WHEN w.sequence <= v_remainder THEN 1 ELSE 0 END),
            'Won Giveaway');
        END IF;
      END LOOP;
    END IF;
  END IF;

  UPDATE public.rooms SET state = 'finished',
    drawing_completed_at = now(), drawing_participant_count = v_count,
    drawing_algorithm = 'pg_random'
  WHERE id = p_room_id;

  RETURN jsonb_build_object('status', 'drawn', 'winners', v_winners,
    'participant_count', v_count,
    'prize_pool', coalesce(v_room.prize_pool, 0));
END;
$$;
REVOKE EXECUTE ON FUNCTION public.draw_room_tx(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.draw_room_tx(uuid) TO service_role;

-- Cron sweep now delegates to the same transactional draw.
CREATE OR REPLACE FUNCTION public.resolve_expired_rooms()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT id FROM public.rooms
           WHERE state = 'active' AND deadline <= now()
  LOOP
    PERFORM public.draw_room_tx(r.id);
  END LOOP;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.resolve_expired_rooms()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_expired_rooms() TO service_role;

-- ── 3. DB rate limits (survive serverless cold starts / direct API) ──────
CREATE OR REPLACE FUNCTION public.enforce_room_create_rate_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NEW.host_id IS NOT NULL AND (SELECT count(*) FROM public.rooms
      WHERE host_id = NEW.host_id
        AND created_at > now() - interval '1 hour') >= 10 THEN
    RAISE EXCEPTION 'RATE_LIMIT_ROOMS';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enforce_room_create_rate_limit_trigger ON public.rooms;
CREATE TRIGGER enforce_room_create_rate_limit_trigger
  BEFORE INSERT ON public.rooms
  FOR EACH ROW EXECUTE FUNCTION public.enforce_room_create_rate_limit();

CREATE OR REPLACE FUNCTION public.enforce_join_rate_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) IN ('authenticated','anon') AND
     (SELECT count(*) FROM public.participants
      WHERE user_id = NEW.user_id
        AND joined_at > now() - interval '1 minute') >= 10 THEN
    RAISE EXCEPTION 'RATE_LIMIT_JOIN';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enforce_join_rate_limit_trigger ON public.participants;
CREATE TRIGGER enforce_join_rate_limit_trigger
  BEFORE INSERT ON public.participants
  FOR EACH ROW EXECUTE FUNCTION public.enforce_join_rate_limit();

-- ── 4. Realtime authorization: room broadcast is server-only ─────────────
-- Private channels check RLS on realtime.messages. Authenticated users may
-- RECEIVE room broadcasts; nobody but service_role (bypasses RLS) may SEND.
-- A user can no longer forge winner/drawing events to other clients.
DROP POLICY IF EXISTS "room_broadcast_receive" ON realtime.messages;
CREATE POLICY "room_broadcast_receive"
  ON realtime.messages FOR SELECT TO authenticated
  USING (extension = 'broadcast' AND realtime.topic() LIKE 'room:%');

COMMIT;
