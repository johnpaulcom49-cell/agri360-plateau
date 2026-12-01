-- 0005: marketplace catalogue, enquiries and orders.
-- The platform does not set prices or hold funds; orders record agreed terms.

create table if not exists public.marketplace_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  parent_id uuid references public.marketplace_categories(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger marketplace_categories_updated_at before update on public.marketplace_categories
  for each row execute function public.set_updated_at();

create table if not exists public.marketplace_products (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.profiles(id),
  farm_id uuid references public.farms(id) on delete set null,
  harvest_id uuid references public.harvests(id) on delete set null,
  category_id uuid references public.marketplace_categories(id),
  title text not null check (length(trim(title)) > 2),
  description text,
  quantity_available numeric(14,3) not null check (quantity_available >= 0),
  unit text not null check (unit in ('kg','tonne')),
  price_amount numeric(14,2) not null check (price_amount >= 0),
  currency text not null default 'NGN' check (length(currency) = 3),
  location_lga text not null,
  photo_paths jsonb not null default '[]'::jsonb,
  status text not null default 'draft'
    check (status in ('draft','active','paused','sold','out_of_stock','rejected')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_status_category_idx
  on public.marketplace_products (status, category_id);
create index if not exists products_farmer_idx on public.marketplace_products (farmer_id);
create index if not exists products_lga_idx on public.marketplace_products (location_lga);
create trigger marketplace_products_updated_at before update on public.marketplace_products
  for each row execute function public.set_updated_at();

create table if not exists public.buyer_enquiries (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.marketplace_products(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id),
  farmer_id uuid not null references public.profiles(id),
  message text not null check (length(trim(message)) > 2),
  quantity_requested numeric(14,3) check (quantity_requested is null or quantity_requested > 0),
  status text not null default 'open' check (status in ('open','replied','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists enquiries_product_idx on public.buyer_enquiries (product_id);
create index if not exists enquiries_buyer_idx on public.buyer_enquiries (buyer_id, created_at desc);
create index if not exists enquiries_farmer_idx on public.buyer_enquiries (farmer_id, status);
create trigger buyer_enquiries_updated_at before update on public.buyer_enquiries
  for each row execute function public.set_updated_at();

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.profiles(id),
  farmer_id uuid not null references public.profiles(id),
  enquiry_id uuid references public.buyer_enquiries(id) on delete set null,
  status text not null default 'pending'
    check (status in ('pending','negotiating','confirmed','in_transit','delivered','cancelled','disputed')),
  total_amount numeric(14,2) not null default 0 check (total_amount >= 0),
  currency text not null default 'NGN' check (length(currency) = 3),
  agreed_terms_text text,
  confirmed_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index if not exists orders_farmer_idx on public.orders (farmer_id, status);
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.marketplace_products(id),
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null check (unit in ('kg','tonne')),
  unit_price_amount numeric(14,2) not null check (unit_price_amount >= 0),
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- total_amount is derived from stored order_items, never supplied by the client.
create or replace function public.recalculate_order_total()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    update public.orders
       set total_amount = coalesce((select sum(quantity * unit_price_amount)
                                     from public.order_items where order_id = old.order_id), 0)
     where id = old.order_id;
    return old;
  end if;

  update public.orders
     set total_amount = coalesce((select sum(quantity * unit_price_amount)
                                   from public.order_items where order_id = new.order_id), 0)
   where id = new.order_id;
  return new;
end;
$$;

drop trigger if exists order_items_recalculate on public.order_items;
create trigger order_items_recalculate after insert or delete on public.order_items
  for each row execute function public.recalculate_order_total();
