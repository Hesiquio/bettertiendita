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

function normalizeExtracted(parsed: Record<string, unknown>): ExtractedCatalogProduct {
  let precioCatalogo = sanitizeNumber(parsed.precio_catalogo);
  let precioOferta = sanitizeNumber(parsed.precio_oferta);

  if (precioCatalogo && precioOferta && precioOferta >= precioCatalogo) {
    const high = Math.max(precioCatalogo, precioOferta);
    const low = Math.min(precioCatalogo, precioOferta);
    precioCatalogo = high;
    precioOferta = low < high ? low : null;
  } else if (!precioCatalogo && precioOferta) {
    precioCatalogo = precioOferta;
    precioOferta = null;
  }

  return {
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
}

async function callGeminiDirect(imageDataUrl: string, apiKey: string): Promise<string> {
  const match = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) throw new Error('Formato de imagen inválido.');
  const [, mimeType, base64Data] = match;

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: 'Extrae los datos del producto principal de esta página de catálogo en JSON.',
            },
            { inlineData: { mimeType, data: base64Data } },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini API ${res.status}: ${errText.slice(0, 200)}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini API no devolvió contenido.');
  return text;
}

async function callVercelAiGateway(imageDataUrl: string, token: string): Promise<string> {
  const model = process.env.AI_GATEWAY_MODEL || 'google/gemini-2.5-flash';
  const res = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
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
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Extrae los datos del producto principal de esta página de catálogo en JSON.',
            },
            { type: 'image_url', image_url: { url: imageDataUrl } },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`AI Gateway ${res.status}: ${errText.slice(0, 200)}`);
  }

  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = json.choices?.[0]?.message?.content;
  if (!text) throw new Error('AI Gateway no devolvió contenido.');
  return text;
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();
  let outcome: 'success' | 'bad_request' | 'fallback_ocr' | 'error' = 'error';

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

    const geminiApiKey = process.env.GEMINI_API_KEY;
    const gatewayToken =
      process.env.AI_GATEWAY_API_KEY ||
      request.headers.get('x-vercel-oidc-token') ||
      process.env.VERCEL_OIDC_TOKEN;

    let rawContent: string | null = null;

    if (geminiApiKey) {
      try {
        rawContent = await callGeminiDirect(imageDataUrl, geminiApiKey);
      } catch (err) {
        console.warn('[extract-catalog] Gemini direct failed:', err);
      }
    }

    if (!rawContent && gatewayToken) {
      try {
        rawContent = await callVercelAiGateway(imageDataUrl, gatewayToken);
      } catch (err) {
        console.warn('[extract-catalog] AI Gateway unavailable:', err);
      }
    }

    if (!rawContent) {
      outcome = 'fallback_ocr';
      return Response.json(
        {
          fallback: true,
          error: 'IA remota no activa aún; usando lector OCR local en el navegador.',
        },
        { status: 503 }
      );
    }

    const parsed = parseJsonFromModelText(rawContent);
    const result = normalizeExtracted(parsed);

    outcome = 'success';
    return Response.json({ data: result, source: 'ai' }, { status: 200 });
  } catch (err) {
    console.error('[extract-catalog] Unexpected error:', err);
    return Response.json(
      { fallback: true, error: 'Error al analizar con IA remota.' },
      { status: 500 }
    );
  } finally {
    metric('catalog_extract.requests', 1, { outcome });
    metric('catalog_extract.duration_ms', Math.round(performance.now() - startedAt), {
      outcome,
    });
  }
}
