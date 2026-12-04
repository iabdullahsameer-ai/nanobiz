-- Phase 2: seller businesses, financial years, assets, files, private storage.
-- Visibility to buyers/visitors is added in phase 4; for now only the owner and admin can read.

-- ───────────────────────── reference values ─────────────────────────
create function private.valid_category(c text) returns boolean
language sql immutable set search_path = '' as $$
  select c in ('cafe_restaurant','pharmacy','grocery','clothing','electronics','salon_gym',
               'education','clinic_lab','services_company','factory_workshop','online_tech','other')
$$;

-- The 27 Egyptian governorates
create function private.valid_governorate(g text) returns boolean
language sql immutable set search_path = '' as $$
  select g in ('cairo','giza','alexandria','qalyubia','sharqia','dakahlia','beheira','kafr_el_sheikh',
               'gharbia','monufia','damietta','port_said','ismailia','suez','north_sinai','south_sinai',
               'red_sea','matrouh','faiyum','beni_suef','minya','asyut','sohag','qena','luxor','aswan','new_valley')
$$;

-- ───────────────────────── businesses ─────────────────────────
create table public.businesses (
  id                      uuid primary key default gen_random_uuid(),
  owner_id                uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  status                  text not null default 'draft'
                          check (status in ('draft','pending_review','approved','rejected')),

  -- basics
  title                   text check (char_length(title) between 3 and 120),
  category                text check (category is null or private.valid_category(category)),
  description             text check (char_length(description) <= 5000),
  governorate             text check (governorate is null or private.valid_governorate(governorate)),
  area                    text check (char_length(area) <= 120),
  address                 text check (char_length(address) <= 300),
  map_url                 text check (map_url is null or (map_url ~ '^https://' and char_length(map_url) <= 500)),
  founded_year            integer check (founded_year between 1900 and 2100),
  employees               integer check (employees between 0 and 100000),

  -- offer
  asking_price_egp        bigint check (asking_price_egp between 1 and 1000000000000),
  sale_type               text check (sale_type in ('full','partial')),
  sale_percentage         numeric(5,2) check (sale_percentage > 0 and sale_percentage < 100),
  sale_reason             text check (char_length(sale_reason) <= 2000),

  -- operations
  premises_type           text check (premises_type in ('rented','owned','none')),
  monthly_rent_egp        bigint check (monthly_rent_egp between 0 and 100000000000),
  lease_months_remaining  integer check (lease_months_remaining between 0 and 1200),
  transferred_debts_egp   bigint check (transferred_debts_egp between 0 and 1000000000000),
  owner_operated          boolean,
  manager_salary_egp      bigint check (manager_salary_egp between 0 and 10000000000),

  -- links & privacy
  social_links            text[] not null default '{}'
                          check (cardinality(social_links) <= 10),
  details_visible_to      text not null default 'admin' check (details_visible_to in ('buyers','admin')),

  -- review (written by admin only, phase 3)
  rejection_reason        text,
  submitted_at            timestamptz,
  reviewed_at             timestamptz,

  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  constraint partial_needs_percentage check (sale_type is distinct from 'partial' or sale_percentage is not null)
);

create index businesses_owner on public.businesses (owner_id);
create index businesses_status on public.businesses (status);

create trigger businesses_touch before update on public.businesses
for each row execute function private.touch_updated_at();

-- sellers only, max 5 businesses each
create function private.check_business_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles p where p.id = new.owner_id and p.is_seller and p.country = 'EG') then
    raise exception 'only sellers in Egypt can add businesses' using errcode = '42501';
  end if;
  if (select count(*) from public.businesses b where b.owner_id = new.owner_id) >= 5 then
    raise exception 'business limit reached' using errcode = 'P0001', hint = 'limit_reached';
  end if;
  new.status := 'draft';
  return new;
end $$;

create trigger businesses_before_insert before insert on public.businesses
for each row execute function private.check_business_insert();

-- ───────────────────────── financial years ─────────────────────────
create table public.business_financials (
  business_id   uuid not null references public.businesses (id) on delete cascade,
  year          integer not null check (year between 1990 and 2100),
  revenue_egp   bigint not null check (revenue_egp between 0 and 1000000000000),
  expenses_egp  bigint not null check (expenses_egp between 0 and 1000000000000),
  net_profit_egp bigint not null check (net_profit_egp between -1000000000000 and 1000000000000),
  primary key (business_id, year)
);

-- ───────────────────────── assets for sale ─────────────────────────
create table public.business_assets (
  id                   uuid primary key default gen_random_uuid(),
  business_id          uuid not null references public.businesses (id) on delete cascade,
  name                 text not null check (char_length(name) between 1 and 120),
  description          text check (char_length(description) <= 500),
  estimated_value_egp  bigint not null check (estimated_value_egp between 0 and 1000000000000),
  position             integer not null default 0
);
create index business_assets_business on public.business_assets (business_id);

-- ───────────────────────── files ─────────────────────────
create table public.business_files (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses (id) on delete cascade,
  kind          text not null check (kind in ('commercial_register','tax_card','financials','photo')),
  bucket        text not null check (bucket in ('business-docs','business-photos')),
  path          text not null unique,
  original_name text check (char_length(original_name) <= 200),
  mime_type     text not null,
  size_bytes    integer not null check (size_bytes > 0),
  created_at    timestamptz not null default now(),
  constraint kind_matches_bucket check ((kind = 'photo') = (bucket = 'business-photos'))
);
create index business_files_business on public.business_files (business_id);

-- ───────────────────────── helpers ─────────────────────────
-- true when the signed-in user owns the business and may still edit it
create function private.can_edit_business(p_business uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.businesses b
    where b.id = p_business and b.owner_id = (select auth.uid()) and b.status in ('draft','rejected')
  )
$$;

create function private.owns_business(p_business uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.businesses b where b.id = p_business and b.owner_id = (select auth.uid()))
$$;

-- Storage paths: the first folder must be a business id; anything else is simply denied.
create function private.can_edit_business_path(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.businesses b
    where b.id::text = (storage.foldername(p_name))[1]
      and b.owner_id = (select auth.uid()) and b.status in ('draft','rejected')
  )
$$;

create function private.owns_business_path(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.businesses b
    where b.id::text = (storage.foldername(p_name))[1] and b.owner_id = (select auth.uid())
  )
$$;

-- private.* is not exposed through the API (only public/graphql are); these grants let
-- policies and constraints evaluate for signed-in users. Visitors get nothing.
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- ───────────────────────── RLS ─────────────────────────
alter table public.businesses enable row level security;
alter table public.business_financials enable row level security;
alter table public.business_assets enable row level security;
alter table public.business_files enable row level security;

revoke all on public.businesses, public.business_financials, public.business_assets, public.business_files
  from public, anon, authenticated;

-- businesses
create policy "businesses: owner or admin reads" on public.businesses for select to authenticated
using (owner_id = (select auth.uid()) or (select public.is_admin()));

create policy "businesses: seller creates own" on public.businesses for insert to authenticated
with check (owner_id = (select auth.uid()));

create policy "businesses: owner edits while editable" on public.businesses for update to authenticated
using (owner_id = (select auth.uid()) and status in ('draft','rejected'))
with check (owner_id = (select auth.uid()));

create policy "businesses: owner deletes drafts" on public.businesses for delete to authenticated
using (owner_id = (select auth.uid()) and status = 'draft');

grant select, delete on public.businesses to authenticated;
grant insert (title) on public.businesses to authenticated;
grant update (title, category, description, governorate, area, address, map_url, founded_year, employees,
              asking_price_egp, sale_type, sale_percentage, sale_reason, premises_type, monthly_rent_egp,
              lease_months_remaining, transferred_debts_egp, owner_operated, manager_salary_egp,
              social_links, details_visible_to)
  on public.businesses to authenticated;

-- financials & assets: readable by owner/admin, writable by owner while editable
create policy "financials: owner or admin reads" on public.business_financials for select to authenticated
using ((select private.owns_business(business_id)) or (select public.is_admin()));
create policy "financials: owner writes while editable" on public.business_financials for all to authenticated
using ((select private.can_edit_business(business_id)))
with check ((select private.can_edit_business(business_id)));
grant select, insert, update, delete on public.business_financials to authenticated;

create policy "assets: owner or admin reads" on public.business_assets for select to authenticated
using ((select private.owns_business(business_id)) or (select public.is_admin()));
create policy "assets: owner writes while editable" on public.business_assets for all to authenticated
using ((select private.can_edit_business(business_id)))
with check ((select private.can_edit_business(business_id)));
grant select, insert, update, delete on public.business_assets to authenticated;

-- files: rows are written by the server after it checks the stored object; owners may only read/delete
create policy "files: owner or admin reads" on public.business_files for select to authenticated
using ((select private.owns_business(business_id)) or (select public.is_admin()));
create policy "files: owner deletes while editable" on public.business_files for delete to authenticated
using ((select private.can_edit_business(business_id)));
grant select, delete on public.business_files to authenticated;

-- ───────────────────────── save draft (one transaction, RLS applies) ─────────────────────────
create function public.save_business(p_id uuid, p_business jsonb, p_financials jsonb, p_assets jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  changed integer;
begin
  update public.businesses set
    title                  = p_business ->> 'title',
    category               = p_business ->> 'category',
    description            = p_business ->> 'description',
    governorate            = p_business ->> 'governorate',
    area                   = p_business ->> 'area',
    address                = p_business ->> 'address',
    map_url                = p_business ->> 'map_url',
    founded_year           = (p_business ->> 'founded_year')::integer,
    employees              = (p_business ->> 'employees')::integer,
    asking_price_egp       = (p_business ->> 'asking_price_egp')::bigint,
    sale_type              = p_business ->> 'sale_type',
    sale_percentage        = (p_business ->> 'sale_percentage')::numeric,
    sale_reason            = p_business ->> 'sale_reason',
    premises_type          = p_business ->> 'premises_type',
    monthly_rent_egp       = (p_business ->> 'monthly_rent_egp')::bigint,
    lease_months_remaining = (p_business ->> 'lease_months_remaining')::integer,
    transferred_debts_egp  = (p_business ->> 'transferred_debts_egp')::bigint,
    owner_operated         = (p_business ->> 'owner_operated')::boolean,
    manager_salary_egp     = (p_business ->> 'manager_salary_egp')::bigint,
    social_links           = coalesce(array(select jsonb_array_elements_text(p_business -> 'social_links')), '{}'),
    details_visible_to     = coalesce(p_business ->> 'details_visible_to', 'admin')
  where id = p_id;

  get diagnostics changed = row_count;
  if changed = 0 then
    raise exception 'business not editable' using errcode = '42501';
  end if;

  delete from public.business_financials where business_id = p_id;
  insert into public.business_financials (business_id, year, revenue_egp, expenses_egp, net_profit_egp)
  select p_id, f.year, f.revenue_egp, f.expenses_egp, f.net_profit_egp
  from jsonb_to_recordset(coalesce(p_financials, '[]'::jsonb))
       as f(year integer, revenue_egp bigint, expenses_egp bigint, net_profit_egp bigint);

  delete from public.business_assets where business_id = p_id;
  insert into public.business_assets (business_id, name, description, estimated_value_egp, position)
  select p_id, a.name, a.description, a.estimated_value_egp, a.ord::integer
  from jsonb_to_recordset(coalesce(p_assets, '[]'::jsonb))
       with ordinality as a(name text, description text, estimated_value_egp bigint, ord bigint);
end $$;

revoke execute on function public.save_business(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_business(uuid, jsonb, jsonb, jsonb) to authenticated;

-- ───────────────────────── submit / withdraw ─────────────────────────
-- Server-side completeness check; the only way a business reaches review.
create function public.submit_business(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.businesses;
  latest integer;
  years integer;
begin
  select * into b from public.businesses where id = p_id and owner_id = (select auth.uid()) for update;
  if not found then raise exception 'not found' using errcode = '42501'; end if;
  if b.status not in ('draft','rejected') then raise exception 'not editable' using errcode = '42501'; end if;

  if b.title is null or b.category is null or b.description is null or b.governorate is null or b.area is null
     or (b.address is null and b.map_url is null) or b.founded_year is null or b.employees is null
     or b.asking_price_egp is null or b.sale_type is null or b.sale_reason is null
     or b.premises_type is null or b.transferred_debts_egp is null or b.owner_operated is null
     or (b.premises_type = 'rented' and (b.monthly_rent_egp is null or b.lease_months_remaining is null))
     or (b.owner_operated and b.manager_salary_egp is null) then
    raise exception 'incomplete' using errcode = 'P0001', hint = 'incomplete_fields';
  end if;

  if b.founded_year > extract(year from now())::integer - 2 then
    raise exception 'too young' using errcode = 'P0001', hint = 'too_young';
  end if;

  select max(year), count(*) into latest, years from public.business_financials
  where business_id = p_id and year >= extract(year from now())::integer - 3;
  if years < 2 or not exists (
       select 1 from public.business_financials f
       where f.business_id = p_id and f.year = latest - 1) then
    raise exception 'financials' using errcode = 'P0001', hint = 'financial_years';
  end if;

  if (select count(*) from public.business_files where business_id = p_id and kind = 'commercial_register') < 1
     or (select count(*) from public.business_files where business_id = p_id and kind = 'tax_card') < 1
     or (select count(*) from public.business_files where business_id = p_id and kind = 'financials') < 1
     or (select count(*) from public.business_files where business_id = p_id and kind = 'photo') < 3 then
    raise exception 'files' using errcode = 'P0001', hint = 'missing_files';
  end if;

  update public.businesses
  set status = 'pending_review', submitted_at = now()
  where id = p_id;
end $$;

create function public.withdraw_business(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.businesses set status = 'draft'
  where id = p_id and owner_id = (select auth.uid()) and status = 'pending_review';
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
end $$;

revoke execute on function public.submit_business(uuid) from public, anon;
revoke execute on function public.withdraw_business(uuid) from public, anon;
grant execute on function public.submit_business(uuid) to authenticated;
grant execute on function public.withdraw_business(uuid) to authenticated;

-- ───────────────────────── storage ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('business-docs', 'business-docs', false, 10485760, array['application/pdf','image/jpeg','image/png']),
  ('business-photos', 'business-photos', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Object paths are "<business_id>/<random>.<ext>"
create policy "nano files: owner uploads while editable" on storage.objects for insert to authenticated
with check (bucket_id in ('business-docs','business-photos') and private.can_edit_business_path(name));

create policy "nano files: owner or admin reads" on storage.objects for select to authenticated
using (bucket_id in ('business-docs','business-photos')
       and (private.owns_business_path(name) or (select public.is_admin())));

create policy "nano files: owner deletes while editable" on storage.objects for delete to authenticated
using (bucket_id in ('business-docs','business-photos') and private.can_edit_business_path(name));
