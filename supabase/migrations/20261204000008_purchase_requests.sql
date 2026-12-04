-- Phase 5: purchase requests, and suspending accounts.
--
-- Purchase requests
--   * only a confirmed buyer, on a listed business that isn't theirs, one OPEN request per business
--   * created through create_purchase_request() only (no direct inserts)
--   * the buyer reads their own; admins read all and change the status
--   * the seller reads them through seller_requests: message, status, buyer COUNTRY — never contact details
--
-- Suspension (admin only, never admins themselves)
--   * profiles.suspended_at; the app also bans the auth user so they can't sign in
--   * their businesses leave every public/buyer view, and they can't write anything

-- ───────────────────────── suspension ─────────────────────────
alter table public.profiles add column suspended_at timestamptz;
alter table public.businesses add column owner_suspended boolean not null default false;

create function private.is_suspended() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.suspended_at is not null from public.profiles p where p.id = (select auth.uid())), false)
$$;

-- a suspended user can't write; the server key (auth.uid() is null) and admins are unaffected
create function private.block_suspended() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and private.is_suspended() then
    raise exception 'account suspended' using errcode = '42501', hint = 'suspended';
  end if;
  return coalesce(new, old);
end $$;

create trigger businesses_block_suspended before insert or update or delete on public.businesses
for each row execute function private.block_suspended();
create trigger financials_block_suspended before insert or update or delete on public.business_financials
for each row execute function private.block_suspended();
create trigger assets_block_suspended before insert or update or delete on public.business_assets
for each row execute function private.block_suspended();
create trigger files_block_suspended before insert or update or delete on public.business_files
for each row execute function private.block_suspended();
create trigger favorites_block_suspended before insert on public.favorites
for each row execute function private.block_suspended();
create trigger profiles_block_suspended before update on public.profiles
for each row when (old.suspended_at is not distinct from new.suspended_at) execute function private.block_suspended();

-- buyers' numbers: a suspended account is not a buyer
create or replace function private.is_buyer() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (p.is_buyer and p.suspended_at is null) or p.is_admin from public.profiles p where p.id = (select auth.uid())), false)
$$;

-- "listed" = approved AND the owner isn't suspended. Everything public goes through this rule.
create or replace function private.is_approved(p_business uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.businesses b where b.id = p_business and b.status = 'approved' and not b.owner_suspended)
$$;

create or replace function private.is_approved_photo_path(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_files f
    join public.businesses b on b.id = f.business_id
    where f.path = p_name and f.kind = 'photo' and b.status = 'approved' and not b.owner_suspended
  )
$$;

create or replace view public.listings with (security_barrier = true) as
select
  b.id, b.title, b.category, b.governorate, b.area, b.description, b.founded_year, b.employees,
  b.asking_price_egp, b.sale_type, b.sale_percentage, b.sale_reason, b.premises_type,
  b.rating, b.rating_reason, b.approved_at,
  (select f.path from public.business_files f
    where f.business_id = b.id and f.kind = 'photo' order by f.created_at, f.id limit 1) as cover_path
from public.businesses b
where b.status = 'approved' and not b.owner_suspended;

create or replace view public.listing_photos with (security_barrier = true) as
select f.business_id, f.path, f.created_at
from public.business_files f
join public.businesses b on b.id = f.business_id
where b.status = 'approved' and not b.owner_suspended and f.kind = 'photo';

create or replace view public.listing_financials with (security_barrier = true) as
select f.business_id, f.year, f.revenue_egp, f.expenses_egp, f.net_profit_egp
from public.business_financials f
join public.businesses b on b.id = f.business_id
where b.status = 'approved' and not b.owner_suspended and (select private.is_buyer());

create or replace view public.listing_assets with (security_barrier = true) as
select a.business_id, a.name, a.description, a.estimated_value_egp, a.position
from public.business_assets a
join public.businesses b on b.id = a.business_id
where b.status = 'approved' and not b.owner_suspended and (select private.is_buyer());

create or replace view public.listing_contacts with (security_barrier = true) as
select b.id, b.address, b.map_url, b.social_links
from public.businesses b
where b.status = 'approved' and not b.owner_suspended
  and ((b.details_visible_to = 'buyers' and (select private.is_buyer())) or (select public.is_admin()));

create function public.admin_set_suspended(p_user uuid, p_suspended boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target public.profiles;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into target from public.profiles where id = p_user for update;
  if not found then raise exception 'no such user' using errcode = 'P0002'; end if;
  if target.is_admin or target.id = (select auth.uid()) then
    raise exception 'admins cannot be suspended' using errcode = '42501', hint = 'is_admin';
  end if;
  update public.profiles set suspended_at = case when p_suspended then coalesce(suspended_at, now()) end where id = p_user;
  update public.businesses set owner_suspended = p_suspended where owner_id = p_user;
end $$;

-- ───────────────────────── purchase requests ─────────────────────────
create table public.purchase_requests (
  id                 uuid primary key default gen_random_uuid(),
  business_id        uuid not null references public.businesses (id) on delete cascade,
  buyer_id           uuid not null references public.profiles (id) on delete cascade,
  message            text not null check (char_length(message) between 20 and 2000),
  contact_method     text not null check (contact_method in ('phone','whatsapp','email')),
  contact_value      text not null check (char_length(contact_value) between 5 and 254),
  status             text not null default 'new' check (status in ('new','contacting','done','cancelled')),
  cancelled_by       text check (cancelled_by in ('buyer','admin')),
  created_at         timestamptz not null default now(),
  status_changed_at  timestamptz not null default now(),
  constraint contact_value_format check (
    case contact_method
      when 'email' then contact_value ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
      else contact_value ~ '^\+[1-9][0-9]{6,14}$'
    end),
  constraint cancelled_has_who check ((status = 'cancelled') = (cancelled_by is not null))
);
create unique index purchase_requests_one_open on public.purchase_requests (buyer_id, business_id)
  where status in ('new','contacting');
create index purchase_requests_business on public.purchase_requests (business_id);
create index purchase_requests_status on public.purchase_requests (status, created_at desc);

alter table public.purchase_requests enable row level security;
revoke all on public.purchase_requests from public, anon, authenticated;
grant select on public.purchase_requests to authenticated;
create policy "requests: buyer reads own, admin reads all" on public.purchase_requests for select to authenticated
using (buyer_id = (select auth.uid()) or (select public.is_admin()));

create function public.create_purchase_request(p_business uuid, p_message text, p_method text, p_value text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  new_id uuid;
begin
  select * into me from public.profiles where id = (select auth.uid());
  if not found or not me.is_buyer or me.suspended_at is not null then
    raise exception 'buyers only' using errcode = '42501', hint = 'not_buyer';
  end if;
  if not private.is_approved(p_business) then
    raise exception 'not listed' using errcode = '42501', hint = 'not_listed';
  end if;
  if exists (select 1 from public.businesses where id = p_business and owner_id = me.id) then
    raise exception 'own business' using errcode = '42501', hint = 'own_business';
  end if;
  if exists (select 1 from public.purchase_requests where buyer_id = me.id and business_id = p_business and status in ('new','contacting')) then
    raise exception 'already open' using errcode = 'P0001', hint = 'already_open';
  end if;
  if (select count(*) from public.purchase_requests where buyer_id = me.id and status in ('new','contacting')) >= 10 then
    raise exception 'too many open' using errcode = 'P0001', hint = 'open_limit';
  end if;

  insert into public.purchase_requests (business_id, buyer_id, message, contact_method, contact_value)
  values (p_business, me.id, trim(p_message), p_method, trim(p_value))
  returning id into new_id;
  return new_id;
end $$;

create function public.cancel_purchase_request(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.purchase_requests
  set status = 'cancelled', cancelled_by = 'buyer', status_changed_at = now()
  where id = p_id and buyer_id = (select auth.uid()) and status in ('new','contacting');
  if not found then raise exception 'not cancellable' using errcode = '42501', hint = 'wrong_status'; end if;
end $$;

create function public.admin_set_request_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_status not in ('new','contacting','done','cancelled') then
    raise exception 'bad status' using errcode = '22023';
  end if;
  update public.purchase_requests
  set status = p_status,
      cancelled_by = case when p_status = 'cancelled' then coalesce(cancelled_by, 'admin') end,
      status_changed_at = now()
  where id = p_id and status <> p_status;
  -- reopening clashes with another open request for the same business: unique index raises 23505
end $$;

-- what a seller sees about requests on their own businesses
create view public.seller_requests with (security_barrier = true) as
select r.id, r.business_id, b.title as business_title, r.message, r.status, r.created_at, r.status_changed_at,
       p.country as buyer_country
from public.purchase_requests r
join public.businesses b on b.id = r.business_id
join public.profiles p on p.id = r.buyer_id
where b.owner_id = (select auth.uid());

revoke all on public.seller_requests from public, anon, authenticated;
grant select on public.seller_requests to authenticated;

revoke execute on function public.create_purchase_request(uuid, text, text, text), public.cancel_purchase_request(uuid),
  public.admin_set_request_status(uuid, text), public.admin_set_suspended(uuid, boolean) from public, anon;
grant execute on function public.create_purchase_request(uuid, text, text, text), public.cancel_purchase_request(uuid),
  public.admin_set_request_status(uuid, text), public.admin_set_suspended(uuid, boolean) to authenticated;
revoke execute on function private.is_suspended(), private.block_suspended() from public;
grant execute on function private.is_suspended() to authenticated, service_role;

-- emails about a request
alter table public.email_log add column request_id uuid references public.purchase_requests (id) on delete set null;
create index email_log_request on public.email_log (request_id);
