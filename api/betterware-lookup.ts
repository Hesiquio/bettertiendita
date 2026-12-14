import { metric } from '@vercel/functions';

const ALLOWED_CATEGORIES = [
  'Cocina',
  'Hogar',
  'Baño',
  'Recámara',
  'Limpieza',
  'Contenedores',
  'General',
] as const;

type AllowedCategory = (typeof ALLOWED_CATEGORIES)[number];

interface BetterwareLookupResult {
  codigo_barras: string | null;
  nombre: string;
  descripcion: string | null;
  precio_catalogo: number;
  precio_oferta: number | null;
  categoria: AllowedCategory;
  imagen_url: string | null;
  imagenes: string[];
  source_url: string;
}

interface ShopifyProduct {
  id: number;
  title: string;
  body_html?: string | null;
  handle: string;
  product_type?: string | null;
  tags?: string | string[];
  variants?: Array<{
    sku?: string | null;
    barcode?: string | null;
    price?: string | number | null;
    compare_at_price?: string | number | null;
  }>;
  images?: Array<{ src?: string | null }>;
  image?: { src?: string | null } | null;
}

const BETTERWARE_BASE = 'https://betterware.com.mx';

function mapBetterwareCategory(rawType: string | null | undefined, tagsText: string, title: string): AllowedCategory {
  const haystack = `${rawType ?? ''} ${tagsText} ${title}`.toLowerCase();
  if (/(limpieza|mop|trapea|escoba|cubeta|lavander)/.test(haystack)) return 'Limpieza';
  if (/(cocina|sart[eé]n|cuchillo|refri|horno|caf[eé]|desayuno|alimento)/.test(haystack)) return 'Cocina';
  if (/(ba[ñn]o|regadera|ducha|wc|inodoro|toalla)/.test(haystack)) return 'Baño';
  if (/(rec[aá]mara|cama|cl[oó]set|ropa|almohada|colch[oó]n|zapatera)/.test(haystack)) return 'Recámara';
  if (/(contenedor|organiza|herm[eé]tic|canasta|caja|almacena|lonchera)/.test(haystack)) return 'Contenedores';
  if (/(hogar|sala|decora|ilumina|l[aá]mpara|entrada|jard[ií]n|mascota)/.test(haystack)) return 'Hogar';
  return 'General';
}

function stripHtml(html: string | null | undefined): string | null {
  if (!html) return null;
  const text = html
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return null;
  return text.length > 210 ? `${text.slice(0, 207).trimEnd()}...` : text;
}

function toOptimizedShopifyImage(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('width', '800');
    return parsed.toString();
  } catch {
    return url;
  }
}

function parsePositivePrice(val: string | number | null | undefined): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = typeof val === 'number' ? val : Number.parseFloat(String(val));
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}

function extractHandleFromInput(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return null;
  }
  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (host !== 'betterware.com.mx' && host !== 'www.betterware.com.mx') {
      throw new Error('UNSUPPORTED_HOST');
    }
    const match = url.pathname.match(/\/products\/([^/?#]+)/i);
    if (!match?.[1]) return null;
    return match[1].replace(/\.json$/i, '');
  } catch (err) {
    if (err instanceof Error && err.message === 'UNSUPPORTED_HOST') throw err;
    return null;
  }
}

async function fetchProductByHandle(handle: string): Promise<ShopifyProduct | null> {
  const safeHandle = encodeURIComponent(handle);
  const res = await fetch(`${BETTERWARE_BASE}/products/${safeHandle}.json`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { product?: ShopifyProduct };
  return json.product ?? null;
}

async function searchHandleByQuery(query: string): Promise<string | null> {
  const url = `${BETTERWARE_BASE}/search/suggest.json?q=${encodeURIComponent(
    query
  )}&resources[type]=product&resources[limit]=6`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;

  const json = (await res.json()) as {
    resources?: {
      results?: {
        products?: Array<{ handle?: string; title?: string }>;
      };
    };
  };

  const products = json.resources?.results?.products ?? [];
  if (products.length === 0) return null;

  const cleanDigits = query.replace(/\D/g, '');
  if (cleanDigits.length >= 4) {
    const exactCode = products.find((p) =>
      p.handle?.toLowerCase().endsWith(`-${cleanDigits}`) ||
      p.handle?.toLowerCase().includes(cleanDigits)
    );
    if (exactCode?.handle) return exactCode.handle;
  }

  return products[0]?.handle ?? null;
}

function normalizeShopifyProduct(product: ShopifyProduct): BetterwareLookupResult {
  const variant = product.variants?.[0];
  const price = parsePositivePrice(variant?.price) ?? 0;
  const compareAt = parsePositivePrice(variant?.compare_at_price);

  let precioCatalogo = price;
  let precioOferta: number | null = null;
  if (compareAt && compareAt > price && price > 0) {
    precioCatalogo = compareAt;
    precioOferta = price;
  }

  // Extraer código SKU o código numérico al final del handle (ej. facil-mop-22463 -> 22463)
  let codigo = variant?.sku?.trim() || variant?.barcode?.trim() || null;
  if (!codigo) {
    const handleCode = product.handle.match(/(\d{4,6})$/);
    if (handleCode) codigo = handleCode[1];
  }

  const tagsText = Array.isArray(product.tags) ? product.tags.join(' ') : String(product.tags ?? '');

  const rawImages: string[] = [];
  if (Array.isArray(product.images)) {
    for (const img of product.images) {
      if (img?.src) rawImages.push(toOptimizedShopifyImage(img.src));
    }
  }
  if (rawImages.length === 0 && product.image?.src) {
    rawImages.push(toOptimizedShopifyImage(product.image.src));
  }

  const imagenes = Array.from(new Set(rawImages)).slice(0, 6);

  return {
    codigo_barras: codigo,
    nombre: product.title.trim(),
    descripcion: stripHtml(product.body_html),
    precio_catalogo: precioCatalogo,
    precio_oferta: precioOferta,
    categoria: mapBetterwareCategory(product.product_type, tagsText, product.title),
    imagen_url: imagenes[0] ?? null,
    imagenes,
    source_url: `${BETTERWARE_BASE}/products/${product.handle}`,
  };
}

export async function GET(request: Request): Promise<Response> {
  const startedAt = performance.now();
  let outcome: 'success' | 'not_found' | 'bad_request' | 'error' = 'error';

  try {
    const { searchParams } = new URL(request.url);
    const query = (searchParams.get('query') ?? searchParams.get('url') ?? '').trim();

    if (!query || query.length > 500) {
      outcome = 'bad_request';
      return Response.json(
        { error: 'Ingresa un enlace de betterware.com.mx, un código o nombre de producto.' },
        { status: 400 }
      );
    }

    let handle: string | null = null;
    try {
      handle = extractHandleFromInput(query);
    } catch (err) {
      if (err instanceof Error && err.message === 'UNSUPPORTED_HOST') {
        outcome = 'bad_request';
        return Response.json(
          { error: 'Por ahora solo se admiten enlaces de betterware.com.mx (o escribe el código/nombre).' },
          { status: 400 }
        );
      }
    }

    if (!handle) {
      handle = await searchHandleByQuery(query);
    }

    if (!handle) {
      outcome = 'not_found';
      return Response.json(
        { error: 'No encontramos ese producto en el catálogo web de Betterware.' },
        { status: 404 }
      );
    }

    const product = await fetchProductByHandle(handle);
    if (!product) {
      outcome = 'not_found';
      return Response.json(
        { error: 'No se pudo cargar la ficha del producto en Betterware.' },
        { status: 404 }
      );
    }

    const data = normalizeShopifyProduct(product);
    outcome = 'success';

    return Response.json(
      { data },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      }
    );
  } catch (err) {
    console.error('[betterware-lookup] Unexpected error:', err);
    return Response.json(
      { error: 'Error al consultar el catálogo web de Betterware.' },
      { status: 502 }
    );
  } finally {
    metric('betterware_lookup.requests', 1, { outcome });
    metric('betterware_lookup.duration_ms', Math.round(performance.now() - startedAt), {
      outcome,
    });
  }
}
