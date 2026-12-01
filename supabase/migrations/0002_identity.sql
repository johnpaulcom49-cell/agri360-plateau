-- 0002: identity, verification and expert profiles.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('farmer','buyer','expert','logistics_provider','storage_manager','government_admin')),
  full_name text not null default '',
  email text,
  phone_e164 text unique check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  avatar_path text,
  state text not null default 'Plateau',
  lga text,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified','pending','in_review','approved','rejected')),
  onboarding_completed boolean not null default false,
  is_active boolean not null default true,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_state_lga_idx on public.profiles (state, lga);
create index if not exists profiles_active_idx on public.profiles (is_active) where is_active = true;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create table if not exists public.expert_profiles (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  specialization text not null,
  years_experience integer not null default 0 check (years_experience >= 0),
  credentials text,
  service_lgas text[] not null default '{}',
  availability_status text not null default 'available'
    check (availability_status in ('available','busy','unavailable')),
  is_approved boolean not null default false,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expert_profiles_approved_idx
  on public.expert_profiles (is_approved, specialization);
create trigger expert_profiles_updated_at before update on public.expert_profiles
  for each row execute function public.set_updated_at();

create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_type text not null check (subject_type in
    ('farmer','buyer','expert','storage_manager','logistics_provider','government_admin')),
  document_paths jsonb not null default '[]'::jsonb,
  status text not null default 'pending'
    check (status in ('pending','in_review','approved','rejected')),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  review_notes text,
  submitted_email text,
  justification text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists verification_requests_status_idx
  on public.verification_requests (status, created_at desc);
create index if not exists verification_requests_user_idx
  on public.verification_requests (user_id);
create trigger verification_requests_updated_at before update on public.verification_requests
  for each row execute function public.set_updated_at();

-- A new auth user receives the least-privileged role. Role elevation is only
-- possible through backend endpoints that validate the requested role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, role, full_name, email, phone_e164)
  values (
    new.id,
    'farmer',
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    new.email,
    nullif(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
