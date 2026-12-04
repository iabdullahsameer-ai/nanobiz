-- Phase 4: what visitors and buyers may see of APPROVED businesses, and buyers' favorites.
-- The base tables stay owner/admin-only. Everyone else reads through these views, which
-- expose only approved rows and only the columns each audience is allowed to see:
--   visitors & everyone : listings, listing_photos          (basics, price, rating, photos)
--   buyers (and admins) : listings_full, listing_financials, listing_assets   (the numbers)
--   per seller's choice : listing_contacts                   (exact address, map, social links)
-- Views run with their owner's rights (they read past RLS), so every view filters itself.

-- ───────────────────────── helpers ─────────────────────────
create function private.is_buyer() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_buyer or p.is_admin from public.profiles p where p.id = (select auth.uid())), false)
$$;

create function private.is_approved(p_business uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.businesses b where b.id = p_business and b.status = 'approved')
$$;

create function private.is_approved_photo_path(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.business_files f
    join public.businesses b on b.id = f.business_id
    where f.path = p_name and f.kind = 'photo' and b.status = 'approved'
  )
$$;

revoke execute on function private.is_buyer(), private.is_approved(uuid), private.is_approved_photo_path(text) from public;
grant execute on function private.is_buyer(), private.is_approved(uuid) to authenticated;
-- storage policies run as the visitor's role, so anon needs this one (and nothing else in private)
grant usage on schema private to anon;
grant execute on function private.is_approved_photo_path(text) to anon, authenticated;

-- ───────────────────────── public views ─────────────────────────
create view public.listings with (security_barrier = true) as
select
  b.id, b.title, b.category, b.governorate, b.area, b.description, b.founded_year, b.employees,
  b.asking_price_egp, b.sale_type, b.sale_percentage, b.sale_reason, b.premises_type,
  b.rating, b.rating_reason, b.approved_at,
  (select f.path from public.business_files f
    where f.business_id = b.id and f.kind = 'photo' order by f.created_at, f.id limit 1) as cover_path
from public.businesses b
where b.status = 'approved';

create view public.listing_photos with (security_barrier = true) as
select f.business_id, f.path, f.created_at
from public.business_files f
join public.businesses b on b.id = f.business_id
where b.status = 'approved' and f.kind = 'photo';

-- ───────────────────────── buyer views ─────────────────────────
-- payback years = asking price ÷ (adjusted annual profit × share on sale)
-- adjusted profit = latest net profit − 12 × replacement-manager salary (if the owner runs it)
create view public.listings_full with (security_barrier = true) as
select
  l.*,
  s.latest_year,
  s.latest_net_profit_egp,
  s.adjusted_profit_egp,
  case when s.adjusted_profit_egp > 0 then
    round(b.asking_price_egp::numeric
          / (s.adjusted_profit_egp * case when b.sale_type = 'partial' then b.sale_percentage / 100 else 1 end), 1)
  end as payback_years,
  b.monthly_rent_egp, b.lease_months_remaining, b.transferred_debts_egp, b.owner_operated, b.manager_salary_egp,
  (select coalesce(sum(a.estimated_value_egp), 0) from public.business_assets a where a.business_id = b.id) as assets_value_egp
from public.listings l
join public.businesses b on b.id = l.id
left join lateral (
  select f.year as latest_year, f.net_profit_egp as latest_net_profit_egp,
         f.net_profit_egp - case when b.owner_operated then coalesce(b.manager_salary_egp, 0) * 12 else 0 end as adjusted_profit_egp
  from public.business_financials f
  where f.business_id = b.id
  order by f.year desc
  limit 1
) s on true
where (select private.is_buyer());

create view public.listing_financials with (security_barrier = true) as
select f.business_id, f.year, f.revenue_egp, f.expenses_egp, f.net_profit_egp
from public.business_financials f
join public.businesses b on b.id = f.business_id
where b.status = 'approved' and (select private.is_buyer());

create view public.listing_assets with (security_barrier = true) as
select a.business_id, a.name, a.description, a.estimated_value_egp, a.position
from public.business_assets a
join public.businesses b on b.id = a.business_id
where b.status = 'approved' and (select private.is_buyer());

-- Exact address & social links: only if the seller chose "registered buyers" (admins always).
create view public.listing_contacts with (security_barrier = true) as
select b.id, b.address, b.map_url, b.social_links
from public.businesses b
where b.status = 'approved'
  and ((b.details_visible_to = 'buyers' and (select private.is_buyer())) or (select public.is_admin()));

-- New objects in public get default grants in Supabase: reset them explicitly.
revoke all on public.listings, public.listing_photos, public.listings_full, public.listing_financials,
  public.listing_assets, public.listing_contacts from public, anon, authenticated;
grant select on public.listings, public.listing_photos to anon, authenticated;
grant select on public.listings_full, public.listing_financials, public.listing_assets, public.listing_contacts to authenticated;

-- ───────────────────────── photos of approved businesses ─────────────────────────
-- Still a private bucket (links are signed and expire); this only lets anyone sign links
-- to photos of approved businesses. Documents are untouched.
create policy "nano photos: anyone reads approved" on storage.objects for select to anon, authenticated
using (bucket_id = 'business-photos' and private.is_approved_photo_path(name));

-- ───────────────────────── favorites ─────────────────────────
create table public.favorites (
  user_id      uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  business_id  uuid not null references public.businesses (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (user_id, business_id)
);
create index favorites_business on public.favorites (business_id);

alter table public.favorites enable row level security;
revoke all on public.favorites from public, anon, authenticated;
grant select, delete on public.favorites to authenticated;
grant insert (business_id) on public.favorites to authenticated;

create policy "favorites: own rows" on public.favorites for select to authenticated
using (user_id = (select auth.uid()));
create policy "favorites: buyers add approved businesses" on public.favorites for insert to authenticated
with check (user_id = (select auth.uid()) and (select private.is_buyer()) and private.is_approved(business_id));
create policy "favorites: remove own" on public.favorites for delete to authenticated
using (user_id = (select auth.uid()));

-- at most 200 favorites each
create function private.check_favorites_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.favorites where user_id = new.user_id) >= 200 then
    raise exception 'favorites limit' using errcode = 'P0001', hint = 'favorites_limit';
  end if;
  return new;
end $$;
create trigger favorites_limit before insert on public.favorites
for each row execute function private.check_favorites_limit();
