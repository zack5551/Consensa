-- Shared rate limits (AEGIS, 2026-12-23). Run after 20261223000000_phone_sign_in.sql. Safe to run again.
--
-- The limits on texts, sign-up, sign-in codes and calls used to live only in each server's memory, so a restart (or
-- a second server) started them from zero. This keeps one counter per limit, key and time window in the database,
-- which every server shares and a restart doesn't reset. The site still keeps its in-memory limits as a first line,
-- and works the same as before if this migration hasn't been run yet.
--
-- Keys are SHA-256 hashes made by the server (of a hashed phone number, a user id or an IP address), never the
-- number, address or id itself. Rows are only counts, and windows that started more than eight days ago are cleared as new hits arrive (the longest window is seven days).
-- Only the server's secret key can use it: the browser can't read, write or call any of it.

create table if not exists public.rate_limit_hits (
  bucket text not null check (bucket ~ '^[a-z0-9:_-]{1,40}$'),
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null,
  hits integer not null default 1 check (hits > 0),
  primary key (bucket, key_hash, window_start)
);

create index if not exists rate_limit_hits_window_start on public.rate_limit_hits (window_start);

alter table public.rate_limit_hits enable row level security;
-- No policies on purpose: nobody but the service role (which skips row-level security) can touch a row.
revoke all on public.rate_limit_hits from public, anon, authenticated;

-- Counts one hit and says whether it is within the limit. One statement, so two servers hitting the same key at the
-- same moment both count (no lost updates). Windows are fixed and line up on the clock (a one-day window is a UTC day).
create or replace function public.rate_limit_hit(p_bucket text, p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  w timestamptz;
  n integer;
begin
  if p_limit < 1 or p_window_seconds < 1 or p_window_seconds > 7 * 86400 then
    raise exception 'bad rate limit' using errcode = 'invalid_parameter_value';
  end if;
  w := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limit_hits as r (bucket, key_hash, window_start, hits)
  values (p_bucket, p_key, w, 1)
  on conflict (bucket, key_hash, window_start) do update set hits = least(r.hits, 1000000) + 1
  returning hits into n;
  -- Housekeeping, about one call in a hundred: drop windows that started more than eight days ago.
  if random() < 0.01 then
    delete from public.rate_limit_hits where window_start < now() - interval '8 days';
  end if;
  return n <= p_limit;
end;
$$;

revoke execute on function public.rate_limit_hit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, text, integer, integer) to service_role;
