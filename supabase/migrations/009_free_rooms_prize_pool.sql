-- 009_free_rooms_prize_pool.sql
-- Economy change 17 Dec 2026 (Lukman): creating a room is free, host cannot
-- join own room, optional host-funded prize pool, new users get 500 credits.
-- Idempotent: safe to re-run. Credits still cannot be transferred (no such
-- feature/policy exists).

BEGIN;

-- 1. Prize pool column.
ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS prize_pool integer NOT NULL DEFAULT 0;
ALTER TABLE public.rooms
  DROP CONSTRAINT IF EXISTS rooms_prize_pool_nonnegative;
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_prize_pool_nonnegative CHECK (prize_pool >= 0);

-- 2. New profiles default to 500 credits (app also sets 500 explicitly).
ALTER TABLE public.users
  ALTER COLUMN credits SET DEFAULT 500;

-- 3. One active room per host (pre-flight: no existing violations).
CREATE UNIQUE INDEX IF NOT EXISTS rooms_one_active_per_host
  ON public.rooms (host_id) WHERE state = 'active';

-- 4. Host cannot join own room. Keeps the guest gate from 008.
DROP POLICY IF EXISTS "authenticated_users_can_join_active_rooms" ON public.participants;
CREATE POLICY "authenticated_users_can_join_active_rooms"
  ON public.participants
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.rooms
      WHERE rooms.id = participants.room_id
        AND rooms.state = 'active'
        AND rooms.deadline > now()
        AND rooms.host_id <> auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
        AND u.username IS NOT NULL
        AND u.username !~* 'guest|anonymous'
    )
  );

-- 5. History cleanup: finished rooms older than 7 days are deleted daily.
--    participants/winners cascade via FK; transactions are NOT touched.
--    Active rooms are never deleted here (draw/refund runs first via
--    resolve_expired_rooms_cron), only state='finished'.
SELECT cron.unschedule('auto_delete_old_rooms')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'auto_delete_old_rooms');
SELECT cron.schedule(
  'auto_delete_old_rooms',
  '15 0 * * *',
  $$DELETE FROM public.rooms
    WHERE state = 'finished'
      AND coalesce(drawing_completed_at, deadline) < now() - interval '7 days'$$
);

COMMIT;
