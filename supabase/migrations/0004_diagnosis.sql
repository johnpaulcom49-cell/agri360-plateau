-- 0004: AI FarmDoctor cases, images and expert escalation.
-- AI output is always indicative; is_lab_confirmed defaults to false and is not
-- set by AI or by farmers.

create table if not exists public.crop_diagnoses (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.profiles(id),
  farm_id uuid references public.farms(id) on delete set null,
  farm_crop_id uuid references public.farm_crops(id) on delete set null,
  symptoms_text text,
  ai_assessment jsonb not null default '{}'::jsonb,
  status text not null default 'draft'
    check (status in ('draft','completed','escalated','closed')),
  is_lab_confirmed boolean not null default false,
  expert_conclusion text,
  model_version text,
  prompt_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists crop_diagnoses_farmer_idx
  on public.crop_diagnoses (farmer_id, created_at desc);
create index if not exists crop_diagnoses_status_idx on public.crop_diagnoses (status);
create trigger crop_diagnoses_updated_at before update on public.crop_diagnoses
  for each row execute function public.set_updated_at();

create table if not exists public.diagnosis_images (
  id uuid primary key default gen_random_uuid(),
  diagnosis_id uuid not null references public.crop_diagnoses(id) on delete cascade,
  storage_path text not null,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  uploaded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists diagnosis_images_diagnosis_idx
  on public.diagnosis_images (diagnosis_id);

create table if not exists public.expert_cases (
  id uuid primary key default gen_random_uuid(),
  diagnosis_id uuid not null references public.crop_diagnoses(id) on delete cascade,
  expert_id uuid not null references public.expert_profiles(id),
  assigned_by uuid not null references public.profiles(id),
  status text not null default 'assigned'
    check (status in ('assigned','in_progress','needs_info','resolved','closed')),
  expert_notes text,
  resolution text,
  assigned_at timestamptz not null default now(),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists expert_cases_one_open_per_diagnosis
  on public.expert_cases (diagnosis_id)
  where status not in ('resolved','closed');
create index if not exists expert_cases_expert_status_idx
  on public.expert_cases (expert_id, status);
create trigger expert_cases_updated_at before update on public.expert_cases
  for each row execute function public.set_updated_at();
