-- External integration consent and delivery state.
alter table public.profiles
  add column if not exists whatsapp_opted_in boolean not null default false,
  add column if not exists whatsapp_opt_out_at timestamptz;

create table if not exists public.whatsapp_delivery_events (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid references public.notifications(id) on delete set null,
  provider_message_id text,
  status text not null,
  recipient_phone text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_delivery_provider_idx
  on public.whatsapp_delivery_events (provider_message_id);

grant update (whatsapp_opted_in, whatsapp_opt_out_at)
  on public.profiles to authenticated;
