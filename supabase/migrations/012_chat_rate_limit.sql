-- 012_chat_rate_limit.sql
-- Chat inserts go straight to PostgREST, so the API rate limiter never sees
-- them. Cap at 10 messages per minute per user at the database.
CREATE OR REPLACE FUNCTION public.enforce_chat_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('role', true) IN ('authenticated', 'anon') THEN
    IF (SELECT count(*) FROM public.global_chat
        WHERE user_id = NEW.user_id
          AND created_at > now() - interval '1 minute') >= 10 THEN
      RAISE EXCEPTION 'Too many messages. Slow down.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_chat_rate_limit_trigger ON public.global_chat;
CREATE TRIGGER enforce_chat_rate_limit_trigger
  BEFORE INSERT ON public.global_chat
  FOR EACH ROW EXECUTE FUNCTION public.enforce_chat_rate_limit();
