-- Phase 3: admin review (approve with a price rating, reject with a reason), seller edits after
-- approval (substantive ones send the business back to review), and a log of every app email.

-- ───────────────────────── rating & review columns ─────────────────────────
alter table public.businesses
  add column rating        text check (rating in ('overpriced','fair','bargain','undervalued')),
  add column rating_reason text check (char_length(rating_reason) between 5 and 300),
  add column approved_at   timestamptz,
  add column reviewed_by   uuid references public.profiles (id) on delete set null,
  add constraint rejection_reason_length check (char_length(rejection_reason) between 10 and 1000),
  add constraint approved_has_rating check (status <> 'approved' or (rating is not null and rating_reason is not null)),
  add constraint rejected_has_reason check (status <> 'rejected' or rejection_reason is not null);

-- ───────────────────────── completeness (shared by submit and post-approval edits) ─────────────────────────
create function private.assert_business_complete(p_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  b public.businesses;
  latest integer;
  years integer;
begin
  select * into b from public.businesses where id = p_id;
  if not found then raise exception 'not found' using errcode = '42501'; end if;

  if b.title is null or b.category is null or b.description is null or b.governorate is null or b.area is null
     or (b.address is null and b.map_url is null) or b.founded_year is null or b.employees is null
     or b.asking_price_egp is null or b.sale_type is null or b.sale_reason is null
     or (b.sale_type = 'partial' and b.sale_percentage is null)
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
       select 1 from public.business_financials f where f.business_id = p_id and f.year = latest - 1) then
    raise exception 'financials' using errcode = 'P0001', hint = 'financial_years';
  end if;

  if (select count(*) from public.business_files where business_id = p_id and kind = 'commercial_register') < 1
     or (select count(*) from public.business_files where business_id = p_id and kind = 'tax_card') < 1
     or (select count(*) from public.business_files where business_id = p_id and kind = 'financials') < 1
     or (select count(*) from public.business_files where business_id = p_id and kind = 'photo') < 3 then
    raise exception 'files' using errcode = 'P0001', hint = 'missing_files';
  end if;
end $$;

create or replace function public.submit_business(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  st text;
begin
  select status into st from public.businesses where id = p_id and owner_id = (select auth.uid()) for update;
  if not found then raise exception 'not found' using errcode = '42501'; end if;
  if st not in ('draft','rejected') then raise exception 'not editable' using errcode = '42501'; end if;
  perform private.assert_business_complete(p_id);
  update public.businesses set status = 'pending_review', submitted_at = now() where id = p_id;
end $$;

-- What a buyer relies on: if any of this changes after approval, Nano reviews it again.
-- Not included (saved directly): title, description, sale reason, employees, photos, social links, visibility.
create function private.substantive_snapshot(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'b', (select jsonb_build_object(
            'category', category, 'governorate', governorate, 'area', area, 'address', address, 'map_url', map_url,
            'founded_year', founded_year, 'asking_price_egp', asking_price_egp, 'sale_type', sale_type,
            'sale_percentage', sale_percentage, 'premises_type', premises_type, 'monthly_rent_egp', monthly_rent_egp,
            'lease_months_remaining', lease_months_remaining, 'transferred_debts_egp', transferred_debts_egp,
            'owner_operated', owner_operated, 'manager_salary_egp', manager_salary_egp)
          from public.businesses where id = p_id),
    'f', coalesce((select jsonb_agg(jsonb_build_array(year, revenue_egp, expenses_egp, net_profit_egp) order by year)
                   from public.business_financials where business_id = p_id), '[]'::jsonb),
    'a', coalesce((select jsonb_agg(jsonb_build_array(name, description, estimated_value_egp) order by position)
                   from public.business_assets where business_id = p_id), '[]'::jsonb))
$$;

-- ───────────────────────── save (drafts, rejected, and approved) ─────────────────────────
-- Returns 'saved', or 'review' when an approved business changed something substantive.
drop function public.save_business(uuid, jsonb, jsonb, jsonb);
create function public.save_business(p_id uuid, p_business jsonb, p_financials jsonb, p_assets jsonb)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  st text;
  before jsonb;
begin
  select status into st from public.businesses
  where id = p_id and owner_id = (select auth.uid()) for update;
  if not found or st not in ('draft','rejected','approved') then
    raise exception 'business not editable' using errcode = '42501';
  end if;
  if st = 'approved' then before := private.substantive_snapshot(p_id); end if;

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

  delete from public.business_financials where business_id = p_id;
  insert into public.business_financials (business_id, year, revenue_egp, expenses_egp, net_profit_egp)
  select p_id, (f ->> 'year')::integer, (f ->> 'revenue_egp')::bigint, (f ->> 'expenses_egp')::bigint,
         (f ->> 'net_profit_egp')::bigint
  from jsonb_array_elements(coalesce(p_financials, '[]'::jsonb)) as f;

  delete from public.business_assets where business_id = p_id;
  insert into public.business_assets (business_id, name, description, estimated_value_egp, position)
  select p_id, a.value ->> 'name', a.value ->> 'description', (a.value ->> 'estimated_value_egp')::bigint, a.ord::integer
  from jsonb_array_elements(coalesce(p_assets, '[]'::jsonb)) with ordinality as a(value, ord);

  if st = 'approved' then
    -- a published business can never be saved incomplete
    perform private.assert_business_complete(p_id);
    if private.substantive_snapshot(p_id) is distinct from before then
      update public.businesses set status = 'pending_review', submitted_at = now() where id = p_id;
      return 'review';
    end if;
  end if;
  return 'saved';
end $$;

revoke execute on function public.save_business(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_business(uuid, jsonb, jsonb, jsonb) to authenticated;

-- ───────────────────────── files after approval ─────────────────────────
create function private.can_manage_files(p_business uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.businesses b
    where b.id = p_business and b.owner_id = (select auth.uid()) and b.status in ('draft','rejected','approved')
  )
$$;

create function private.can_manage_files_path(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.businesses b
    where b.id::text = (storage.foldername(p_name))[1]
      and b.owner_id = (select auth.uid()) and b.status in ('draft','rejected','approved')
  )
$$;

revoke execute on function private.can_manage_files(uuid), private.can_manage_files_path(text),
  private.assert_business_complete(uuid), private.substantive_snapshot(uuid) from public, anon;
grant execute on function private.can_manage_files(uuid), private.can_manage_files_path(text) to authenticated;

drop policy "files: owner deletes while editable" on public.business_files;
create policy "files: owner deletes while editable" on public.business_files for delete to authenticated
using ((select private.can_manage_files(business_id)));

drop policy "nano files: owner uploads while editable" on storage.objects;
create policy "nano files: owner uploads while editable" on storage.objects for insert to authenticated
with check (bucket_id in ('business-docs','business-photos') and private.can_manage_files_path(name));

drop policy "nano files: owner deletes while editable" on storage.objects;
create policy "nano files: owner deletes while editable" on storage.objects for delete to authenticated
using (bucket_id in ('business-docs','business-photos') and private.can_manage_files_path(name));

-- On an approved business: documents changing sends it back to review, photos don't,
-- and no kind may drop below its minimum (upload the replacement first).
create function private.on_business_file_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r public.business_files;
  st text;
  remaining integer;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  select status into st from public.businesses where id = r.business_id for update;
  if st is distinct from 'approved' then return null; end if;

  if tg_op = 'DELETE' then
    select count(*) into remaining from public.business_files where business_id = r.business_id and kind = r.kind;
    if remaining < (case when r.kind = 'photo' then 3 else 1 end) then
      raise exception 'minimum files' using errcode = 'P0001', hint = 'min_files';
    end if;
  end if;

  if r.kind <> 'photo' then
    update public.businesses set status = 'pending_review', submitted_at = now() where id = r.business_id;
  end if;
  return null;
end $$;

create trigger business_files_after_change after insert or delete on public.business_files
for each row execute function private.on_business_file_change();

-- ───────────────────────── admin decisions ─────────────────────────
create function public.admin_approve_business(p_id uuid, p_rating text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  update public.businesses set
    status = 'approved', rating = p_rating, rating_reason = btrim(p_reason), rejection_reason = null,
    reviewed_at = now(), approved_at = now(), reviewed_by = (select auth.uid())
  where id = p_id and status = 'pending_review';
  if not found then raise exception 'not pending review' using errcode = 'P0001', hint = 'wrong_status'; end if;
end $$;

-- Rejecting also works on a published business (it disappears until fixed and re-approved).
create function public.admin_reject_business(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  update public.businesses set
    status = 'rejected', rejection_reason = btrim(p_reason), reviewed_at = now(), reviewed_by = (select auth.uid())
  where id = p_id and status in ('pending_review','approved');
  if not found then raise exception 'cannot reject' using errcode = 'P0001', hint = 'wrong_status'; end if;
end $$;

create function public.admin_update_rating(p_id uuid, p_rating text, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  update public.businesses set rating = p_rating, rating_reason = btrim(p_reason), reviewed_by = (select auth.uid())
  where id = p_id and status = 'approved';
  if not found then raise exception 'not approved' using errcode = 'P0001', hint = 'wrong_status'; end if;
end $$;

revoke execute on function public.admin_approve_business(uuid, text, text), public.admin_reject_business(uuid, text),
  public.admin_update_rating(uuid, text, text) from public, anon;
grant execute on function public.admin_approve_business(uuid, text, text), public.admin_reject_business(uuid, text),
  public.admin_update_rating(uuid, text, text) to authenticated;

-- ───────────────────────── email log ─────────────────────────
-- Written only by the server (service role). Admins can read it; nobody else can.
create table public.email_log (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (char_length(kind) between 1 and 50),
  to_email     text not null,
  subject      text not null,
  html         text not null,
  text_body    text not null,
  reply_to     text,
  business_id  uuid references public.businesses (id) on delete set null,
  status       text not null default 'pending' check (status in ('pending','sent','failed')),
  attempts     integer not null default 0,
  last_error   text,
  provider_id  text,
  created_at   timestamptz not null default now(),
  sent_at      timestamptz
);
create index email_log_status on public.email_log (status, created_at desc);
create index email_log_business on public.email_log (business_id);

alter table public.email_log enable row level security;
revoke all on public.email_log from public, anon, authenticated;
grant select on public.email_log to authenticated;
create policy "email log: admins read" on public.email_log for select to authenticated
using ((select public.is_admin()));
