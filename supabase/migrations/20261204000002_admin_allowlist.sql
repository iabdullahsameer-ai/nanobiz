-- Admin creation: GoTrue writes custom app_metadata after the auth.users insert, so the
-- signup trigger can't see it. Instead the admin script first records the email here
-- (service role only), and the trigger gives that email an admin profile.

create table private.admin_emails (
  email text primary key check (email = lower(email))
);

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

-- The script calls this with the secret key; nobody else can.
create function public.register_admin_email(p_email text) returns void
language sql security definer set search_path = '' as $$
  insert into private.admin_emails (email) values (lower(trim(p_email))) on conflict do nothing;
$$;
revoke execute on function public.register_admin_email(text) from public, anon, authenticated;
grant execute on function public.register_admin_email(text) to service_role;
