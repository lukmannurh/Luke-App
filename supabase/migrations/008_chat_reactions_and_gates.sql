-- 008_chat_reactions_and_gates.sql
-- Audit 17 Dec 2026. Idempotent: safe to re-run.
-- Pre-flight (17 Dec 2026): global_chat policies were only
-- "Users can insert into global chat" (INSERT) and "Anyone can view global
-- chat" (SELECT); participants only
-- "authenticated_users_can_join_active_rooms" (INSERT) and
-- "authenticated_users_can_view_participants" (SELECT). No other permissive
-- INSERT/UPDATE policy exists to leak the guest gate. 43 users match
-- ^guest (all placeholders, none merely containing the word).

BEGIN;

-- 1. Chat reactions: global_chat had no UPDATE policy, so reaction updates
--    from the client silently failed under RLS. Allow authenticated users
--    to update, but a trigger restricts changes to the reactions column
--    and to their own reaction entry.
DROP POLICY IF EXISTS "authenticated_can_update_reactions" ON public.global_chat;
CREATE POLICY "authenticated_can_update_reactions"
  ON public.global_chat
  FOR UPDATE
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- SECURITY INVOKER: the trigger only reads OLD/NEW and auth.uid(), no
-- elevated access needed.
CREATE OR REPLACE FUNCTION public.protect_chat_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  uid text := auth.uid()::text;
  key text;
BEGIN
  IF current_setting('role', true) IN ('authenticated', 'anon') THEN
    IF uid IS NULL THEN
      RAISE EXCEPTION 'Authentication required';
    END IF;
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.message IS DISTINCT FROM OLD.message
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.parent_id IS DISTINCT FROM OLD.parent_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Only reactions can be updated';
    END IF;
    IF NEW.reactions IS NOT NULL
       AND jsonb_typeof(NEW.reactions) <> 'object' THEN
      RAISE EXCEPTION 'Reactions must be a JSON object';
    END IF;
    -- Only the caller's own reaction entry may change. Compare with ->
    -- (jsonb) so a missing key is not equal to an explicit null value.
    FOR key IN
      SELECT k FROM (
        SELECT jsonb_object_keys(coalesce(OLD.reactions, '{}'::jsonb)) AS k
        UNION
        SELECT jsonb_object_keys(coalesce(NEW.reactions, '{}'::jsonb))
      ) keys
    LOOP
      IF key <> uid
         AND (OLD.reactions -> key) IS DISTINCT FROM (NEW.reactions -> key) THEN
        RAISE EXCEPTION 'Cannot change another user''s reaction';
      END IF;
    END LOOP;
    -- UI un-react deletes the key; a present own key must be a valid emoji.
    IF NEW.reactions IS NOT NULL
       AND NEW.reactions ? uid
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
--    btrim so whitespace-only messages are rejected too.
ALTER TABLE public.global_chat
  DROP CONSTRAINT IF EXISTS global_chat_message_length;
ALTER TABLE public.global_chat
  ADD CONSTRAINT global_chat_message_length
  CHECK (char_length(btrim(message)) BETWEEN 1 AND 500) NOT VALID;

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

-- 4. Username uniqueness guard. INTENTIONALLY COMMENTED OUT: duplicate
--    lower(username) groups exist (2 as of 17 Dec 2026). Resolve duplicates
--    first, then run this block manually.
-- CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_key
--   ON public.users (lower(username)) WHERE username IS NOT NULL;

COMMIT;
