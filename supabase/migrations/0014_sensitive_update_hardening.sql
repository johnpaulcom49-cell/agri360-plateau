-- Limit authenticated updates to fields required by the API and prevent
-- participants from changing ownership, approval state, or workflow invariants.

create or replace function public.is_active_farmer(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = p_user_id and role = 'farmer' and is_active = true
  );
$$;
revoke all on function public.is_active_farmer(uuid) from public;
grant execute on function public.is_active_farmer(uuid) to authenticated;

revoke update on public.marketplace_products from authenticated;
grant update (
  title, description, quantity_available, unit, price_amount, location_lga,
  category_id, photo_paths, status
) on public.marketplace_products to authenticated;

revoke update on public.buyer_enquiries from authenticated;
grant update (status, farmer_response) on public.buyer_enquiries to authenticated;
revoke insert on public.buyer_enquiries from authenticated;
grant insert (product_id, buyer_id, farmer_id, message, quantity_requested, status)
  on public.buyer_enquiries to authenticated;
drop policy if exists enquiries_insert on public.buyer_enquiries;
create policy enquiries_insert on public.buyer_enquiries for insert to authenticated
  with check (
    buyer_id = auth.uid()
    and public.current_role() = 'buyer'
    and status = 'open'
    and exists (
      select 1 from public.profiles
      where id = auth.uid() and verification_status = 'approved'
    )
    and exists (
      select 1 from public.marketplace_products p
      where p.id = buyer_enquiries.product_id
        and p.farmer_id = buyer_enquiries.farmer_id
        and p.status = 'active'
    )
  );

revoke update on public.orders from authenticated;
grant update (status, agreed_terms_text, confirmed_at, delivered_at)
  on public.orders to authenticated;
revoke insert on public.orders from authenticated;
grant insert (buyer_id, farmer_id, enquiry_id, status, currency, agreed_terms_text)
  on public.orders to authenticated;
drop policy if exists orders_insert on public.orders;
create policy orders_insert on public.orders for insert to authenticated
  with check (
    buyer_id = auth.uid()
    and public.current_role() = 'buyer'
    and status = 'pending'
    and currency = 'NGN'
    and public.is_active_farmer(farmer_id)
  );

revoke update on public.order_items from authenticated;
revoke insert, delete on public.order_items from authenticated;
grant insert (order_id, product_id, quantity, unit)
  on public.order_items to authenticated;
drop policy if exists order_items_all on public.order_items;
create policy order_items_select on public.order_items for select to authenticated
  using (public.participates_in_order(order_id) or public.current_role() = 'government_admin');
create policy order_items_insert on public.order_items for insert to authenticated
  with check (public.participates_in_order(order_id) and public.current_role() = 'buyer');

revoke update on public.storage_facilities from authenticated;
grant update (
  name, facility_type, address_text, lga, state, latitude, longitude,
  capacity_total, capacity_unit, amenities, photo_paths
) on public.storage_facilities to authenticated;

revoke update on public.logistics_providers from authenticated;
grant update (business_name, service_lgas)
  on public.logistics_providers to authenticated;

revoke update on public.storage_reservations from authenticated;
grant update (status, notes)
  on public.storage_reservations to authenticated;
drop policy if exists reservations_update on public.storage_reservations;
create policy reservations_update on public.storage_reservations for update to authenticated
  using (public.manages_facility(facility_id) or public.current_role() = 'government_admin')
  with check (public.manages_facility(facility_id) or public.current_role() = 'government_admin');

revoke update on public.transportation_requests from authenticated;
grant update (status, quoted_amount) on public.transportation_requests to authenticated;

revoke update on public.verification_requests from authenticated;
grant update (status, reviewed_by, reviewed_at, review_notes)
  on public.verification_requests to authenticated;

revoke update on public.expert_cases from authenticated;
grant update (status, expert_notes, resolution, resolved_at)
  on public.expert_cases to authenticated;

revoke update on public.crop_diagnoses from authenticated;
grant update (status, expert_conclusion) on public.crop_diagnoses to authenticated;

create or replace function public.guard_sensitive_record_updates()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role text := public.current_role();
begin
  if auth.role() = 'service_role' then
    return new;
  end if;

  if tg_table_name = 'orders' then
    if new.buyer_id is distinct from old.buyer_id
       or new.farmer_id is distinct from old.farmer_id
       or new.enquiry_id is distinct from old.enquiry_id
       or new.currency is distinct from old.currency then
      raise exception 'order participants and currency are immutable';
    end if;
    if new.total_amount is distinct from old.total_amount and pg_trigger_depth() < 2 then
      raise exception 'order totals are calculated from order items';
    end if;
    if new.confirmed_at is distinct from old.confirmed_at
       and not (old.status = 'negotiating' and new.status = 'confirmed' and new.confirmed_at is not null) then
      raise exception 'confirmation time must match order confirmation';
    end if;
    if new.delivered_at is distinct from old.delivered_at
       and not (old.status = 'in_transit' and new.status = 'delivered' and new.delivered_at is not null) then
      raise exception 'delivery time must match delivery confirmation';
    end if;

    if new.status is distinct from old.status then
      if new.status = old.status then
        return new;
      elsif new.status = 'disputed' and old.status in ('confirmed', 'in_transit') then
        return new;
      elsif new.status = 'cancelled' and old.status in ('pending', 'negotiating') then
        return new;
      elsif v_role = 'farmer' and (
        (old.status = 'pending' and new.status = 'negotiating')
        or (old.status = 'confirmed' and new.status = 'in_transit')
      ) then
        return new;
      elsif v_role = 'buyer' and (
        (old.status = 'negotiating' and new.status = 'confirmed')
        or (old.status = 'in_transit' and new.status = 'delivered')
      ) then
        return new;
      end if;
      raise exception 'order status transition is not allowed';
    end if;
  elsif tg_table_name = 'buyer_enquiries' then
    if new.product_id is distinct from old.product_id
       or new.buyer_id is distinct from old.buyer_id
       or new.farmer_id is distinct from old.farmer_id
       or new.message is distinct from old.message
       or new.quantity_requested is distinct from old.quantity_requested then
      raise exception 'enquiry details are immutable after submission';
    end if;
  elsif tg_table_name = 'crop_diagnoses' then
    if new.is_lab_confirmed is distinct from old.is_lab_confirmed then
      raise exception 'only an authorized administrator may change laboratory confirmation';
    end if;
  elsif tg_table_name = 'expert_cases' then
    if new.diagnosis_id is distinct from old.diagnosis_id
       or new.expert_id is distinct from old.expert_id
       or new.assigned_by is distinct from old.assigned_by
       or new.assigned_at is distinct from old.assigned_at then
      raise exception 'expert case assignment fields are immutable';
    end if;
    if new.status is distinct from old.status then
      if not (
        (old.status = 'assigned' and new.status in ('in_progress', 'resolved'))
        or (old.status = 'in_progress' and new.status in ('needs_info', 'resolved'))
        or (old.status = 'needs_info' and new.status in ('in_progress', 'resolved'))
      ) then
        raise exception 'expert case status transition is not allowed';
      end if;
      if new.status = 'resolved' and (new.resolution is null or new.resolved_at is null) then
        raise exception 'a resolution is required to close an expert case';
      end if;
      if new.status <> 'resolved' and new.resolved_at is not null then
        raise exception 'resolved time is only valid for a resolved case';
      end if;
    end if;
  elsif tg_table_name = 'transportation_requests' then
    if new.farmer_id is distinct from old.farmer_id
       or new.logistics_provider_id is distinct from old.logistics_provider_id
       or new.vehicle_id is distinct from old.vehicle_id
       or new.origin_farm_id is distinct from old.origin_farm_id
       or new.destination_type is distinct from old.destination_type
       or new.destination_address_text is distinct from old.destination_address_text
       or new.destination_latitude is distinct from old.destination_latitude
       or new.destination_longitude is distinct from old.destination_longitude
       or new.requested_date is distinct from old.requested_date
       or new.goods_description is distinct from old.goods_description
       or new.estimated_quantity is distinct from old.estimated_quantity
       or new.distance_km is distinct from old.distance_km
       or new.distance_source is distinct from old.distance_source then
      raise exception 'transport request details are immutable after submission';
    end if;

    if v_role = 'logistics_provider' then
      if new.status = old.status and new.quoted_amount is distinct from old.quoted_amount then
        if old.status not in ('requested', 'quoted') then
          raise exception 'a quote cannot be changed after acceptance';
        end if;
        return new;
      elsif (old.status in ('requested', 'quoted') and new.status = 'quoted')
         or (old.status = 'accepted' and new.status = 'in_transit')
         or (old.status = 'in_transit' and new.status = 'delivered')
         or (old.status in ('requested', 'quoted') and new.status = 'cancelled') then
        if new.status = 'quoted' and new.quoted_amount is null then
          raise exception 'a quote amount is required';
        end if;
        return new;
      end if;
    elsif v_role = 'farmer' then
      if new.quoted_amount is distinct from old.quoted_amount then
        raise exception 'farmers cannot change a provider quote';
      elsif (old.status = 'quoted' and new.status = 'accepted')
         or (old.status in ('requested', 'quoted') and new.status = 'cancelled')
         or (old.status = 'in_transit' and new.status = 'delivered') then
        return new;
      end if;
    end if;
    raise exception 'transport request status transition is not allowed';
  end if;
  return new;
end;
$$;

create or replace function public.set_storage_reservation_decision()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.role() <> 'service_role' and new.status is distinct from old.status then
    new.decided_by := auth.uid();
    new.decided_at := now();
  end if;
  return new;
end;
$$;

create or replace function public.prepare_marketplace_order_item()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order public.orders;
  v_product public.marketplace_products;
  v_existing_quantity numeric(14,3);
begin
  select * into v_order from public.orders where id = new.order_id;
  if not found then
    raise exception 'order does not exist';
  end if;
  select * into v_product from public.marketplace_products where id = new.product_id;
  if not found then
    raise exception 'product does not exist';
  end if;
  if auth.role() <> 'service_role' then
    if public.current_role() <> 'buyer' or v_order.buyer_id <> auth.uid() then
      raise exception 'only the buyer may add items to an order';
    end if;
    if v_product.status <> 'active' or v_product.farmer_id <> v_order.farmer_id then
      raise exception 'product is not active or does not belong to this order farmer';
    end if;
    select coalesce(sum(quantity), 0) into v_existing_quantity
      from public.order_items
     where order_id = new.order_id and product_id = new.product_id;
    if v_existing_quantity + new.quantity > v_product.quantity_available or new.unit <> v_product.unit then
      raise exception 'order quantity or unit does not match the listing';
    end if;
  end if;
  new.unit_price_amount := v_product.price_amount;
  return new;
end;
$$;

create or replace function public.validate_marketplace_order_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_enquiry public.buyer_enquiries;
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  if new.buyer_id <> auth.uid()
     or public.current_role() <> 'buyer'
     or new.status <> 'pending'
     or new.currency <> 'NGN' then
    raise exception 'marketplace orders must start as a pending NGN order by the buyer';
  end if;
  if new.enquiry_id is not null then
    select * into v_enquiry from public.buyer_enquiries where id = new.enquiry_id;
    if not found or v_enquiry.buyer_id <> new.buyer_id or v_enquiry.farmer_id <> new.farmer_id then
      raise exception 'enquiry does not match the order participants';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.validate_transport_request_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_provider public.logistics_providers;
  v_vehicle public.logistics_vehicles;
begin
  if new.logistics_provider_id is null and new.vehicle_id is not null then
    raise exception 'a vehicle requires a selected logistics provider';
  end if;
  if new.logistics_provider_id is not null then
    select * into v_provider from public.logistics_providers where id = new.logistics_provider_id;
    if not found or v_provider.status <> 'active' or v_provider.verification_status <> 'approved' then
      raise exception 'selected logistics provider is not active and approved';
    end if;
  end if;
  if new.vehicle_id is not null then
    select * into v_vehicle from public.logistics_vehicles where id = new.vehicle_id;
    if not found or v_vehicle.provider_id <> new.logistics_provider_id or not v_vehicle.is_available then
      raise exception 'selected vehicle is unavailable or not owned by the selected provider';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_sensitive_update_guard on public.orders;
create trigger orders_sensitive_update_guard
  before update on public.orders
  for each row execute function public.guard_sensitive_record_updates();

drop trigger if exists marketplace_order_insert_guard on public.orders;
create trigger marketplace_order_insert_guard
  before insert on public.orders
  for each row execute function public.validate_marketplace_order_insert();

drop trigger if exists enquiries_sensitive_update_guard on public.buyer_enquiries;
create trigger enquiries_sensitive_update_guard
  before update on public.buyer_enquiries
  for each row execute function public.guard_sensitive_record_updates();

drop trigger if exists diagnoses_lab_confirmation_guard on public.crop_diagnoses;
create trigger diagnoses_lab_confirmation_guard
  before update on public.crop_diagnoses
  for each row execute function public.guard_sensitive_record_updates();

drop trigger if exists expert_cases_assignment_guard on public.expert_cases;
create trigger expert_cases_assignment_guard
  before update on public.expert_cases
  for each row execute function public.guard_sensitive_record_updates();

drop trigger if exists transport_request_update_guard on public.transportation_requests;
create trigger transport_request_update_guard
  before update on public.transportation_requests
  for each row execute function public.guard_sensitive_record_updates();

drop trigger if exists reservation_decision_actor on public.storage_reservations;
create trigger reservation_decision_actor
  before update on public.storage_reservations
  for each row execute function public.set_storage_reservation_decision();

drop trigger if exists marketplace_order_item_price on public.order_items;
create trigger marketplace_order_item_price
  before insert on public.order_items
  for each row execute function public.prepare_marketplace_order_item();

drop trigger if exists transport_request_insert_guard on public.transportation_requests;
create trigger transport_request_insert_guard
  before insert on public.transportation_requests
  for each row execute function public.validate_transport_request_insert();
