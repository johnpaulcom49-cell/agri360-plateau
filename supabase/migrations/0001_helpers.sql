-- 0001: extensions, shared helpers and timestamp trigger.
-- Applied in order by `pnpm db:migrate` or Supabase CLI / dashboard SQL editor.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- SECURITY DEFINER helpers are owned by postgres and therefore bypass RLS.
-- They must never accept user-supplied role values.
create or replace function public.current_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.owns_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select auth.uid() is not null and auth.uid() = p_user_id;
$$;

create or replace function public.is_approved_expert()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.expert_profiles
    where profile_id = auth.uid() and is_approved = true
  );
$$;
