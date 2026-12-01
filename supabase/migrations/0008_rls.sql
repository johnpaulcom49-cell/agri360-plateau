-- 0008: Row Level Security. Every table is enabled. Backend RBAC is a second,
-- independent barrier; these policies assume the caller is an authenticated
-- Supabase user (anon is only granted read access to reference/public data).

create or replace function public.owns_farm(p_farm_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.farms where id = p_farm_id and owner_id = auth.uid());
$$;

create or replace function public.owns_product(p_product_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.marketplace_products where id = p_product_id and farmer_id = auth.uid());
$$;

create or replace function public.manages_facility(p_facility_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.storage_facilities where id = p_facility_id and manager_id = auth.uid());
$$;

create or replace function public.owns_provider(p_provider_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.logistics_providers where id = p_provider_id and profile_id = auth.uid());
$$;

create or replace function public.participates_in_order(p_order_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.orders
                 where id = p_order_id and (buyer_id = auth.uid() or farmer_id = auth.uid()));
$$;

create or replace function public.can_view_diagnosis(p_diagnosis_id uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select public.current_role() = 'government_admin'
      or exists (select 1 from public.crop_diagnoses where id = p_diagnosis_id and farmer_id = auth.uid())
      or exists (
        select 1 from public.expert_cases c
        join public.expert_profiles e on e.id = c.expert_id
        where c.diagnosis_id = p_diagnosis_id and e.profile_id = auth.uid()
      );
$$;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.crops, public.marketplace_categories to anon;

-- Privileged columns and tables cannot be written with a user JWT.
revoke insert, delete, update on public.profiles from authenticated;
grant update (full_name, phone_e164, avatar_path, state, lga, onboarding_completed, updated_at)
  on public.profiles to authenticated;
revoke update on public.expert_profiles from authenticated;
grant update (specialization, years_experience, credentials, service_lgas, availability_status, updated_at)
  on public.expert_profiles to authenticated;
revoke all on public.platform_activity_logs from anon, authenticated;
grant select, insert on public.platform_activity_logs to authenticated;
revoke update, delete on public.platform_activity_logs from authenticated;

do $$
declare t text;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- profiles -------------------------------------------------------------------
drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles
  for select to authenticated using (id = auth.uid());
drop policy if exists profiles_select_gov on public.profiles;
create policy profiles_select_gov on public.profiles
  for select to authenticated using (public.current_role() = 'government_admin');
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- expert_profiles ------------------------------------------------------------
drop policy if exists expert_profiles_read on public.expert_profiles;
create policy expert_profiles_read on public.expert_profiles
  for select to authenticated
  using (is_approved or profile_id = auth.uid() or public.current_role() = 'government_admin');
drop policy if exists expert_profiles_insert_self on public.expert_profiles;
create policy expert_profiles_insert_self on public.expert_profiles
  for insert to authenticated
  with check (profile_id = auth.uid() and is_approved = false
              and approved_by is null and approved_at is null);
drop policy if exists expert_profiles_gov_update on public.expert_profiles;
create policy expert_profiles_gov_update on public.expert_profiles
  for update to authenticated
  using (public.current_role() = 'government_admin');

-- verification_requests ------------------------------------------------------
drop policy if exists verification_select on public.verification_requests;
create policy verification_select on public.verification_requests
  for select to authenticated
  using (user_id = auth.uid() or public.current_role() = 'government_admin');
drop policy if exists verification_insert on public.verification_requests;
create policy verification_insert on public.verification_requests
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');
drop policy if exists verification_gov_update on public.verification_requests;
create policy verification_gov_update on public.verification_requests
  for update to authenticated using (public.current_role() = 'government_admin');

-- reference data -------------------------------------------------------------
drop policy if exists crops_read on public.crops;
create policy crops_read on public.crops for select to anon, authenticated using (is_active = true);
drop policy if exists crops_admin_write on public.crops;
create policy crops_admin_write on public.crops for all to authenticated
  using (public.current_role() = 'government_admin' or public.is_approved_expert())
  with check (public.current_role() = 'government_admin' or public.is_approved_expert());
drop policy if exists categories_read on public.marketplace_categories;
create policy categories_read on public.marketplace_categories
  for select to anon, authenticated using (is_active = true);
drop policy if exists categories_admin_write on public.marketplace_categories;
create policy categories_admin_write on public.marketplace_categories for all to authenticated
  using (public.current_role() = 'government_admin')
  with check (public.current_role() = 'government_admin');

-- farms / crops / harvests ---------------------------------------------------
drop policy if exists farms_select on public.farms;
create policy farms_select on public.farms for select to authenticated
  using (owner_id = auth.uid() or public.current_role() = 'government_admin');
drop policy if exists farms_insert on public.farms;
create policy farms_insert on public.farms for insert to authenticated
  with check (owner_id = auth.uid() and public.current_role() = 'farmer');
drop policy if exists farms_update on public.farms;
create policy farms_update on public.farms for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists farms_delete on public.farms;
create policy farms_delete on public.farms for delete to authenticated
  using (owner_id = auth.uid());

drop policy if exists farm_locations_all on public.farm_locations;
create policy farm_locations_all on public.farm_locations for all to authenticated
  using (public.owns_farm(farm_id) or public.current_role() = 'government_admin')
  with check (public.owns_farm(farm_id) or public.current_role() = 'government_admin');

drop policy if exists farm_crops_all on public.farm_crops;
create policy farm_crops_all on public.farm_crops for all to authenticated
  using (public.owns_farm(farm_id) or public.current_role() = 'government_admin')
  with check (public.owns_farm(farm_id) or public.current_role() = 'government_admin');

drop policy if exists harvests_all on public.harvests;
create policy harvests_all on public.harvests for all to authenticated
  using (public.owns_farm(farm_id) or public.current_role() = 'government_admin')
  with check (public.owns_farm(farm_id) or public.current_role() = 'government_admin');

drop policy if exists harvest_risk_all on public.harvest_risk_assessments;
create policy harvest_risk_all on public.harvest_risk_assessments for all to authenticated
  using (
    public.owns_farm((select farm_id from public.harvests where id = harvest_id))
    or public.current_role() = 'government_admin'
    or (source = 'expert' and public.is_approved_expert())
  )
  with check (
    public.owns_farm((select farm_id from public.harvests where id = harvest_id))
    or public.current_role() = 'government_admin'
    or (source = 'expert' and public.is_approved_expert())
  );

-- diagnosis and expert cases -------------------------------------------------
drop policy if exists diagnoses_select on public.crop_diagnoses;
create policy diagnoses_select on public.crop_diagnoses for select to authenticated
  using (public.can_view_diagnosis(id));
drop policy if exists diagnoses_insert on public.crop_diagnoses;
create policy diagnoses_insert on public.crop_diagnoses for insert to authenticated
  with check (farmer_id = auth.uid() and public.current_role() = 'farmer'
              and is_lab_confirmed = false);
drop policy if exists diagnoses_update on public.crop_diagnoses;
create policy diagnoses_update on public.crop_diagnoses for update to authenticated
  using (farmer_id = auth.uid() or public.current_role() = 'government_admin')
  with check (farmer_id = auth.uid() or public.current_role() = 'government_admin');

drop policy if exists diagnosis_images_select on public.diagnosis_images;
create policy diagnosis_images_select on public.diagnosis_images for select to authenticated
  using (public.can_view_diagnosis(diagnosis_id));
drop policy if exists diagnosis_images_insert on public.diagnosis_images;
create policy diagnosis_images_insert on public.diagnosis_images for insert to authenticated
  with check (uploaded_by = auth.uid()
              and exists (select 1 from public.crop_diagnoses
                          where id = diagnosis_id and farmer_id = auth.uid()));

drop policy if exists expert_cases_select on public.expert_cases;
create policy expert_cases_select on public.expert_cases for select to authenticated
  using (
    public.current_role() = 'government_admin'
    or exists (select 1 from public.expert_profiles
               where id = expert_id and profile_id = auth.uid())
    or exists (select 1 from public.crop_diagnoses
               where id = diagnosis_id and farmer_id = auth.uid())
  );
drop policy if exists expert_cases_insert on public.expert_cases;
create policy expert_cases_insert on public.expert_cases for insert to authenticated
  with check (public.current_role() = 'government_admin');
drop policy if exists expert_cases_update on public.expert_cases;
create policy expert_cases_update on public.expert_cases for update to authenticated
  using (exists (select 1 from public.expert_profiles
                 where id = expert_id and profile_id = auth.uid()))
  with check (exists (select 1 from public.expert_profiles
                      where id = expert_id and profile_id = auth.uid()));

-- marketplace ----------------------------------------------------------------
drop policy if exists products_select on public.marketplace_products;
create policy products_select on public.marketplace_products for select to anon, authenticated
  using (status = 'active' or farmer_id = auth.uid()
         or public.current_role() = 'government_admin');
drop policy if exists products_insert on public.marketplace_products;
create policy products_insert on public.marketplace_products for insert to authenticated
  with check (farmer_id = auth.uid() and public.current_role() = 'farmer' and status = 'draft');
drop policy if exists products_update on public.marketplace_products;
create policy products_update on public.marketplace_products for update to authenticated
  using (farmer_id = auth.uid() or public.current_role() = 'government_admin')
  with check (farmer_id = auth.uid() or public.current_role() = 'government_admin');
drop policy if exists products_delete on public.marketplace_products;
create policy products_delete on public.marketplace_products for delete to authenticated
  using (farmer_id = auth.uid());

drop policy if exists enquiries_select on public.buyer_enquiries;
create policy enquiries_select on public.buyer_enquiries for select to authenticated
  using (buyer_id = auth.uid() or farmer_id = auth.uid()
         or public.current_role() = 'government_admin');
drop policy if exists enquiries_insert on public.buyer_enquiries;
create policy enquiries_insert on public.buyer_enquiries for insert to authenticated
  with check (
    buyer_id = auth.uid() and public.current_role() = 'buyer'
    and exists (select 1 from public.profiles
                where id = auth.uid() and verification_status = 'approved')
  );
drop policy if exists enquiries_update on public.buyer_enquiries;
create policy enquiries_update on public.buyer_enquiries for update to authenticated
  using (farmer_id = auth.uid() or public.current_role() = 'government_admin');

drop policy if exists orders_select on public.orders;
create policy orders_select on public.orders for select to authenticated
  using (public.participates_in_order(id) or public.current_role() = 'government_admin');
drop policy if exists orders_insert on public.orders;
create policy orders_insert on public.orders for insert to authenticated
  with check (buyer_id = auth.uid() and public.current_role() = 'buyer');
drop policy if exists orders_update on public.orders;
create policy orders_update on public.orders for update to authenticated
  using (public.participates_in_order(id) or public.current_role() = 'government_admin');
drop policy if exists order_items_all on public.order_items;
create policy order_items_all on public.order_items for all to authenticated
  using (public.participates_in_order(order_id) or public.current_role() = 'government_admin')
  with check (public.participates_in_order(order_id) or public.current_role() = 'government_admin');

-- storage and logistics ------------------------------------------------------
drop policy if exists facilities_select on public.storage_facilities;
create policy facilities_select on public.storage_facilities for select to anon, authenticated
  using (status = 'active' and verification_status = 'approved'
         or manager_id = auth.uid() or public.current_role() = 'government_admin');
drop policy if exists facilities_insert on public.storage_facilities;
create policy facilities_insert on public.storage_facilities for insert to authenticated
  with check (manager_id = auth.uid() and public.current_role() = 'storage_manager'
              and verification_status = 'unverified' and status = 'inactive');
drop policy if exists facilities_update on public.storage_facilities;
create policy facilities_update on public.storage_facilities for update to authenticated
  using (manager_id = auth.uid() or public.current_role() = 'government_admin');

drop policy if exists availability_select on public.storage_availability;
create policy availability_select on public.storage_availability for select to anon, authenticated
  using (
    status = 'open'
    and exists (select 1 from public.storage_facilities f
                where f.id = facility_id and f.status = 'active'
                  and f.verification_status = 'approved')
    or public.manages_facility(facility_id) or public.current_role() = 'government_admin'
  );
drop policy if exists availability_write on public.storage_availability;
create policy availability_write on public.storage_availability for all to authenticated
  using (public.manages_facility(facility_id) or public.current_role() = 'government_admin')
  with check (public.manages_facility(facility_id) or public.current_role() = 'government_admin');

drop policy if exists reservations_select on public.storage_reservations;
create policy reservations_select on public.storage_reservations for select to authenticated
  using (farmer_id = auth.uid() or public.manages_facility(facility_id)
         or public.current_role() = 'government_admin');
drop policy if exists reservations_insert on public.storage_reservations;
create policy reservations_insert on public.storage_reservations for insert to authenticated
  with check (farmer_id = auth.uid() and public.current_role() = 'farmer' and status = 'requested');
drop policy if exists reservations_update on public.storage_reservations;
create policy reservations_update on public.storage_reservations for update to authenticated
  using (public.manages_facility(facility_id) or farmer_id = auth.uid()
         or public.current_role() = 'government_admin');

drop policy if exists providers_select on public.logistics_providers;
create policy providers_select on public.logistics_providers for select to anon, authenticated
  using (status = 'active' and verification_status = 'approved'
         or profile_id = auth.uid() or public.current_role() = 'government_admin');
drop policy if exists providers_insert on public.logistics_providers;
create policy providers_insert on public.logistics_providers for insert to authenticated
  with check (profile_id = auth.uid() and public.current_role() = 'logistics_provider'
              and verification_status = 'unverified' and status = 'inactive');
drop policy if exists providers_update on public.logistics_providers;
create policy providers_update on public.logistics_providers for update to authenticated
  using (profile_id = auth.uid() or public.current_role() = 'government_admin');

drop policy if exists vehicles_select on public.logistics_vehicles;
create policy vehicles_select on public.logistics_vehicles for select to anon, authenticated
  using (
    exists (select 1 from public.logistics_providers p
            where p.id = provider_id and p.status = 'active'
              and p.verification_status = 'approved')
    or public.owns_provider(provider_id) or public.current_role() = 'government_admin'
  );
drop policy if exists vehicles_write on public.logistics_vehicles;
create policy vehicles_write on public.logistics_vehicles for all to authenticated
  using (public.owns_provider(provider_id) or public.current_role() = 'government_admin')
  with check (public.owns_provider(provider_id) or public.current_role() = 'government_admin');

drop policy if exists transport_select on public.transportation_requests;
create policy transport_select on public.transportation_requests for select to authenticated
  using (
    farmer_id = auth.uid()
    or exists (select 1 from public.logistics_providers p
               where p.id = logistics_provider_id and p.profile_id = auth.uid())
    or public.current_role() = 'government_admin'
  );
drop policy if exists transport_insert on public.transportation_requests;
create policy transport_insert on public.transportation_requests for insert to authenticated
  with check (farmer_id = auth.uid() and public.current_role() = 'farmer'
              and public.owns_farm(origin_farm_id) and status = 'requested'
              and distance_km is null);
drop policy if exists transport_update on public.transportation_requests;
create policy transport_update on public.transportation_requests for update to authenticated
  using (
    farmer_id = auth.uid()
    or exists (select 1 from public.logistics_providers p
               where p.id = logistics_provider_id and p.profile_id = auth.uid())
  );

-- AI, notifications and communication ---------------------------------------
drop policy if exists conversations_all on public.ai_conversations;
create policy conversations_all on public.ai_conversations for all to authenticated
  using (user_id = auth.uid() or public.current_role() = 'government_admin')
  with check (user_id = auth.uid());
drop policy if exists messages_all on public.ai_messages;
create policy messages_all on public.ai_messages for all to authenticated
  using (
    exists (select 1 from public.ai_conversations where id = conversation_id and user_id = auth.uid())
    or public.current_role() = 'government_admin'
  )
  with check (
    exists (select 1 from public.ai_conversations where id = conversation_id and user_id = auth.uid())
  );
drop policy if exists notifications_all on public.notifications;
create policy notifications_all on public.notifications for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists announcements_select on public.announcements;
create policy announcements_select on public.announcements for select to authenticated
  using (status = 'published' and (audience_roles = '{}'
         or public.current_role() = any(audience_roles))
         or author_id = auth.uid() or public.current_role() = 'government_admin');
drop policy if exists announcements_write on public.announcements;
create policy announcements_write on public.announcements for all to authenticated
  using (public.current_role() = 'government_admin')
  with check (public.current_role() = 'government_admin');

-- audit log ------------------------------------------------------------------
drop policy if exists audit_select on public.platform_activity_logs;
create policy audit_select on public.platform_activity_logs for select to authenticated
  using (public.current_role() = 'government_admin');
drop policy if exists audit_insert on public.platform_activity_logs;
create policy audit_insert on public.platform_activity_logs for insert to authenticated
  with check (actor_id = auth.uid() or actor_id is null);
