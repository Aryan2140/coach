-- Lightweight shared cache for looked-up retail barcode nutrition facts
-- Repeat scans resolve instantly without hitting external API rate limits.

create table if not exists public.barcode_products_cache (
  barcode text primary key,
  product_name text not null,
  brand text,
  serving_size text,
  serving_quantity numeric(10, 2),
  serving_unit text not null default 'g' check (serving_unit in ('g', 'ml')),
  kcal_per_100g numeric(10, 2) not null check (kcal_per_100g >= 0 and kcal_per_100g <= 1200),
  protein_per_100g numeric(10, 2) not null check (protein_per_100g >= 0 and protein_per_100g <= 100),
  carbs_per_100g numeric(10, 2) not null check (carbs_per_100g >= 0 and carbs_per_100g <= 100),
  fat_per_100g numeric(10, 2) not null check (fat_per_100g >= 0 and fat_per_100g <= 100),
  fibre_per_100g numeric(10, 2) not null default 0 check (fibre_per_100g >= 0 and fibre_per_100g <= 100),
  source text not null default 'openfoodfacts_v2',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint barcode_products_cache_barcode_format check (barcode ~ '^[0-9]{6,14}$')
);

alter table public.barcode_products_cache enable row level security;

revoke all on table public.barcode_products_cache from anon;

drop policy if exists "barcode_cache_select_authenticated" on public.barcode_products_cache;
create policy "barcode_cache_select_authenticated" on public.barcode_products_cache
  for select to authenticated
  using (true);

drop policy if exists "barcode_cache_insert_authenticated" on public.barcode_products_cache;
create policy "barcode_cache_insert_authenticated" on public.barcode_products_cache
  for insert to authenticated
  with check (true);

drop policy if exists "barcode_cache_update_authenticated" on public.barcode_products_cache;
create policy "barcode_cache_update_authenticated" on public.barcode_products_cache
  for update to authenticated
  using (true)
  with check (true);
