-- Sign-in by text (phone), built switched off (2026-12-23). Run after 20261121000000_social_poll_finder.sql. Safe to run again.
--
-- An account made with a Canadian cell number has no email. Everything that filed consent records under the email's
-- hash now uses contact_hash(): the email's hash when there is an email (exactly as before, so every existing row
-- still matches), else the hash of 'tel:+' and the phone's digits. Nothing is stored in the clear, and the
-- consent_log column keeps its old name (email_hash) so no existing row or code has to change.
--
-- Not changed here on purpose: sponsor_social_counts (social voting) still matches by email only, so a phone-only
-- account is never counted in a sponsor's licensed totals until LEX has looked at that. Counting fewer is the safe side.

create or replace function public.contact_hash(email text, phone text) returns text
language sql immutable set search_path = '' as $$
  select case
    when nullif(trim(email), '') is not null then public.email_hash(email)
    when nullif(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), '') is not null
      then public.email_hash('tel:+' || regexp_replace(phone, '\D', '', 'g'))
  end
$$;

-- Read your own consent records, whether you signed in with an email or a phone (the session names one or the other).
drop policy if exists "consent_log: read own" on public.consent_log;
create policy "consent_log: read own" on public.consent_log for select to authenticated
  using (email_hash = public.contact_hash((select auth.jwt()) ->> 'email', (select auth.jwt()) ->> 'phone'));

-- Sign-up: same checks as before (18+ and terms, or no account), consents filed under the contact hash.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text := m ->> 'region';
  v text := coalesce(nullif(m ->> 'consentVersion', ''), '2026-11-11');
  h text := public.contact_hash(new.email, new.phone);
begin
  if v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then v := '2026-11-11'; end if;
  if coalesce((m ->> 'adult')::boolean, false) is not true or coalesce((m ->> 'terms')::boolean, false) is not true then
    raise exception 'Consensa accounts need the 18+ check and the terms' using errcode = 'check_violation';
  end if;
  if h is null then
    raise exception 'Consensa accounts need an email or a phone' using errcode = 'check_violation';
  end if;
  insert into public.profiles (id, locale, region, topics, adult_confirmed_at)
  values (
    new.id,
    case when m ->> 'locale' = 'fr' then 'fr' else 'en' end,
    case when r in ('BC', 'AB', 'PR', 'ON', 'QC', 'AT') then r else null end,
    coalesce(array(select jsonb_array_elements_text(coalesce(m -> 'topics', '[]'::jsonb)) limit 12), '{}'),
    now()
  );
  insert into public.consent_log (email_hash, kind, version) values (h, 'terms', v);
  if coalesce((m ->> 'dataLicensing')::boolean, false) then insert into public.consent_log (email_hash, kind, version) values (h, 'dataLicensing', v); end if;
  if coalesce((m ->> 'analytics')::boolean, false) then insert into public.consent_log (email_hash, kind, version) values (h, 'analytics', v); end if;
  -- Marketing is email (CASL): a phone-only account can't give it, whatever the form sent.
  if coalesce((m ->> 'marketing')::boolean, false) and nullif(trim(new.email), '') is not null then
    insert into public.consent_log (email_hash, kind, version) values (h, 'marketing', v);
  end if;
  return new;
end;
$$;

-- Deleting an account ends its open consents, for phone accounts too.
create or replace function public.end_consents_on_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  h text := public.contact_hash(old.email, old.phone);
begin
  if h is not null then
    update public.consent_log set withdrawn_at = now()
    where email_hash = h and withdrawn_at is null;
  end if;
  return old;
end;
$$;

-- Accounts that never confirmed (email or phone) and never signed in go after 7 days, with the consents recorded when
-- they were made. Same rules as 20261118001000_purge_unconfirmed_signups.sql, now for phone sign-ups too.
create or replace function public.purge_unconfirmed_signups() returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  removed bigint;
begin
  perform set_config('consensa.unconfirmed_purge', 'on', true);

  with unconfirmed as (
    select u.id, u.created_at, public.contact_hash(u.email, u.phone) as email_hash
    from auth.users u
    where u.last_sign_in_at is null
      and u.created_at < now() - interval '7 days'
      and (
        (nullif(trim(u.email), '') is not null and u.email_confirmed_at is null)
        or (nullif(trim(u.email), '') is null and nullif(u.phone, '') is not null and u.phone_confirmed_at is null)
      )
  ),
  consents as (
    delete from public.consent_log c
    using unconfirmed s
    where c.email_hash = s.email_hash and c.given_at >= s.created_at - interval '5 minutes'
    returning 1
  )
  delete from auth.users u using unconfirmed s where u.id = s.id;
  get diagnostics removed = row_count;

  perform set_config('consensa.unconfirmed_purge', 'off', true);
  return removed;
end;
$$;
revoke execute on function public.purge_unconfirmed_signups() from public, anon, authenticated;
grant execute on function public.purge_unconfirmed_signups() to service_role;
