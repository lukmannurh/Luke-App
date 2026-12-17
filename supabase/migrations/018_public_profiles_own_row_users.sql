-- 018: tab data now reads browser -> Supabase directly. Tighten users so a
-- client can only read its OWN row (credits/role/email stay private), and
-- expose other users' display identity through a narrow view.

create or replace view public.public_profiles as
  select id, username, avatar_url from public.users;

revoke all on public.public_profiles from anon;
grant select on public.public_profiles to authenticated;

drop policy if exists "authenticated_users_can_view_profiles" on public.users;
create policy "users_can_view_own_profile"
  on public.users for select
  to authenticated
  using (id = auth.uid());
