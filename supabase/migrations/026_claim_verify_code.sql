-- Per-claim verification code: winner's WhatsApp confirmation carries this
-- code; host matches it against the claim in the app. A copied old format
-- has the wrong code for the new room, so it cannot be reused to fake a win.
alter table public.prize_claims add column if not exists verify_code text;
create unique index if not exists prize_claims_verify_code_key
  on public.prize_claims(verify_code) where verify_code is not null;
