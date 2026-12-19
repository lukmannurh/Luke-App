-- Daily bonus reduced from 24 to 1 credit (owner decision 19 Dec 2026).
CREATE OR REPLACE FUNCTION public.award_daily_bonus()
RETURNS void AS $$
BEGIN
  INSERT INTO public.transactions (user_id, amount, description)
  SELECT id, 1, 'Daily Bonus'
  FROM public.users;

  UPDATE public.users
  SET credits = credits + 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

REVOKE EXECUTE ON FUNCTION public.award_daily_bonus() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_daily_bonus() TO service_role;
