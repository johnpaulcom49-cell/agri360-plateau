-- 0006: storage facilities, availability, reservations, logistics and transport.
-- No facility, capacity, route or distance is populated by seed data.

create table if not exists public.storage_facilities (
  id uuid primary key default gen_random_uuid(),
  manager_id uuid not null references public.profiles(id),
  name text not null check (length(trim(name)) > 2),
  facility_type text not null check (facility_type in ('warehouse','silo','cold_room','other')),
  address_text text not null,
  lga text not null,
  state text not null default 'Plateau',
  latitude numeric(9,6) not null check (latitude between -90 and 90),
  longitude numeric(9,6) not null check (longitude between -180 and 180),
  capacity_total numeric(14,3) not null check (capacity_total > 0),
  capacity_unit text not null default 'kg' check (capacity_unit in ('kg','tonne')),
  amenities jsonb not null default '[]'::jsonb,
  photo_paths jsonb not null default '[]'::jsonb,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified','pending','in_review','approved','rejected')),
  status text not null default 'inactive' check (status in ('active','inactive','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists facilities_status_lga_idx
  on public.storage_facilities (status, state, lga);
create index if not exists facilities_manager_idx on public.storage_facilities (manager_id);
create trigger storage_facilities_updated_at before update on public.storage_facilities
  for each row execute function public.set_updated_at();

create table if not exists public.storage_availability (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.storage_facilities(id) on delete cascade,
  available_from date not null,
  available_to date not null,
  capacity_available numeric(14,3) not null check (capacity_available >= 0),
  status text not null default 'open' check (status in ('open','held','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint availability_dates_valid check (available_to > available_from)
);
create index if not exists availability_facility_idx
  on public.storage_availability (facility_id, status, available_from);
create trigger storage_availability_updated_at before update on public.storage_availability
  for each row execute function public.set_updated_at();

create or replace function public.validate_storage_capacity()
returns trigger
language plpgsql
as $$
declare
  v_total numeric(14,3);
begin
  select capacity_total into v_total
    from public.storage_facilities where id = new.facility_id;
  if v_total is null then
    raise exception 'storage facility % does not exist', new.facility_id;
  end if;
  if new.capacity_available > v_total then
    raise exception 'available capacity % exceeds facility capacity %', new.capacity_available, v_total;
  end if;
  return new;
end;
$$;

drop trigger if exists availability_capacity_check on public.storage_availability;
create trigger availability_capacity_check
  before insert or update of facility_id, capacity_available on public.storage_availability
  for each row execute function public.validate_storage_capacity();

create table if not exists public.storage_reservations (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.storage_facilities(id) on delete cascade,
  availability_id uuid not null references public.storage_availability(id) on delete cascade,
  farmer_id uuid not null references public.profiles(id),
  requested_capacity numeric(14,3) not null check (requested_capacity > 0),
  requested_from date not null,
  requested_to date not null,
  status text not null default 'requested'
    check (status in ('requested','approved','declined','cancelled','completed')),
  notes text,
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reservation_dates_valid check (requested_to > requested_from)
);
create index if not exists reservations_farmer_idx on public.storage_reservations (farmer_id, status);
create index if not exists reservations_facility_idx on public.storage_reservations (facility_id, status);
create trigger storage_reservations_updated_at before update on public.storage_reservations
  for each row execute function public.set_updated_at();

create or replace function public.validate_reservation()
returns trigger
language plpgsql
as $$
declare
  v_window public.storage_availability;
  v_committed numeric(14,3);
begin
  select * into v_window from public.storage_availability where id = new.availability_id;
  if not found then
    raise exception 'availability window does not exist';
  end if;
  if v_window.facility_id <> new.facility_id then
    raise exception 'availability window does not belong to the selected facility';
  end if;
  if v_window.status <> 'open' then
    raise exception 'availability window is not open';
  end if;
  if new.requested_from < v_window.available_from or new.requested_to > v_window.available_to then
    raise exception 'requested dates fall outside the availability window';
  end if;

  select coalesce(sum(requested_capacity), 0) into v_committed
    from public.storage_reservations
   where availability_id = new.availability_id
     and status in ('requested','approved')
     and id <> new.id;

  if v_committed + new.requested_capacity > v_window.capacity_available then
    raise exception 'requested capacity exceeds remaining capacity';
  end if;
  return new;
end;
$$;

drop trigger if exists reservation_capacity_check on public.storage_reservations;
create trigger reservation_capacity_check
  before insert or update of availability_id, facility_id, requested_capacity, requested_from, requested_to, status
  on public.storage_reservations
  for each row execute function public.validate_reservation();

create table if not exists public.logistics_providers (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  business_name text not null check (length(trim(business_name)) > 2),
  service_lgas text[] not null default '{}',
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified','pending','in_review','approved','rejected')),
  status text not null default 'inactive' check (status in ('active','inactive','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists providers_status_idx on public.logistics_providers (status);
create trigger logistics_providers_updated_at before update on public.logistics_providers
  for each row execute function public.set_updated_at();

create table if not exists public.logistics_vehicles (
  id uuid primary key default gen_random_uuid(),
  provider_id uuid not null references public.logistics_providers(id) on delete cascade,
  vehicle_type text not null check (vehicle_type in ('truck','van','pickup','trailer','other')),
  registration_number text not null unique,
  capacity_amount numeric(14,3) not null check (capacity_amount > 0),
  capacity_unit text not null default 'kg' check (capacity_unit in ('kg','tonne')),
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists vehicles_provider_idx on public.logistics_vehicles (provider_id, is_available);
create trigger logistics_vehicles_updated_at before update on public.logistics_vehicles
  for each row execute function public.set_updated_at();

create table if not exists public.transportation_requests (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.profiles(id),
  logistics_provider_id uuid references public.logistics_providers(id) on delete set null,
  vehicle_id uuid references public.logistics_vehicles(id) on delete set null,
  origin_farm_id uuid not null references public.farms(id),
  destination_type text not null check (destination_type in ('buyer','storage','other')),
  destination_address_text text not null,
  destination_latitude numeric(9,6) check (destination_latitude between -90 and 90),
  destination_longitude numeric(9,6) check (destination_longitude between -180 and 180),
  requested_date date not null,
  goods_description text not null,
  estimated_quantity numeric(14,3) not null check (estimated_quantity > 0),
  status text not null default 'requested'
    check (status in ('requested','quoted','accepted','in_transit','delivered','cancelled')),
  quoted_amount numeric(14,2) check (quoted_amount is null or quoted_amount >= 0),
  currency text not null default 'NGN' check (length(currency) = 3),
  distance_km numeric(12,3) check (distance_km is null or distance_km >= 0),
  distance_source text check (distance_source is null or distance_source in ('google_maps','user_provided')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint distance_requires_source check (
    (distance_km is null and distance_source is null) or
    (distance_km is not null and distance_source is not null)
  )
);
create index if not exists transport_farmer_idx on public.transportation_requests (farmer_id, status);
create index if not exists transport_provider_idx on public.transportation_requests (logistics_provider_id, status);
create trigger transportation_requests_updated_at before update on public.transportation_requests
  for each row execute function public.set_updated_at();
