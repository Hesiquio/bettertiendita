-- =============================================================================
-- BetterTiendita — Esquema de Base de Datos y Storage para Supabase
-- Ejecuta este archivo completo en el SQL Editor de tu proyecto Supabase:
-- https://supabase.com/dashboard/project/geylitdjyqjfoobyembd/sql/new
-- =============================================================================

-- Extensión para gen_random_uuid() (generalmente ya habilitada en Supabase)
create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Tabla: productos
-- -----------------------------------------------------------------------------
create table if not exists public.productos (
  id uuid primary key default gen_random_uuid(),
  codigo_barras text unique not null,
  nombre text not null,
  descripcion text,
  precio_catalogo numeric(10, 2) not null check (precio_catalogo >= 0),
  precio_oferta numeric(10, 2) check (precio_oferta is null or precio_oferta >= 0),
  stock integer not null default 0 check (stock >= 0),
  categoria text not null default 'General',
  imagen_url text,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

-- Índices para búsquedas rápidas en escáner, inventario y catálogo público
create index if not exists idx_productos_codigo_barras on public.productos (codigo_barras);
create index if not exists idx_productos_categoria on public.productos (categoria);
create index if not exists idx_productos_activo_stock on public.productos (activo, stock);
create index if not exists idx_productos_created_at on public.productos (created_at desc);

-- -----------------------------------------------------------------------------
-- 2. Tabla: movimientos (Historial de entradas, ventas y ajustes)
-- -----------------------------------------------------------------------------
create table if not exists public.movimientos (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references public.productos (id) on delete cascade,
  tipo text not null check (tipo in ('ENTRADA', 'VENTA', 'AJUSTE')),
  cantidad integer not null,
  precio_unitario numeric(10, 2),
  created_at timestamptz not null default now()
);

create index if not exists idx_movimientos_producto_id on public.movimientos (producto_id);
create index if not exists idx_movimientos_tipo_created_at on public.movimientos (tipo, created_at desc);
create index if not exists idx_movimientos_created_at on public.movimientos (created_at desc);

-- -----------------------------------------------------------------------------
-- 3. Row Level Security (RLS)
-- Políticas abiertas para operación ágil en celular (opcionalmente protegida
-- con VITE_ADMIN_PIN en el frontend para evitar login diario).
-- -----------------------------------------------------------------------------
alter table public.productos enable row level security;
alter table public.movimientos enable row level security;

drop policy if exists "productos_select_public" on public.productos;
drop policy if exists "productos_insert_public" on public.productos;
drop policy if exists "productos_update_public" on public.productos;
drop policy if exists "productos_delete_public" on public.productos;

create policy "productos_select_public"
  on public.productos for select
  to anon, authenticated
  using (true);

create policy "productos_insert_public"
  on public.productos for insert
  to anon, authenticated
  with check (true);

create policy "productos_update_public"
  on public.productos for update
  to anon, authenticated
  using (true)
  with check (true);

create policy "productos_delete_public"
  on public.productos for delete
  to anon, authenticated
  using (true);

drop policy if exists "movimientos_select_public" on public.movimientos;
drop policy if exists "movimientos_insert_public" on public.movimientos;
drop policy if exists "movimientos_update_public" on public.movimientos;
drop policy if exists "movimientos_delete_public" on public.movimientos;

create policy "movimientos_select_public"
  on public.movimientos for select
  to anon, authenticated
  using (true);

create policy "movimientos_insert_public"
  on public.movimientos for insert
  to anon, authenticated
  with check (true);

create policy "movimientos_update_public"
  on public.movimientos for update
  to anon, authenticated
  using (true)
  with check (true);

create policy "movimientos_delete_public"
  on public.movimientos for delete
  to anon, authenticated
  using (true);

-- -----------------------------------------------------------------------------
-- 4. Supabase Storage: Bucket público "productos"
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'productos',
  'productos',
  true,
  5242880, -- 5 MB máximo por foto
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "storage_productos_select" on storage.objects;
drop policy if exists "storage_productos_insert" on storage.objects;
drop policy if exists "storage_productos_update" on storage.objects;
drop policy if exists "storage_productos_delete" on storage.objects;

create policy "storage_productos_select"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'productos');

create policy "storage_productos_insert"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'productos');

create policy "storage_productos_update"
  on storage.objects for update
  to anon, authenticated
  using (bucket_id = 'productos')
  with check (bucket_id = 'productos');

create policy "storage_productos_delete"
  on storage.objects for delete
  to anon, authenticated
  using (bucket_id = 'productos');

-- -----------------------------------------------------------------------------
-- 5. Recargar esquema de PostgREST automáticamente
-- -----------------------------------------------------------------------------
notify pgrst, 'reload schema';
