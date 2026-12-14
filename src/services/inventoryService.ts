import { STORAGE_BUCKET, supabase } from '../lib/supabase';
import {
  getPrecioEfectivo,
  type MovimientoConProducto,
  type PerfilTienda,
  type Producto,
  type ProductoGlobal,
  type ProductoInsert,
  type ProductoUpdate,
  type TipoMovimiento,
} from '../types/database';

function normalizeProducto(row: Record<string, unknown>): Producto {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    catalogo_id: row.catalogo_id ? String(row.catalogo_id) : null,
    codigo_barras: String(row.codigo_barras),
    nombre: String(row.nombre),
    descripcion: row.descripcion ? String(row.descripcion) : null,
    precio_catalogo: Number(row.precio_catalogo),
    precio_oferta:
      row.precio_oferta !== null && row.precio_oferta !== undefined
        ? Number(row.precio_oferta)
        : null,
    stock: Number(row.stock ?? 0),
    categoria: String(row.categoria || 'General'),
    imagen_url: row.imagen_url ? String(row.imagen_url) : null,
    activo: Boolean(row.activo ?? true),
    created_at: String(row.created_at),
  };
}

function normalizeGlobal(row: Record<string, unknown>): ProductoGlobal {
  return {
    id: String(row.id),
    codigo_barras: String(row.codigo_barras),
    nombre: String(row.nombre),
    descripcion: row.descripcion ? String(row.descripcion) : null,
    precio_sugerido: Number(row.precio_sugerido),
    precio_oferta_sugerido:
      row.precio_oferta_sugerido !== null && row.precio_oferta_sugerido !== undefined
        ? Number(row.precio_oferta_sugerido)
        : null,
    categoria: String(row.categoria || 'General'),
    imagen_url: row.imagen_url ? String(row.imagen_url) : null,
    creado_por: row.creado_por ? String(row.creado_por) : null,
    created_at: String(row.created_at),
  };
}

async function requireUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new Error('Tu sesión expiró. Inicia sesión de nuevo.');
  }
  return data.user.id;
}

export function formatSupabaseError(error: unknown): string {
  if (!error) return 'Error desconocido.';
  const errObj = error as { code?: string; message?: string; details?: string };
  if (errObj.code === 'PGRST205' || errObj.code === '42P01') {
    return 'Falta ejecutar la migración multiusuario en Supabase (supabase/schema_v2_auth_global.sql) desde el SQL Editor.';
  }
  if (errObj.code === '23505') {
    return 'Ya tienes un producto registrado con ese código de barras en tu inventario.';
  }
  if (errObj.code === '42501') {
    return 'No tienes permiso para esta operación. Verifica que tu sesión esté activa.';
  }
  return errObj.message || 'No se pudo completar la operación con Supabase.';
}

/** Lista únicamente el inventario privado de la usuaria autenticada */
export async function listarProductos(soloDisponibles = false): Promise<Producto[]> {
  const userId = await requireUserId();
  let query = supabase
    .from('inventario_usuario')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (soloDisponibles) {
    query = query.eq('activo', true).gt('stock', 0);
  }

  const { data, error } = await query;
  if (error) throw new Error(formatSupabaseError(error));
  return (data ?? []).map((row) => normalizeProducto(row as Record<string, unknown>));
}

/** Busca primero en el inventario de la usuaria autenticada */
export async function buscarPorCodigoBarras(codigoBarras: string): Promise<Producto | null> {
  const userId = await requireUserId();
  const cleanCode = codigoBarras.trim();
  const { data, error } = await supabase
    .from('inventario_usuario')
    .select('*')
    .eq('user_id', userId)
    .eq('codigo_barras', cleanCode)
    .maybeSingle();

  if (error) throw new Error(formatSupabaseError(error));
  return data ? normalizeProducto(data as Record<string, unknown>) : null;
}

/** Busca una ficha reutilizable en el Banco Global compartido */
export async function buscarEnBancoGlobal(codigoBarras: string): Promise<ProductoGlobal | null> {
  const cleanCode = codigoBarras.trim();
  const { data, error } = await supabase
    .from('catalogo_global')
    .select('*')
    .eq('codigo_barras', cleanCode)
    .maybeSingle();

  if (error) throw new Error(formatSupabaseError(error));
  return data ? normalizeGlobal(data as Record<string, unknown>) : null;
}

/** Lista los productos del Banco Global compartido para reutilizar en 1 toque */
export async function listarBancoGlobal(limite = 250): Promise<ProductoGlobal[]> {
  const { data, error } = await supabase
    .from('catalogo_global')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limite);

  if (error) throw new Error(formatSupabaseError(error));
  return (data ?? []).map((row) => normalizeGlobal(row as Record<string, unknown>));
}

/** Carga el catálogo público de una distribuidora específica por su slug */
export async function cargarCatalogoPublicoPorSlug(slug: string): Promise<{
  perfil: PerfilTienda | null;
  productos: Producto[];
}> {
  const cleanSlug = slug.trim().toLowerCase();
  const { data: perfilData, error: perfilError } = await supabase
    .from('perfiles')
    .select('*')
    .eq('slug', cleanSlug)
    .maybeSingle();

  if (perfilError) throw new Error(formatSupabaseError(perfilError));
  if (!perfilData) return { perfil: null, productos: [] };

  const perfil = perfilData as PerfilTienda;
  const { data: prodData, error: prodError } = await supabase
    .from('inventario_usuario')
    .select('*')
    .eq('user_id', perfil.id)
    .eq('activo', true)
    .gt('stock', 0)
    .order('created_at', { ascending: false });

  if (prodError) throw new Error(formatSupabaseError(prodError));
  return {
    perfil,
    productos: (prodData ?? []).map((row) => normalizeProducto(row as Record<string, unknown>)),
  };
}

export async function subirImagenProducto(blob: Blob, codigoBarras: string): Promise<string> {
  const safeCode = codigoBarras.replace(/[^a-zA-Z0-9_-]/g, '') || 'prod';
  const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  const fileName = `${safeCode}-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(fileName, blob, {
      contentType: blob.type || 'image/jpeg',
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Error al subir foto: ${formatSupabaseError(uploadError)}`);
  }

  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(fileName);
  return data.publicUrl;
}

export async function crearProducto(payload: ProductoInsert): Promise<Producto> {
  const userId = await requireUserId();
  const cleanCode = payload.codigo_barras.trim();
  const cleanName = payload.nombre.trim();
  const cleanDesc = payload.descripcion?.trim() || null;
  const cleanOffer =
    payload.precio_oferta !== null &&
    payload.precio_oferta !== undefined &&
    payload.precio_oferta > 0
      ? payload.precio_oferta
      : null;
  const cleanCategory = payload.categoria?.trim() || 'General';
  const stockInicial = Math.max(0, Math.floor(payload.stock ?? 1));

  // Aportar o enlazar en el Banco Global compartido para ahorrar fotos y tiempo a todas
  let catalogoId: string | null = payload.catalogo_id ?? null;
  if (payload.compartirEnBancoGlobal !== false) {
    try {
      const existenteGlobal = await buscarEnBancoGlobal(cleanCode);
      if (existenteGlobal) {
        catalogoId = existenteGlobal.id;
        // Si el banco global no tenía foto y la usuaria subió una, la aportamos
        if (!existenteGlobal.imagen_url && payload.imagen_url) {
          await supabase
            .from('catalogo_global')
            .update({ imagen_url: payload.imagen_url })
            .eq('id', existenteGlobal.id);
        }
      } else {
        const { data: createdGlobal } = await supabase
          .from('catalogo_global')
          .insert({
            codigo_barras: cleanCode,
            nombre: cleanName,
            descripcion: cleanDesc,
            precio_sugerido: payload.precio_catalogo,
            precio_oferta_sugerido: cleanOffer,
            categoria: cleanCategory,
            imagen_url: payload.imagen_url || null,
            creado_por: userId,
          })
          .select('id')
          .maybeSingle();

        if (createdGlobal?.id) {
          catalogoId = String(createdGlobal.id);
        }
      }
    } catch {
      // No bloquear el guardado personal si falló la sincronización opcional al banco global
    }
  }

  const { data, error } = await supabase
    .from('inventario_usuario')
    .insert({
      user_id: userId,
      catalogo_id: catalogoId,
      codigo_barras: cleanCode,
      nombre: cleanName,
      descripcion: cleanDesc,
      precio_catalogo: payload.precio_catalogo,
      precio_oferta: cleanOffer,
      stock: stockInicial,
      categoria: cleanCategory,
      imagen_url: payload.imagen_url || null,
      activo: payload.activo ?? true,
    })
    .select('*')
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  const creado = normalizeProducto(data as Record<string, unknown>);

  if (stockInicial > 0) {
    await supabase.from('movimientos_usuario').insert({
      user_id: userId,
      inventario_id: creado.id,
      tipo: 'ENTRADA',
      cantidad: stockInicial,
      precio_unitario: getPrecioEfectivo(creado),
    });
  }

  return creado;
}

export async function actualizarProducto(id: string, updates: ProductoUpdate): Promise<Producto> {
  const userId = await requireUserId();
  const cleanUpdates: Record<string, unknown> = {};
  if (updates.codigo_barras !== undefined) cleanUpdates.codigo_barras = updates.codigo_barras.trim();
  if (updates.nombre !== undefined) cleanUpdates.nombre = updates.nombre.trim();
  if (updates.descripcion !== undefined) cleanUpdates.descripcion = updates.descripcion?.trim() || null;
  if (updates.precio_catalogo !== undefined) cleanUpdates.precio_catalogo = updates.precio_catalogo;
  if (updates.precio_oferta !== undefined) {
    cleanUpdates.precio_oferta =
      updates.precio_oferta !== null && updates.precio_oferta > 0 ? updates.precio_oferta : null;
  }
  if (updates.stock !== undefined) cleanUpdates.stock = Math.max(0, Math.floor(updates.stock));
  if (updates.categoria !== undefined) cleanUpdates.categoria = updates.categoria.trim() || 'General';
  if (updates.imagen_url !== undefined) cleanUpdates.imagen_url = updates.imagen_url;
  if (updates.activo !== undefined) cleanUpdates.activo = updates.activo;

  const { data, error } = await supabase
    .from('inventario_usuario')
    .update(cleanUpdates)
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  return normalizeProducto(data as Record<string, unknown>);
}

export async function eliminarProducto(id: string): Promise<void> {
  const userId = await requireUserId();
  const { error } = await supabase
    .from('inventario_usuario')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw new Error(formatSupabaseError(error));
}

export async function registrarMovimientoStock(
  producto: Producto,
  delta: number,
  tipo: TipoMovimiento
): Promise<{ producto: Producto; monto: number }> {
  const userId = await requireUserId();

  const { data: freshRow, error: fetchError } = await supabase
    .from('inventario_usuario')
    .select('*')
    .eq('id', producto.id)
    .eq('user_id', userId)
    .single();

  if (fetchError) throw new Error(formatSupabaseError(fetchError));
  const actual = normalizeProducto(freshRow as Record<string, unknown>);
  const nuevoStock = actual.stock + delta;

  if (nuevoStock < 0) {
    throw new Error(
      `Sin existencias suficientes de "${actual.nombre}" (stock actual: ${actual.stock}).`
    );
  }

  const { data: updatedRow, error: updateError } = await supabase
    .from('inventario_usuario')
    .update({ stock: nuevoStock })
    .eq('id', actual.id)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (updateError) throw new Error(formatSupabaseError(updateError));

  const precioUnitario = getPrecioEfectivo(actual);
  const { error: movError } = await supabase.from('movimientos_usuario').insert({
    user_id: userId,
    inventario_id: actual.id,
    tipo,
    cantidad: Math.abs(delta),
    precio_unitario: precioUnitario,
  });

  if (movError) throw new Error(formatSupabaseError(movError));

  return {
    producto: normalizeProducto(updatedRow as Record<string, unknown>),
    monto: precioUnitario * Math.abs(delta),
  };
}

export async function listarMovimientos(limite = 150): Promise<MovimientoConProducto[]> {
  const userId = await requireUserId();

  const { data, error } = await supabase
    .from('movimientos_usuario')
    .select(
      `
      id,
      user_id,
      inventario_id,
      tipo,
      cantidad,
      precio_unitario,
      created_at,
      producto:inventario_usuario (
        id,
        nombre,
        codigo_barras,
        imagen_url,
        categoria,
        stock
      )
    `
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limite);

  if (error) throw new Error(formatSupabaseError(error));

  return (data ?? []).map((row) => {
    const raw = row as Record<string, unknown>;
    const prodRaw = Array.isArray(raw.producto) ? raw.producto[0] : raw.producto;
    return {
      id: String(raw.id),
      user_id: String(raw.user_id),
      inventario_id: String(raw.inventario_id),
      tipo: raw.tipo as TipoMovimiento,
      cantidad: Number(raw.cantidad),
      precio_unitario:
        raw.precio_unitario !== null && raw.precio_unitario !== undefined
          ? Number(raw.precio_unitario)
          : null,
      created_at: String(raw.created_at),
      producto: prodRaw
        ? {
            id: String((prodRaw as Record<string, unknown>).id),
            nombre: String((prodRaw as Record<string, unknown>).nombre),
            codigo_barras: String((prodRaw as Record<string, unknown>).codigo_barras),
            imagen_url: (prodRaw as Record<string, unknown>).imagen_url
              ? String((prodRaw as Record<string, unknown>).imagen_url)
              : null,
            categoria: String((prodRaw as Record<string, unknown>).categoria || 'General'),
            stock: Number((prodRaw as Record<string, unknown>).stock ?? 0),
          }
        : null,
    };
  });
}

export async function cancelarVentaMovimiento(movimiento: MovimientoConProducto): Promise<void> {
  const userId = await requireUserId();
  if (movimiento.tipo !== 'VENTA') {
    throw new Error('Solo se pueden cancelar movimientos de tipo VENTA.');
  }

  const { data: prodRow, error: prodError } = await supabase
    .from('inventario_usuario')
    .select('id, stock')
    .eq('id', movimiento.inventario_id)
    .eq('user_id', userId)
    .maybeSingle();

  if (prodError) throw new Error(formatSupabaseError(prodError));

  if (prodRow) {
    const nuevoStock = Number(prodRow.stock ?? 0) + Math.abs(movimiento.cantidad);
    const { error: updateError } = await supabase
      .from('inventario_usuario')
      .update({ stock: nuevoStock })
      .eq('id', movimiento.inventario_id)
      .eq('user_id', userId);

    if (updateError) throw new Error(formatSupabaseError(updateError));
  }

  const { error: deleteError } = await supabase
    .from('movimientos_usuario')
    .delete()
    .eq('id', movimiento.id)
    .eq('user_id', userId);

  if (deleteError) throw new Error(formatSupabaseError(deleteError));
}
