-- Phase 6: launch hardening.
--   * signup must accept the terms (recorded with a timestamp; enforced here, not only in the form)
--   * a user can ask for their account to be deleted; the admin then deletes it for good
--   * small fixes from the Supabase advisors

alter table public.profiles add column terms_accepted_at timestamptz;
alter table public.profiles add column deletion_requested_at timestamptz;

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if exists (select 1 from private.admin_emails a where a.email = lower(new.email)) then
    insert into public.profiles (id, full_name, country, phone, is_admin)
    values (new.id, coalesce(nullif(trim(meta ->> 'full_name'), ''), 'Nano Admin'), 'EG', null, true);
    return new;
  end if;

  if coalesce((meta ->> 'terms_accepted')::boolean, false) is not true then
    raise exception 'terms not accepted' using errcode = '23514';
  end if;

  -- Constraints on public.profiles reject bad data and abort the signup.
  insert into public.profiles (id, full_name, country, phone, is_buyer, is_seller, terms_accepted_at)
  values (
    new.id,
    trim(meta ->> 'full_name'),
    upper(meta ->> 'country'),
    meta ->> 'phone',
    coalesce((meta ->> 'is_buyer')::boolean, false),
    coalesce((meta ->> 'is_seller')::boolean, false),
    now()
  );
  return new;
end $$;

-- the signed-in user flags their own account; only the admin can delete it
create function public.request_account_deletion() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set deletion_requested_at = coalesce(deletion_requested_at, now())
  where id = (select auth.uid()) and not is_admin;
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end $$;

create function public.cancel_account_deletion() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set deletion_requested_at = null where id = (select auth.uid());
$$;

revoke execute on function public.request_account_deletion(), public.cancel_account_deletion() from public, anon;
grant execute on function public.request_account_deletion(), public.cancel_account_deletion() to authenticated;

-- advisors: index the reviewer foreign key; give the rate-limit log a primary key
create index businesses_reviewed_by on public.businesses (reviewed_by);
alter table private.rate_limit_hits add column id bigint generated always as identity primary key;
