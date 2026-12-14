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

interface ExtractedCatalogProduct {
  codigo_barras: string | null;
  nombre: string | null;
  precio_catalogo: number | null;
  precio_oferta: number | null;
  categoria: AllowedCategory;
  descripcion: string | null;
}

const SYSTEM_PROMPT = `Eres un asistente experto en digitalizar páginas de catálogos de productos para el hogar (especialmente estilo Betterware México).
Analiza la imagen del catálogo y devuelve EXCLUSIVAMENTE un JSON válido con estos campos exactos:
{
  "codigo_barras": string | null,
  "nombre": string | null,
  "precio_catalogo": number | null,
  "precio_oferta": number | null,
  "categoria": "Cocina" | "Hogar" | "Baño" | "Recámara" | "Limpieza" | "Contenedores" | "General",
  "descripcion": string | null
}

Reglas críticas para catálogos Betterware:
1. "nombre": Nombre principal del producto (ej. "Fácil Mop"). No incluyas marcas de agua como "FAVORITO 2026".
2. "codigo_barras": El código principal del producto (normalmente 4 a 6 dígitos junto al precio principal o recuadro rojo, ej. "22463", o código EAN/UPC si aparece). Si hay dos códigos promocionales del mismo producto, elige el primero/principal (el de arriba). NO pongas códigos de repuestos secundarios (como los recuadros de "Repuestos").
3. "precio_catalogo": El precio normal/regular más alto del producto principal (ej. 850). NO lo confundas con montos de compra mínima ("al comprar $400") ni con precios de repuestos.
4. "precio_oferta": Si hay un precio promocional/rojo más bajo del producto principal (ej. 559 en "$559*"), pon ese número; si no hay oferta clara, pon null.
5. "categoria": Elige EXACTAMENTE una de estas opciones: "Cocina", "Hogar", "Baño", "Recámara", "Limpieza", "Contenedores", "General". (Ej: trapeadores/mops/escobas -> "Limpieza", organizadores/botes herméticos -> "Contenedores").
6. "descripcion": Resumen útil y breve en español (máximo 150 caracteres) con capacidad, medidas, materiales o qué incluye (ej. "5 L · Mango 1.2 m, cubeta 45×26×21 cm. Polipropileno, acero y microfibra. Incluye repuesto.").
7. Si un campo no se puede leer con seguridad, devuelve null. Nunca inventes precios.`;

function sanitizeNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.round(value * 100) / 100;
  }
  if (typeof value === 'string') {
    const cleaned = value.replace(/[^0-9.]/g, '');
    const parsed = Number.parseFloat(cleaned);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.round(parsed * 100) / 100;
    }
  }
  return null;
}

function sanitizeCategory(value: unknown): AllowedCategory {
  if (typeof value === 'string') {
    const match = ALLOWED_CATEGORIES.find(
      (cat) => cat.toLowerCase() === value.trim().toLowerCase()
    );
    if (match) return match;
  }
  return 'General';
}

function parseJsonFromModelText(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;
  return JSON.parse(jsonSlice) as Record<string, unknown>;
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();
  let outcome: 'success' | 'bad_request' | 'auth_error' | 'upstream_error' = 'upstream_error';

  try {
    const body = (await request.json().catch(() => null)) as {
      imageDataUrl?: string;
    } | null;

    const imageDataUrl = body?.imageDataUrl;
    if (
      typeof imageDataUrl !== 'string' ||
      !imageDataUrl.startsWith('data:image/') ||
      imageDataUrl.length > 4_000_000
    ) {
      outcome = 'bad_request';
      return Response.json(
        { error: 'Envía una imagen válida del catálogo (máx. 4 MB).' },
        { status: 400 }
      );
    }

    const token =
      process.env.AI_GATEWAY_API_KEY ||
      request.headers.get('x-vercel-oidc-token') ||
      process.env.VERCEL_OIDC_TOKEN;

    if (!token) {
      outcome = 'auth_error';
      return Response.json(
        {
          error:
            'El lector inteligente de catálogos requiere ejecutarse en Vercel (OIDC) o configurar AI_GATEWAY_API_KEY.',
        },
        { status: 503 }
      );
    }

    const model = process.env.AI_GATEWAY_MODEL || 'google/gemini-2.5-flash';

    const gatewayRes = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: SYSTEM_PROMPT,
          },
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Extrae los datos del producto principal de esta página de catálogo en JSON.',
              },
              {
                type: 'image_url',
                image_url: { url: imageDataUrl },
              },
            ],
          },
        ],
      }),
    });

    if (!gatewayRes.ok) {
      const errText = await gatewayRes.text().catch(() => '');
      console.error('[extract-catalog] AI Gateway error:', gatewayRes.status, errText.slice(0, 300));
      outcome = gatewayRes.status === 401 || gatewayRes.status === 403 ? 'auth_error' : 'upstream_error';
      return Response.json(
        {
          error:
            gatewayRes.status === 402
              ? 'Sin créditos disponibles en Vercel AI Gateway para analizar esta foto.'
              : 'No se pudo analizar la foto del catálogo en este momento. Puedes llenar los campos manualmente.',
        },
        { status: 502 }
      );
    }

    const gatewayJson = (await gatewayRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const rawContent = gatewayJson.choices?.[0]?.message?.content;
    if (!rawContent) {
      return Response.json(
        { error: 'La IA no devolvió datos legibles para esta imagen.' },
        { status: 502 }
      );
    }

    const parsed = parseJsonFromModelText(rawContent);

    let precioCatalogo = sanitizeNumber(parsed.precio_catalogo);
    let precioOferta = sanitizeNumber(parsed.precio_oferta);

    // Asegurar consistencia si la oferta quedó mayor o igual al precio de catálogo
    if (precioCatalogo && precioOferta && precioOferta >= precioCatalogo) {
      const high = Math.max(precioCatalogo, precioOferta);
      const low = Math.min(precioCatalogo, precioOferta);
      precioCatalogo = high;
      precioOferta = low < high ? low : null;
    } else if (!precioCatalogo && precioOferta) {
      precioCatalogo = precioOferta;
      precioOferta = null;
    }

    const result: ExtractedCatalogProduct = {
      codigo_barras:
        typeof parsed.codigo_barras === 'string' && parsed.codigo_barras.trim()
          ? parsed.codigo_barras.trim().replace(/\s+/g, '')
          : typeof parsed.codigo_barras === 'number'
            ? String(parsed.codigo_barras)
            : null,
      nombre:
        typeof parsed.nombre === 'string' && parsed.nombre.trim()
          ? parsed.nombre.trim().slice(0, 120)
          : null,
      precio_catalogo: precioCatalogo,
      precio_oferta: precioOferta,
      categoria: sanitizeCategory(parsed.categoria),
      descripcion:
        typeof parsed.descripcion === 'string' && parsed.descripcion.trim()
          ? parsed.descripcion.trim().slice(0, 220)
          : null,
    };

    outcome = 'success';
    return Response.json({ data: result }, { status: 200 });
  } catch (err) {
    console.error('[extract-catalog] Unexpected error:', err);
    return Response.json(
      { error: 'Ocurrió un error al procesar la imagen del catálogo.' },
      { status: 500 }
    );
  } finally {
    metric('catalog_extract.requests', 1, { outcome });
    metric('catalog_extract.duration_ms', Math.round(performance.now() - startedAt), {
      outcome,
    });
  }
}
