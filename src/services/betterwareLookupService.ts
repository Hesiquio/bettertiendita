export interface BetterwareWebProduct {
  codigo_barras: string | null;
  nombre: string;
  descripcion: string | null;
  precio_catalogo: number;
  precio_oferta: number | null;
  categoria: string;
  imagen_url: string | null;
  imagenes: string[];
  source_url: string;
}

/**
 * Consulta la ficha oficial de Betterware México por URL completa
 * (ej. https://betterware.com.mx/products/facil-mop-22463), por código (22463) o por nombre.
 */
export async function lookupBetterwareProduct(
  queryOrUrl: string
): Promise<BetterwareWebProduct> {
  const clean = queryOrUrl.trim();
  if (!clean) {
    throw new Error('Pega un enlace de Betterware o escribe un código/nombre.');
  }

  const res = await fetch(
    `/api/betterware-lookup?query=${encodeURIComponent(clean)}`
  );

  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'La búsqueda web de Betterware requiere ejecutarse en Vercel (o con `vercel dev`).'
    );
  }

  const payload = (await res.json()) as {
    data?: BetterwareWebProduct;
    error?: string;
  };

  if (!res.ok || !payload.data) {
    throw new Error(
      payload.error || 'No encontramos ese producto en Betterware.com.mx.'
    );
  }

  return payload.data;
}
