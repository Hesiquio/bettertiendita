export type TipoMovimiento = 'ENTRADA' | 'VENTA' | 'AJUSTE';

export const CATEGORIAS = [
  'Cocina',
  'Hogar',
  'Baño',
  'Recámara',
  'Limpieza',
  'Contenedores',
  'General',
] as const;

export type CategoriaProducto = (typeof CATEGORIAS)[number] | string;

export interface PerfilTienda {
  id: string;
  slug: string;
  nombre_tienda: string;
  whatsapp: string | null;
  created_at: string;
}

/** Ficha compartida en el Banco Global (reutilizable por todas las usuarias) */
export interface ProductoGlobal {
  id: string;
  codigo_barras: string;
  nombre: string;
  descripcion: string | null;
  precio_sugerido: number;
  precio_oferta_sugerido: number | null;
  categoria: string;
  imagen_url: string | null;
  creado_por: string | null;
  created_at: string;
}

/** Producto en el inventario privado y personalizable de cada usuaria */
export interface Producto {
  id: string;
  user_id: string;
  catalogo_id: string | null;
  codigo_barras: string;
  nombre: string;
  descripcion: string | null;
  precio_catalogo: number;
  precio_oferta: number | null;
  stock: number;
  categoria: string;
  imagen_url: string | null;
  activo: boolean;
  created_at: string;
}

export interface ProductoInsert {
  catalogo_id?: string | null;
  codigo_barras: string;
  nombre: string;
  descripcion?: string | null;
  precio_catalogo: number;
  precio_oferta?: number | null;
  stock?: number;
  categoria?: string;
  imagen_url?: string | null;
  activo?: boolean;
  /** Si true (default), también aporta la ficha/foto al Banco Global si no existe */
  compartirEnBancoGlobal?: boolean;
}

export interface ProductoUpdate {
  codigo_barras?: string;
  nombre?: string;
  descripcion?: string | null;
  precio_catalogo?: number;
  precio_oferta?: number | null;
  stock?: number;
  categoria?: string;
  imagen_url?: string | null;
  activo?: boolean;
}

export interface Movimiento {
  id: string;
  user_id: string;
  inventario_id: string;
  tipo: TipoMovimiento;
  cantidad: number;
  precio_unitario: number | null;
  created_at: string;
}

export interface MovimientoConProducto extends Movimiento {
  producto: Pick<
    Producto,
    'id' | 'nombre' | 'codigo_barras' | 'imagen_url' | 'categoria' | 'stock'
  > | null;
}

export function getPrecioEfectivo(
  producto: Pick<Producto, 'precio_catalogo' | 'precio_oferta'>
): number {
  if (
    producto.precio_oferta !== null &&
    producto.precio_oferta !== undefined &&
    producto.precio_oferta > 0
  ) {
    return Number(producto.precio_oferta);
  }
  return Number(producto.precio_catalogo);
}

export function tieneOferta(
  producto: Pick<Producto, 'precio_catalogo' | 'precio_oferta'>
): boolean {
  return (
    producto.precio_oferta !== null &&
    producto.precio_oferta !== undefined &&
    Number(producto.precio_oferta) > 0 &&
    Number(producto.precio_oferta) < Number(producto.precio_catalogo)
  );
}
