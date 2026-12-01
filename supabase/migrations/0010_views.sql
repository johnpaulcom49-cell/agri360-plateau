-- 0010: read models. Government views use security_invoker so the caller's RLS
-- still applies. The public directory exposes only non-sensitive fields.

create or replace view public.public_profile_directory
with (security_barrier = true) as
select id, full_name, role, verification_status, state, lga
from public.profiles
where is_active = true and deleted_at is null;
grant select on public.public_profile_directory to anon, authenticated;

create or replace view public.gov_farm_summary
with (security_invoker = true) as
select state, lga, count(*) as farm_count, coalesce(sum(size_hectares), 0) as total_hectares
from public.farms
where deleted_at is null
group by state, lga;
grant select on public.gov_farm_summary to authenticated;

create or replace view public.gov_harvest_summary
with (security_invoker = true) as
select f.state, f.lga, c.name as crop, date_trunc('month', h.harvest_date) as month,
       count(*) as harvest_count, coalesce(sum(h.quantity), 0) as total_quantity
from public.harvests h
join public.farms f on f.id = h.farm_id
left join public.farm_crops fc on fc.id = h.farm_crop_id
left join public.crops c on c.id = fc.crop_id
group by f.state, f.lga, c.name, date_trunc('month', h.harvest_date);
grant select on public.gov_harvest_summary to authenticated;

create or replace view public.gov_diagnosis_summary
with (security_invoker = true) as
select p.state, p.lga, d.status, count(*) as diagnosis_count
from public.crop_diagnoses d
join public.profiles p on p.id = d.farmer_id
group by p.state, p.lga, d.status;
grant select on public.gov_diagnosis_summary to authenticated;

create or replace view public.gov_storage_summary
with (security_invoker = true) as
select state, lga, count(*) as facilities_count,
       sum(capacity_kg) as capacity_kg, sum(available_kg) as available_kg
from (
  select f.id, f.state, f.lga,
         f.capacity_total * case when f.capacity_unit = 'tonne' then 1000 else 1 end as capacity_kg,
         coalesce((
           select sum(a.capacity_available * case when f.capacity_unit = 'tonne' then 1000 else 1 end)
             from public.storage_availability a
            where a.facility_id = f.id and a.status = 'open'
         ), 0) as available_kg
  from public.storage_facilities f
) s
group by state, lga;
grant select on public.gov_storage_summary to authenticated;

create or replace view public.gov_marketplace_summary
with (security_invoker = true) as
select p.location_lga as lga, p.status, count(*) as product_count,
       coalesce(sum(p.quantity_available), 0) as quantity_available
from public.marketplace_products p
group by p.location_lga, p.status;
grant select on public.gov_marketplace_summary to authenticated;
