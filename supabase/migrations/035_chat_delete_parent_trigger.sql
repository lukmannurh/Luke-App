-- Deleting a chat message that has replies fires the FK ON DELETE SET NULL
-- update on the reply rows, which runs as the authenticated role and was
-- blocked by protect_chat_update ('Only reactions can be updated').
-- Allow exactly that transition: parent_id -> NULL, everything else equal.
CREATE OR REPLACE FUNCTION public.protect_chat_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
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
       OR (NEW.parent_id IS DISTINCT FROM OLD.parent_id
           AND NOT (OLD.parent_id IS NOT NULL AND NEW.parent_id IS NULL
                    AND NEW.reactions IS NOT DISTINCT FROM OLD.reactions))
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Only reactions can be updated';
    END IF;
    IF NEW.reactions IS NOT NULL
       AND jsonb_typeof(NEW.reactions) <> 'object' THEN
      RAISE EXCEPTION 'Reactions must be a JSON object';
    END IF;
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
    IF NEW.reactions IS NOT NULL
       AND NEW.reactions ? uid
       AND NEW.reactions ->> uid NOT IN ('👍', '🔥', '❤️', '😂') THEN
      RAISE EXCEPTION 'Invalid reaction';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
