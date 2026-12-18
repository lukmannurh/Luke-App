-- 021: host_id, share_code, and host_device_hash are host-only signals.
-- Round-2 audit: any signed-in user could GET /rest/v1/rooms?select=*
-- and read every room's host_id and share_code, reconstructing links to
-- rooms that were never shared with them. Clients now read the
-- column-limited public_rooms view (migration 020); server code that
-- needs these columns uses the service role and strips them for
-- non-hosts. Apply only after the public_rooms client code is deployed.
-- Note: a column-level REVOKE does not subtract from a table-level
-- grant in Postgres, so revoke the table grant and re-grant only the
-- safe columns. (This also finally closes host_device_hash, whose
-- column revoke in 019 was ineffective for the same reason.)
revoke select on public.rooms from anon, authenticated;
grant select (
  id, title, description, min_number, max_number, deadline,
  total_winners, prize_pool, state, created_at, drawing_algorithm,
  drawing_participant_count, drawing_started_at, drawing_completed_at
) on public.rooms to authenticated;
