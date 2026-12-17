-- 012: username uniqueness + change cooldown.
-- Legacy duplicates were guest placeholders ('guest' x37, a test string x5)
-- and two fake-email 'luke' rows next to one real account. Rename only
-- placeholder/fake-email rows to a unique guest-<id> handle; real accounts
-- keep their username untouched.
BEGIN;

UPDATE public.users u
SET username = 'guest-' || left(u.id::text, 8)
FROM auth.users a
WHERE a.id = u.id
  AND (
    lower(u.username) = 'guest'
    OR lower(u.username) = 'abcdefghijklmnopqrst'
    OR (lower(u.username) = 'luke' AND a.email LIKE '%@guest.giveawayapp.com')
  );

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS username_changed_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_key
  ON public.users (lower(username))
  WHERE username IS NOT NULL;

COMMIT;
