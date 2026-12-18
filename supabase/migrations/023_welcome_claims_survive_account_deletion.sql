-- 023: welcome device claims survive account deletion (round-4 audit).
-- Light got 500 welcome credits again in the same browser after round-3
-- test accounts were cleaned up: the cleanup deleted the claim rows, so
-- the device looked new. The fingerprint was stable (the next guest 25s
-- later got 0). Fix: a claim row is a permanent device record, not
-- account data. Deleting the account nulls user_id and keeps the hash,
-- and only a database admin (postgres/supabase_admin via SQL) may delete
-- a claim row — the app's service role cannot, so no app path or cleanup
-- script using the API can re-arm the bonus. The app has no
-- delete-account feature; this guards admin/test cleanup too.
update public.welcome_device_claims c
set user_id = null
where user_id is not null
  and not exists (select 1 from auth.users u where u.id = c.user_id);

alter table public.welcome_device_claims
  alter column user_id drop not null;

alter table public.welcome_device_claims
  drop constraint if exists welcome_device_claims_user_id_fkey;
alter table public.welcome_device_claims
  add constraint welcome_device_claims_user_id_fkey
  foreign key (user_id) references auth.users (id) on delete set null;

create or replace function public.guard_welcome_device_claims_delete()
returns trigger
language plpgsql
as $$
begin
  if current_user not in ('postgres', 'supabase_admin') then
    raise exception 'welcome_device_claims rows are permanent device records; only a database admin may delete them';
  end if;
  return old;
end;
$$;

drop trigger if exists welcome_device_claims_no_delete
  on public.welcome_device_claims;
create trigger welcome_device_claims_no_delete
  before delete on public.welcome_device_claims
  for each row execute function public.guard_welcome_device_claims_delete();

-- Belt and braces: no API role gets anything on this table. The app reads
-- and inserts through the service role only (RLS enabled, no policies).
revoke all on public.welcome_device_claims from anon, authenticated;
