import { STORAGE_BUCKET, supabase } from '../lib/supabase';
import {
  getPrecioEfectivo,
  type MovimientoConProducto,
  type Producto,
  type ProductoInsert,
  type ProductoUpdate,
  type TipoMovimiento,
} from '../types/database';

function normalizeProducto(row: Record<string, unknown>): Producto {
  return {
    id: String(row.id),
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

export function formatSupabaseError(error: unknown): string {
  if (!error) return 'Error desconocido.';
  const errObj = error as { code?: string; message?: string; details?: string };
  if (errObj.code === 'PGRST205' || errObj.code === '42P01') {
    return 'Las tablas aún no están creadas en Supabase. Ejecuta el archivo supabase/schema.sql en el SQL Editor de tu proyecto.';
  }
  if (errObj.code === '23505') {
    return 'Ya existe un producto registrado con ese código de barras.';
  }
  if (errObj.code === '42501') {
    return 'Permiso denegado por RLS en Supabase. Verifica las políticas de supabase/schema.sql.';
  }
  return errObj.message || 'No se pudo completar la operación con Supabase.';
}

export async function listarProductos(soloCatalogoPublico = false): Promise<Producto[]> {
  let query = supabase
    .from('productos')
    .select('*')
    .order('created_at', { ascending: false });

  if (soloCatalogoPublico) {
    query = query.eq('activo', true).gt('stock', 0);
  }

  const { data, error } = await query;
  if (error) throw new Error(formatSupabaseError(error));
  return (data ?? []).map((row) => normalizeProducto(row as Record<string, unknown>));
}

export async function buscarPorCodigoBarras(codigoBarras: string): Promise<Producto | null> {
  const cleanCode = codigoBarras.trim();
  const { data, error } = await supabase
    .from('productos')
    .select('*')
    .eq('codigo_barras', cleanCode)
    .maybeSingle();

  if (error) throw new Error(formatSupabaseError(error));
  return data ? normalizeProducto(data as Record<string, unknown>) : null;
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
  const stockInicial = Math.max(0, Math.floor(payload.stock ?? 1));
  const { data, error } = await supabase
    .from('productos')
    .insert({
      codigo_barras: payload.codigo_barras.trim(),
      nombre: payload.nombre.trim(),
      descripcion: payload.descripcion?.trim() || null,
      precio_catalogo: payload.precio_catalogo,
      precio_oferta:
        payload.precio_oferta !== null && payload.precio_oferta !== undefined && payload.precio_oferta > 0
          ? payload.precio_oferta
          : null,
      stock: stockInicial,
      categoria: payload.categoria?.trim() || 'General',
      imagen_url: payload.imagen_url || null,
      activo: payload.activo ?? true,
    })
    .select('*')
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  const creado = normalizeProducto(data as Record<string, unknown>);

  // Registrar entrada inicial si stock > 0
  if (stockInicial > 0) {
    await supabase.from('movimientos').insert({
      producto_id: creado.id,
      tipo: 'ENTRADA',
      cantidad: stockInicial,
      precio_unitario: getPrecioEfectivo(creado),
    });
  }

  return creado;
}

export async function actualizarProducto(id: string, updates: ProductoUpdate): Promise<Producto> {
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
    .from('productos')
    .update(cleanUpdates)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  return normalizeProducto(data as Record<string, unknown>);
}

export async function eliminarProducto(id: string): Promise<void> {
  const { error } = await supabase.from('productos').delete().eq('id', id);
  if (error) throw new Error(formatSupabaseError(error));
}

/**
 * Ajusta el stock de un producto en `delta` (+1, -1, etc.) y registra el movimiento.
 * Valida que el stock resultante nunca sea menor a 0.
 */
export async function registrarMovimientoStock(
  producto: Producto,
  delta: number,
  tipo: TipoMovimiento
): Promise<{ producto: Producto; monto: number }> {
  // Leer stock actualizado en BD para evitar desincronización entre dispositivos
  const { data: freshRow, error: fetchError } = await supabase
    .from('productos')
    .select('*')
    .eq('id', producto.id)
    .single();

  if (fetchError) throw new Error(formatSupabaseError(fetchError));
  const actual = normalizeProducto(freshRow as Record<string, unknown>);
  const nuevoStock = actual.stock + delta;

  if (nuevoStock < 0) {
    throw new Error(`Sin existencias suficientes de "${actual.nombre}" (stock actual: ${actual.stock}).`);
  }

  const { data: updatedRow, error: updateError } = await supabase
    .from('productos')
    .update({ stock: nuevoStock })
    .eq('id', actual.id)
    .select('*')
    .single();

  if (updateError) throw new Error(formatSupabaseError(updateError));

  const precioUnitario = getPrecioEfectivo(actual);
  const { error: movError } = await supabase.from('movimientos').insert({
    producto_id: actual.id,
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
  const { data, error } = await supabase
    .from('movimientos')
    .select(
      `
      id,
      producto_id,
      tipo,
      cantidad,
      precio_unitario,
      created_at,
      producto:productos (
        id,
        nombre,
        codigo_barras,
        imagen_url,
        categoria,
        stock
      )
    `
    )
    .order('created_at', { ascending: false })
    .limit(limite);

  if (error) throw new Error(formatSupabaseError(error));

  return (data ?? []).map((row) => {
    const raw = row as Record<string, unknown>;
    const prodRaw = Array.isArray(raw.producto) ? raw.producto[0] : raw.producto;
    return {
      id: String(raw.id),
      producto_id: String(raw.producto_id),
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

/**
 * Deshace/cancela un movimiento de VENTA (restaura el stock y elimina el registro de movimiento).
 */
export async function cancelarVentaMovimiento(movimiento: MovimientoConProducto): Promise<void> {
  if (movimiento.tipo !== 'VENTA') {
    throw new Error('Solo se pueden cancelar movimientos de tipo VENTA.');
  }

  // Obtener stock actual del producto para restaurar la cantidad vendida
  const { data: prodRow, error: prodError } = await supabase
    .from('productos')
    .select('id, stock')
    .eq('id', movimiento.producto_id)
    .maybeSingle();

  if (prodError) throw new Error(formatSupabaseError(prodError));

  if (prodRow) {
    const nuevoStock = Number(prodRow.stock ?? 0) + Math.abs(movimiento.cantidad);
    const { error: updateError } = await supabase
      .from('productos')
      .update({ stock: nuevoStock })
      .eq('id', movimiento.producto_id);

    if (updateError) throw new Error(formatSupabaseError(updateError));
  }

  const { error: deleteError } = await supabase
    .from('movimientos')
    .delete()
    .eq('id', movimiento.id);

  if (deleteError) throw new Error(formatSupabaseError(deleteError));
}
