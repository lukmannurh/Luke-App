-- 013_close_direct_write_bypasses.sql
-- Audit fase 2: room create/delete already go through the API with the
-- service role (prize pool deducted there). Direct PostgREST writes let a
-- user mint prize-pool credits or delete finished rooms. Close them.
BEGIN;

DROP POLICY IF EXISTS "authenticated_users_can_create_rooms" ON public.rooms;
DROP POLICY IF EXISTS "hosts_can_delete_own_active_rooms" ON public.rooms;
DROP POLICY IF EXISTS "Hosts can delete own rooms" ON public.rooms;
REVOKE INSERT, UPDATE, DELETE ON public.rooms FROM anon, authenticated;

ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_prize_pool_max;
ALTER TABLE public.rooms ADD CONSTRAINT rooms_prize_pool_max
  CHECK (prize_pool BETWEEN 0 AND 100000) NOT VALID;
ALTER TABLE public.rooms DROP CONSTRAINT IF EXISTS rooms_range_max;
ALTER TABLE public.rooms ADD CONSTRAINT rooms_range_max
  CHECK (max_number - min_number + 1 <= 999) NOT VALID;

-- Chat reactions go through the security-definer RPC; no direct UPDATE.
DROP POLICY IF EXISTS "authenticated_can_update_reactions" ON public.global_chat;
REVOKE UPDATE ON public.global_chat FROM anon, authenticated;
REVOKE INSERT (id, created_at, reactions) ON public.global_chat FROM authenticated;

-- Participants: number must be inside the room range even on direct insert.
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
        AND participants.selected_number BETWEEN rooms.min_number AND rooms.max_number
    )
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
        AND u.username IS NOT NULL
        AND u.username !~* 'guest|anonymous'
    )
  );
REVOKE INSERT (id, joined_at) ON public.participants FROM authenticated;

-- Indexes for the hot queries.
CREATE INDEX IF NOT EXISTS global_chat_created_at_idx ON public.global_chat (created_at DESC);
CREATE INDEX IF NOT EXISTS rooms_state_created_idx ON public.rooms (state, created_at DESC);
CREATE INDEX IF NOT EXISTS transactions_user_created_idx ON public.transactions (user_id, created_at DESC);

COMMIT;
