-- A call is final once it is made (zack, 2026-12-24: "you shouldn't be able to change your call"). ca-central-1.
-- Run after 20261120001000_social_sweep_withdrawals.sql (it replaces the calls trigger from there). Safe to run again.
--
-- The rule lives here so it holds whatever the app does: no write can change the probability of a saved call. The
-- app's server only inserts calls (a second call on the same question gets the unique-key error and is refused), and
-- this trigger refuses an UPDATE that changes the probability, from any role, the secret key included.
--
-- Unchanged from the trigger it replaces: no write once the question has closed; one write per call every 2 seconds;
-- the restore pass of social_sweep_withdrawals (one exact row, inside one transaction) still gets its write through.
-- Deleting a call stays possible (account deletion, a withdrawn social reply): a deleted call is gone, not changed.
--
-- Social voting (off): its functions update a social call when a newer reply arrives or a reply is withdrawn. With
-- this rule those updates are refused, so they must move to "the first reply stands" before SOCIAL_VOTING is turned on.

create or replace function public.enforce_call_rules()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  closes timestamptz;
  made timestamptz;
begin
  select w.closes_at into closes from public.question_windows w where w.slug = new.slug;
  if closes is not null and now() >= closes and to_regclass('public.call_restore_pass') is not null then
    select p.made_at into made from public.call_restore_pass p
    where p.user_id = new.user_id and p.slug = new.slug
      and p.probability = new.probability and p.source = (to_jsonb(new) ->> 'source')
      and p.txid = pg_current_xact_id() and p.made_at < closes;
    if found then
      if tg_op = 'UPDATE' and new.probability is distinct from old.probability then
        raise exception 'a call is final' using errcode = 'P0001', hint = 'final';
      end if;
      new.updated_at := made;
      if tg_op = 'INSERT' then
        new.created_at := made;
      end if;
      return new;
    end if;
  end if;
  if closes is null or now() >= closes then
    raise exception 'question closed' using errcode = 'P0001', hint = 'closed';
  end if;
  if tg_op = 'UPDATE' and new.probability is distinct from old.probability then
    raise exception 'a call is final' using errcode = 'P0001', hint = 'final';
  end if;
  if tg_op = 'UPDATE' and old.updated_at > now() - interval '2 seconds' then
    raise exception 'too many changes' using errcode = 'P0001', hint = 'rate';
  end if;
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.created_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists calls_enforce_rules on public.calls;
create trigger calls_enforce_rules
  before insert or update on public.calls
  for each row execute function public.enforce_call_rules();
