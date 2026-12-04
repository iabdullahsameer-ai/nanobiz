-- Phase 1: user profiles, roles, and server-side rate limiting.
-- Roles are NEVER taken from the client after signup. is_admin is only granted by
-- scripts/create-admin.mjs (see 20261204000002_admin_allowlist.sql).

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ───────────────────────── profiles ─────────────────────────
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 2 and 100),
  country     char(2) not null check (country ~ '^[A-Z]{2}$'),
  phone       text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  is_buyer    boolean not null default false,
  is_seller   boolean not null default false,
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint seller_must_be_in_egypt check (not is_seller or country = 'EG'),
  constraint has_a_role check (is_buyer or is_seller or is_admin),
  constraint phone_required_for_members check (is_admin or phone is not null)
);

comment on table public.profiles is 'One row per auth user. Roles are fixed at signup; users may only edit full_name and phone.';

-- keep updated_at fresh
create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
for each row execute function private.touch_updated_at();

-- create the profile when an auth user is created
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  is_admin_invite boolean := coalesce((new.raw_app_meta_data ->> 'nano_admin')::boolean, false);
begin
  if is_admin_invite then
    insert into public.profiles (id, full_name, country, phone, is_admin)
    values (new.id, coalesce(nullif(trim(meta ->> 'full_name'), ''), 'Nano Admin'), 'EG', null, true);
    return new;
  end if;

  -- Constraints on public.profiles reject bad data and abort the signup.
  insert into public.profiles (id, full_name, country, phone, is_buyer, is_seller)
  values (
    new.id,
    trim(meta ->> 'full_name'),
    upper(meta ->> 'country'),
    meta ->> 'phone',
    coalesce((meta ->> 'is_buyer')::boolean, false),
    coalesce((meta ->> 'is_seller')::boolean, false)
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function private.handle_new_user();

-- helper used by RLS policies
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select p.is_admin from public.profiles p where p.id = (select auth.uid())),
    false
  )
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- RLS
alter table public.profiles enable row level security;

create policy "profiles: read own or admin"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

create policy "profiles: update own"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- Column privileges: members can change only their name and phone.
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;

-- ───────────────────────── rate limiting ─────────────────────────
-- Keys are SHA-256 hashes built by the app (never raw IPs or emails).
create table private.rate_limit_hits (
  key     text not null,
  hit_at  timestamptz not null default now()
);
create index rate_limit_hits_key_time on private.rate_limit_hits (key, hit_at);

create function public.check_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  recent integer;
begin
  if random() < 0.02 then
    delete from private.rate_limit_hits where hit_at < now() - interval '1 day';
  end if;

  select count(*) into recent
  from private.rate_limit_hits
  where key = p_key and hit_at > now() - make_interval(secs => p_window_seconds);

  if recent >= p_max then
    return false;
  end if;

  insert into private.rate_limit_hits (key) values (p_key);
  return true;
end $$;

revoke execute on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer) to service_role;
