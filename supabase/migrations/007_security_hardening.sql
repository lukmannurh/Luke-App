-- 007_security_hardening.sql
-- Audit 16 Dec 2026. Fixes verified against the live giveaway-app project.

-- 1. Users could update their own credits (the old trigger protected only
--    role). Protect credits and role from anon/authenticated updates.
--    service_role and postgres (cron, server actions) still pass.
CREATE OR REPLACE FUNCTION public.protect_role_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) IN ('authenticated', 'anon') THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Users cannot update their own role';
    END IF;
    IF NEW.credits IS DISTINCT FROM OLD.credits THEN
      RAISE EXCEPTION 'Users cannot update their own credits';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- 2. award_daily_bonus / resolve_expired_rooms are SECURITY DEFINER and were
--    executable by PUBLIC, anon and authenticated: anyone could call the
--    daily bonus repeatedly for infinite credits. Cron runs as postgres.
REVOKE EXECUTE ON FUNCTION public.award_daily_bonus() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.resolve_expired_rooms() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_daily_bonus() TO service_role;
GRANT EXECUTE ON FUNCTION public.resolve_expired_rooms() TO service_role;

-- 3. resolve_expired_rooms referenced rooms.closes_at, which does not exist
--    (the column is deadline), so the every-minute cron always failed.
CREATE OR REPLACE FUNCTION public.resolve_expired_rooms()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    r RECORD;
    winner_row RECORD;
    participant_count INT;
    actual_winners INT;
    prize_per_winner INT;
BEGIN
    FOR r IN
        SELECT * FROM public.rooms
        WHERE state = 'active' AND deadline <= now()
    LOOP
        SELECT COUNT(*) INTO participant_count
        FROM public.participants
        WHERE room_id = r.id;

        IF participant_count = 0 THEN
            IF r.host_id IS NOT NULL THEN
                UPDATE public.users
                SET credits = credits + 10
                WHERE id = r.host_id;
                INSERT INTO public.transactions (user_id, amount, description)
                VALUES (r.host_id, 10, 'Refund: Empty Room');
            END IF;
            UPDATE public.rooms
            SET state = 'finished',
                drawing_started_at = now(),
                drawing_completed_at = now(),
                drawing_participant_count = 0,
                drawing_algorithm = 'pg_random'
            WHERE id = r.id;
        ELSE
            UPDATE public.rooms
            SET state = 'drawing',
                drawing_started_at = now()
            WHERE id = r.id;

            actual_winners := 0;
            FOR winner_row IN
                SELECT * FROM public.participants
                WHERE room_id = r.id
                ORDER BY random()
                LIMIT r.total_winners
            LOOP
                actual_winners := actual_winners + 1;
                INSERT INTO public.winners (room_id, user_id, selected_number, sequence)
                VALUES (r.id, winner_row.user_id, winner_row.selected_number, actual_winners);
            END LOOP;

            IF actual_winners > 0 THEN
                prize_per_winner := floor(10 / actual_winners);
                IF prize_per_winner > 0 THEN
                    FOR winner_row IN
                        SELECT user_id FROM public.winners WHERE room_id = r.id
                    LOOP
                        UPDATE public.users
                        SET credits = credits + prize_per_winner
                        WHERE id = winner_row.user_id;
                        INSERT INTO public.transactions (user_id, amount, description)
                        VALUES (winner_row.user_id, prize_per_winner, 'Won Giveaway');
                    END LOOP;
                END IF;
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

-- 4. global_chat had duplicate permissive policies. The loose INSERT policy
--    only checked auth.role(), so a user could post as another user_id.
DROP POLICY IF EXISTS "Anyone can read messages" ON public.global_chat;
DROP POLICY IF EXISTS "Authenticated users can insert messages" ON public.global_chat;

-- 5. Every authenticated user could read every user's email via the
--    profiles SELECT policy. Restrict column access; the app selects
--    explicit columns (profile page updated in the same change).
REVOKE SELECT ON public.users FROM anon, authenticated;
GRANT SELECT (id, username, avatar_url, created_at, credits, role)
  ON public.users TO authenticated;
