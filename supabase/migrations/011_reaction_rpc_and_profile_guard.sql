-- 011: atomic chat reactions + profile insert guard. Idempotent.
BEGIN;

-- Reactions: client read-modify-write of the whole JSONB loses concurrent
-- reactions. This RPC merges only the caller's entry atomically.
CREATE OR REPLACE FUNCTION public.set_chat_reaction(p_message_id uuid, p_emoji text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid text := auth.uid()::text;
  result jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_emoji IS NOT NULL AND p_emoji NOT IN ('👍','🔥','❤️','😂') THEN
    RAISE EXCEPTION 'Invalid reaction';
  END IF;
  UPDATE public.global_chat
  SET reactions = CASE
    WHEN p_emoji IS NULL THEN coalesce(reactions,'{}'::jsonb) - uid
    ELSE coalesce(reactions,'{}'::jsonb) || jsonb_build_object(uid, p_emoji)
  END
  WHERE id = p_message_id
  RETURNING reactions INTO result;
  IF result IS NULL THEN RAISE EXCEPTION 'Message not found'; END IF;
  RETURN result;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.set_chat_reaction(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_chat_reaction(uuid,text) TO authenticated;

-- Profile insert guard: a user inserting their own profile row could set
-- arbitrary credits/role (update trigger only guards UPDATE). Force the
-- welcome balance and plain role for non-service inserts.
CREATE OR REPLACE FUNCTION public.guard_profile_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) IN ('authenticated','anon') THEN
    NEW.credits := 500;
    NEW.role := 'user';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_profile_insert_trigger ON public.users;
CREATE TRIGGER guard_profile_insert_trigger
  BEFORE INSERT ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_insert();

COMMIT;
