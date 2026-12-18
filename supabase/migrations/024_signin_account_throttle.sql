-- 024: per-account failed sign-in throttle (round-5 audit).
-- Supabase Auth config has no per-account sign-in limit (verified round 3:
-- only per-IP buckets). The app sign-in form therefore keeps its own
-- DB-backed counter keyed by a SHA-256 hash of the email, so guessing one
-- account from many IPs still hits a limit through the app. Direct calls
-- to the Supabase Auth API bypass this and only get the per-IP token
-- bucket; that residual is documented, not hidden.
create table if not exists public.signin_failures (
  email_hash text primary key,
  failures integer not null default 0,
  window_start timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.signin_failures enable row level security;
revoke all on public.signin_failures from anon, authenticated;

-- Atomic record: reset the window after 15 minutes, count the failure,
-- lock the account for 15 minutes at 10 failures in the window.
create or replace function public.record_signin_failure(p_email_hash text)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_locked timestamptz;
begin
  insert into public.signin_failures as f (email_hash, failures, window_start, updated_at)
  values (p_email_hash, 1, now(), now())
  on conflict (email_hash) do update set
    failures = case
      when f.window_start < now() - interval '15 minutes' then 1
      else f.failures + 1
    end,
    window_start = case
      when f.window_start < now() - interval '15 minutes' then now()
      else f.window_start
    end,
    locked_until = case
      when (case
        when f.window_start < now() - interval '15 minutes' then 1
        else f.failures + 1
      end) >= 10 then now() + interval '15 minutes'
      else f.locked_until
    end,
    updated_at = now()
  returning locked_until into v_locked;
  return v_locked;
end;
$$;

revoke all on function public.record_signin_failure(text) from public, anon, authenticated;
grant execute on function public.record_signin_failure(text) to service_role;
