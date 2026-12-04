-- Fix: WITH ORDINALITY can't be combined with a column definition list.
create or replace function public.save_business(p_id uuid, p_business jsonb, p_financials jsonb, p_assets jsonb)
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
  select p_id, (f ->> 'year')::integer, (f ->> 'revenue_egp')::bigint, (f ->> 'expenses_egp')::bigint,
         (f ->> 'net_profit_egp')::bigint
  from jsonb_array_elements(coalesce(p_financials, '[]'::jsonb)) as f;

  delete from public.business_assets where business_id = p_id;
  insert into public.business_assets (business_id, name, description, estimated_value_egp, position)
  select p_id, a.value ->> 'name', a.value ->> 'description', (a.value ->> 'estimated_value_egp')::bigint, a.ord::integer
  from jsonb_array_elements(coalesce(p_assets, '[]'::jsonb)) with ordinality as a(value, ord);
end $$;
