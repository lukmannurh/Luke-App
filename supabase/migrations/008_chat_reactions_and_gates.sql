-- 008_chat_reactions_and_gates.sql
-- MANUAL STEP: run in the Supabase SQL editor for giveaway-app.
-- Audit 17 Dec 2026. Do NOT auto-apply from the app.

-- 1. Chat reactions: global_chat had no UPDATE policy, so reaction updates
--    from the client silently failed under RLS. Allow authenticated users
--    to update, but a trigger restricts changes to the reactions column
--    and to their own reaction entry.
CREATE POLICY "authenticated_can_update_reactions"
  ON public.global_chat
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.protect_chat_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid text := auth.uid()::text;
  key text;
BEGIN
  IF current_setting('role', true) IN ('authenticated', 'anon') THEN
    IF NEW.message IS DISTINCT FROM OLD.message
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.parent_id IS DISTINCT FROM OLD.parent_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Only reactions can be updated';
    END IF;
    -- Only the caller's own reaction entry may change.
    FOR key IN
      SELECT k FROM (
        SELECT jsonb_object_keys(coalesce(OLD.reactions, '{}'::jsonb)) AS k
        UNION
        SELECT jsonb_object_keys(coalesce(NEW.reactions, '{}'::jsonb))
      ) keys
    LOOP
      IF key <> uid
         AND (OLD.reactions ->> key) IS DISTINCT FROM (NEW.reactions ->> key) THEN
        RAISE EXCEPTION 'Cannot change another user''s reaction';
      END IF;
    END LOOP;
    IF NEW.reactions IS NOT NULL
       AND NEW.reactions ->> uid IS NOT NULL
       AND NEW.reactions ->> uid NOT IN ('👍', '🔥', '❤️', '😂') THEN
      RAISE EXCEPTION 'Invalid reaction';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_chat_update_trigger ON public.global_chat;
CREATE TRIGGER protect_chat_update_trigger
  BEFORE UPDATE ON public.global_chat
  FOR EACH ROW EXECUTE FUNCTION public.protect_chat_update();

-- 2. Message length bound at the database (client already caps at 500).
ALTER TABLE public.global_chat
  ADD CONSTRAINT global_chat_message_length
  CHECK (char_length(message) BETWEEN 1 AND 500) NOT VALID;

-- 3. Guest onboarding gate at the database: posting chat or joining a room
--    requires a claimed username (not a guest placeholder).
DROP POLICY IF EXISTS "Users can insert into global chat" ON public.global_chat;
CREATE POLICY "Users can insert into global chat"
  ON public.global_chat
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
        AND u.username IS NOT NULL
        AND u.username !~* 'guest|anonymous'
    )
  );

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
    )
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
        AND u.username IS NOT NULL
        AND u.username !~* 'guest|anonymous'
    )
  );

-- 4. Username uniqueness/format guard (skip if duplicates already exist;
--    resolve duplicates first, then re-run this block).
-- CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_key
--   ON public.users (lower(username)) WHERE username IS NOT NULL;
