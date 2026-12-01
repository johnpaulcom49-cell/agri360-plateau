-- 0003: reference crops, farms, plots, farm crops and harvests.

create table if not exists public.crops (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  scientific_name text,
  category text not null check (category in ('cereal','legume','root_tuber','vegetable','fruit','cash_crop','other')),
  source_reference text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists crops_category_idx on public.crops (category) where is_active = true;
create trigger crops_updated_at before update on public.crops
  for each row execute function public.set_updated_at();

create table if not exists public.farms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (length(trim(name)) > 1),
  farm_type text not null default 'crop' check (farm_type in ('crop','mixed','other')),
  size_hectares numeric(12,3) not null check (size_hectares > 0),
  ownership_type text not null default 'owned'
    check (ownership_type in ('owned','leased','sharecropped','other')),
  address_text text,
  lga text not null,
  state text not null default 'Plateau',
  status text not null default 'active' check (status in ('active','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists farms_owner_status_idx on public.farms (owner_id, status);
create index if not exists farms_state_lga_idx on public.farms (state, lga);
create index if not exists farms_active_idx on public.farms (owner_id) where deleted_at is null;
create trigger farms_updated_at before update on public.farms
  for each row execute function public.set_updated_at();

create table if not exists public.farm_locations (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  label text,
  latitude numeric(9,6) not null check (latitude between -90 and 90),
  longitude numeric(9,6) not null check (longitude between -180 and 180),
  boundary_geojson jsonb,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists farm_locations_primary_idx
  on public.farm_locations (farm_id) where is_primary;
create index if not exists farm_locations_farm_idx on public.farm_locations (farm_id);
create trigger farm_locations_updated_at before update on public.farm_locations
  for each row execute function public.set_updated_at();

create table if not exists public.farm_crops (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  crop_id uuid not null references public.crops(id),
  planting_date date,
  expected_harvest_date date,
  area_hectares numeric(12,3) check (area_hectares is null or area_hectares > 0),
  status text not null default 'planned'
    check (status in ('planned','growing','harvested','failed')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint farm_crops_dates_valid
    check (expected_harvest_date is null or planting_date is null or expected_harvest_date >= planting_date)
);
create index if not exists farm_crops_farm_status_idx on public.farm_crops (farm_id, status);
create index if not exists farm_crops_crop_idx on public.farm_crops (crop_id);
create index if not exists farm_crops_expected_idx on public.farm_crops (expected_harvest_date)
  where expected_harvest_date is not null;
create trigger farm_crops_updated_at before update on public.farm_crops
  for each row execute function public.set_updated_at();

create table if not exists public.harvests (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  farm_crop_id uuid references public.farm_crops(id) on delete set null,
  harvest_date date not null default current_date,
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null default 'kg' check (unit in ('kg','tonne')),
  observed_condition text check (observed_condition in ('excellent','good','fair','poor')),
  storage_status text not null default 'unrecorded'
    check (storage_status in ('unrecorded','stored','sold','transferred','other')),
  recorded_by uuid not null references public.profiles(id),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists harvests_farm_date_idx on public.harvests (farm_id, harvest_date desc);
create index if not exists harvests_crop_idx on public.harvests (farm_crop_id);
create trigger harvests_updated_at before update on public.harvests
  for each row execute function public.set_updated_at();

-- Qualitative assessments only: no spoilage percentages or shelf-life claims.
create table if not exists public.harvest_risk_assessments (
  id uuid primary key default gen_random_uuid(),
  harvest_id uuid not null references public.harvests(id) on delete cascade,
  source text not null check (source in ('farmer_report','ai_assistance','expert','manual')),
  risk_level text not null check (risk_level in ('low','moderate','high','unknown')),
  observed_conditions jsonb not null default '[]'::jsonb,
  recommendation_text text,
  assessed_by uuid references public.profiles(id),
  model_version text,
  prompt_version text,
  created_at timestamptz not null default now()
);
create index if not exists harvest_risk_harvest_idx
  on public.harvest_risk_assessments (harvest_id, created_at desc);
