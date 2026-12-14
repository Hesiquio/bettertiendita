-- =============================================================================
-- BetterTiendita v2 — Control de Usuarios (Auth + RLS) + Banco Global Compartido
-- Ejecuta este archivo completo en tu SQL Editor de Supabase:
-- https://supabase.com/dashboard/project/geylitdjyqjfoobyembd/sql/new
-- =============================================================================
-- Es 100% seguro volver a ejecutarlo (idempotente) y migra automáticamente los
-- productos que ya tenías en public.productos hacia public.catalogo_global.
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. Tabla: perfiles (Tienda y WhatsApp propio de cada usuaria)
-- -----------------------------------------------------------------------------
create table if not exists public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  slug text unique not null,
  nombre_tienda text not null default 'Mi Tiendita',
  whatsapp text,
  created_at timestamptz not null default now()
);

create index if not exists idx_perfiles_slug on public.perfiles (slug);

alter table public.perfiles enable row level security;

drop policy if exists "perfiles_select_public" on public.perfiles;
drop policy if exists "perfiles_insert_own" on public.perfiles;
drop policy if exists "perfiles_update_own" on public.perfiles;

-- El catálogo público (/catalogo/:slug) solo expone nombre_tienda, slug y whatsapp
create policy "perfiles_select_public"
  on public.perfiles for select
  to anon, authenticated
  using (true);

create policy "perfiles_insert_own"
  on public.perfiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "perfiles_update_own"
  on public.perfiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- -----------------------------------------------------------------------------
-- 2. Tabla: catalogo_global (Banco Global compartido de fichas y fotos)
-- -----------------------------------------------------------------------------
create table if not exists public.catalogo_global (
  id uuid primary key default gen_random_uuid(),
  codigo_barras text unique not null,
  nombre text not null,
  descripcion text,
  precio_sugerido numeric(10, 2) not null check (precio_sugerido >= 0),
  precio_oferta_sugerido numeric(10, 2) check (precio_oferta_sugerido is null or precio_oferta_sugerido >= 0),
  categoria text not null default 'General',
  imagen_url text,
  creado_por uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_catalogo_global_codigo on public.catalogo_global (codigo_barras);
create index if not exists idx_catalogo_global_categoria on public.catalogo_global (categoria);
create index if not exists idx_catalogo_global_created_at on public.catalogo_global (created_at desc);

alter table public.catalogo_global enable row level security;

drop policy if exists "catalogo_global_select_all" on public.catalogo_global;
drop policy if exists "catalogo_global_insert_auth" on public.catalogo_global;
drop policy if exists "catalogo_global_update_owner_or_fill_photo" on public.catalogo_global;

create policy "catalogo_global_select_all"
  on public.catalogo_global for select
  to anon, authenticated
  using (true);

create policy "catalogo_global_insert_auth"
  on public.catalogo_global for insert
  to authenticated
  with check (creado_por is null or (select auth.uid()) = creado_por);

-- Quien creó el registro global puede mejorarlo; o cualquier usuaria puede aportar foto si faltaba
create policy "catalogo_global_update_owner_or_fill_photo"
  on public.catalogo_global for update
  to authenticated
  using ((select auth.uid()) = creado_por or imagen_url is null or creado_por is null)
  with check ((select auth.uid()) = creado_por or imagen_url is not null or creado_por is null);

-- Migrar productos previos de v1 (si existía la tabla public.productos) al Banco Global
do $$
begin
  if to_regclass('public.productos') is not null then
    insert into public.catalogo_global (
      codigo_barras,
      nombre,
      descripcion,
      precio_sugerido,
      precio_oferta_sugerido,
      categoria,
      imagen_url,
      created_at
    )
    select
      p.codigo_barras,
      p.nombre,
      p.descripcion,
      p.precio_catalogo,
      p.precio_oferta,
      coalesce(p.categoria, 'General'),
      p.imagen_url,
      p.created_at
    from public.productos p
    on conflict (codigo_barras) do nothing;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 3. Tabla: inventario_usuario (Stock y precios personalizados por usuaria)
-- -----------------------------------------------------------------------------
create table if not exists public.inventario_usuario (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  catalogo_id uuid references public.catalogo_global (id) on delete set null,
  codigo_barras text not null,
  nombre text not null,
  descripcion text,
  precio_catalogo numeric(10, 2) not null check (precio_catalogo >= 0),
  precio_oferta numeric(10, 2) check (precio_oferta is null or precio_oferta >= 0),
  stock integer not null default 0 check (stock >= 0),
  categoria text not null default 'General',
  imagen_url text,
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, codigo_barras)
);

create index if not exists idx_inv_user_id on public.inventario_usuario (user_id);
create index if not exists idx_inv_user_codigo on public.inventario_usuario (user_id, codigo_barras);
create index if not exists idx_inv_public_catalog on public.inventario_usuario (user_id, activo, stock)
  where activo = true and stock > 0;
create index if not exists idx_inv_created_at on public.inventario_usuario (user_id, created_at desc);

alter table public.inventario_usuario enable row level security;

drop policy if exists "inventario_select_own" on public.inventario_usuario;
drop policy if exists "inventario_select_public_available" on public.inventario_usuario;
drop policy if exists "inventario_insert_own" on public.inventario_usuario;
drop policy if exists "inventario_update_own" on public.inventario_usuario;
drop policy if exists "inventario_delete_own" on public.inventario_usuario;

-- Cada usuaria ve todo su propio inventario (incluyendo stock = 0 u ocultos)
create policy "inventario_select_own"
  on public.inventario_usuario for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Las clientas en /catalogo/:slug solo pueden ver productos activos con stock > 0
create policy "inventario_select_public_available"
  on public.inventario_usuario for select
  to anon, authenticated
  using (activo = true and stock > 0);

create policy "inventario_insert_own"
  on public.inventario_usuario for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "inventario_update_own"
  on public.inventario_usuario for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "inventario_delete_own"
  on public.inventario_usuario for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 4. Tabla: movimientos_usuario (Historial privado de entradas y ventas)
-- -----------------------------------------------------------------------------
create table if not exists public.movimientos_usuario (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  inventario_id uuid not null references public.inventario_usuario (id) on delete cascade,
  tipo text not null check (tipo in ('ENTRADA', 'VENTA', 'AJUSTE')),
  cantidad integer not null,
  precio_unitario numeric(10, 2),
  created_at timestamptz not null default now()
);

create index if not exists idx_mov_user_created on public.movimientos_usuario (user_id, created_at desc);
create index if not exists idx_mov_user_tipo_created on public.movimientos_usuario (user_id, tipo, created_at desc);
create index if not exists idx_mov_inventario_id on public.movimientos_usuario (inventario_id);

alter table public.movimientos_usuario enable row level security;

drop policy if exists "movimientos_usuario_select_own" on public.movimientos_usuario;
drop policy if exists "movimientos_usuario_insert_own" on public.movimientos_usuario;
drop policy if exists "movimientos_usuario_update_own" on public.movimientos_usuario;
drop policy if exists "movimientos_usuario_delete_own" on public.movimientos_usuario;

create policy "movimientos_usuario_select_own"
  on public.movimientos_usuario for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "movimientos_usuario_insert_own"
  on public.movimientos_usuario for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "movimientos_usuario_update_own"
  on public.movimientos_usuario for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "movimientos_usuario_delete_own"
  on public.movimientos_usuario for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- -----------------------------------------------------------------------------
-- 5. Cerrar acceso anónimo de escritura en tablas v1 legacy (si existen)
-- -----------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.productos') is not null then
    drop policy if exists "productos_select_public" on public.productos;
    drop policy if exists "productos_insert_public" on public.productos;
    drop policy if exists "productos_update_public" on public.productos;
    drop policy if exists "productos_delete_public" on public.productos;
  end if;
  if to_regclass('public.movimientos') is not null then
    drop policy if exists "movimientos_select_public" on public.movimientos;
    drop policy if exists "movimientos_insert_public" on public.movimientos;
    drop policy if exists "movimientos_update_public" on public.movimientos;
    drop policy if exists "movimientos_delete_public" on public.movimientos;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 6. Storage bucket público "productos": lectura pública, escritura solo autenticados
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'productos',
  'productos',
  true,
  5242880,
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

-- Cualquiera puede VER las fotos (necesario para /catalogo/:slug y WhatsApp)
create policy "storage_productos_select"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'productos');

-- Solo usuarias con sesión iniciada pueden SUBIR o actualizar fotos
create policy "storage_productos_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'productos');

create policy "storage_productos_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'productos')
  with check (bucket_id = 'productos');

-- Solo el dueño del archivo en Storage puede borrarlo (evita borrar fotos del banco global)
create policy "storage_productos_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'productos' and owner_id = (select auth.uid())::text);

-- Recargar caché de esquema de PostgREST
notify pgrst, 'reload schema';
