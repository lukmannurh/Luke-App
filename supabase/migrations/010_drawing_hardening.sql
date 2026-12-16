-- 010_drawing_hardening.sql
-- Mechanism audit 17 Dec 2026. Fixes:
-- 1. resolve_expired_rooms() still used the OLD economy: refund +10 for an
--    empty room and minted floor(10/winners) prize credits, ignoring
--    prize_pool. It also had no atomic claim, so it could race the app
--    drawing (Vercel cron / lazy resolve / force-draw).
-- 2. Credit adjustments in the app were read-modify-write (lost updates
--    under concurrency). adjust_credits() does it atomically + logs the
--    transaction in the same statement block.
-- Idempotent: safe to re-run.

BEGIN;

-- 1. Atomic credit adjustment, service_role/postgres only.
CREATE OR REPLACE FUNCTION public.adjust_credits(
  p_user_id uuid,
  p_amount integer,
  p_description text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_balance integer;
BEGIN
  UPDATE public.users
  SET credits = credits + p_amount
  WHERE id = p_user_id
  RETURNING credits INTO new_balance;
  IF new_balance IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  INSERT INTO public.transactions (user_id, amount, description)
  VALUES (p_user_id, p_amount, p_description);
  RETURN new_balance;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.adjust_credits(uuid, integer, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_credits(uuid, integer, text)
  TO service_role;

-- 2. resolve_expired_rooms: prize_pool economy + atomic claim per room.
CREATE OR REPLACE FUNCTION public.resolve_expired_rooms()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    r RECORD;
    claimed_id uuid;
    participant_count INT;
    actual_winners INT;
    base_prize INT;
    remainder INT;
    seq INT;
    winner_row RECORD;
BEGIN
    FOR r IN
        SELECT * FROM public.rooms
        WHERE state = 'active' AND deadline <= now()
    LOOP
        -- Atomic claim: only one process (this cron, Vercel cron, lazy
        -- resolve, force-draw) can move active -> drawing.
        UPDATE public.rooms
        SET state = 'drawing', drawing_started_at = now()
        WHERE id = r.id AND state = 'active'
        RETURNING id INTO claimed_id;
        IF claimed_id IS NULL THEN
            CONTINUE; -- another process owns this drawing
        END IF;

        SELECT COUNT(*) INTO participant_count
        FROM public.participants
        WHERE room_id = r.id;

        IF participant_count = 0 THEN
            -- Refund the host-funded prize pool (0 = nothing to refund).
            IF r.host_id IS NOT NULL AND coalesce(r.prize_pool, 0) > 0 THEN
                PERFORM public.adjust_credits(
                    r.host_id, r.prize_pool, 'Refund: Empty Room');
            END IF;
            UPDATE public.rooms
            SET state = 'finished',
                drawing_completed_at = now(),
                drawing_participant_count = 0,
                drawing_algorithm = 'pg_random'
            WHERE id = r.id;
        ELSE
            actual_winners := LEAST(r.total_winners, participant_count);
            seq := 0;
            FOR winner_row IN
                SELECT * FROM public.participants
                WHERE room_id = r.id
                ORDER BY random()
                LIMIT actual_winners
            LOOP
                seq := seq + 1;
                INSERT INTO public.winners
                    (room_id, user_id, selected_number, sequence)
                VALUES (r.id, winner_row.user_id,
                        winner_row.selected_number, seq);
            END LOOP;

            -- Distribute the host-funded prize pool; remainder credits go
            -- one each to the earliest winners (same rule as the app).
            IF coalesce(r.prize_pool, 0) > 0 AND actual_winners > 0 THEN
                base_prize := r.prize_pool / actual_winners;
                remainder := r.prize_pool % actual_winners;
                FOR winner_row IN
                    SELECT user_id, sequence FROM public.winners
                    WHERE room_id = r.id ORDER BY sequence
                LOOP
                    IF base_prize + (CASE WHEN winner_row.sequence <= remainder
                                           THEN 1 ELSE 0 END) > 0 THEN
                        PERFORM public.adjust_credits(
                            winner_row.user_id,
                            base_prize + (CASE WHEN winner_row.sequence <= remainder
                                               THEN 1 ELSE 0 END),
                            'Won Giveaway');
                    END IF;
                END LOOP;
            END IF;

            UPDATE public.rooms
            SET state = 'finished',
                drawing_completed_at = now(),
                drawing_participant_count = participant_count,
                drawing_algorithm = 'pg_random'
            WHERE id = r.id;
        END IF;
    END LOOP;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.resolve_expired_rooms()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_expired_rooms() TO service_role;

COMMIT;
