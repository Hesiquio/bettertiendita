import type { ExtractedCatalogData } from '../services/catalogExtractorService';

const CATEGORY_KEYWORDS: Array<{ category: string; keywords: RegExp }> = [
  {
    category: 'Limpieza',
    keywords: /\b(mop|trapea|trapeador|escoba|cubeta|microfibra|limpia|jab[oó]n|cepillo|recogedor|escurridor|jalador)\b/i,
  },
  {
    category: 'Cocina',
    keywords: /\b(cocina|sart[eé]n|cuchillo|licua|picador|molde|horno|refri|refrigerador|especiero|estufa|fregadero|vajilla|taza|vaso)\b/i,
  },
  {
    category: 'Baño',
    keywords: /\b(ba[ñn]o|regadera|ducha|wc|inodoro|toalla|jabonera|cortina|lavabo|shampoo)\b/i,
  },
  {
    category: 'Contenedores',
    keywords: /\b(contenedor|herm[eé]tic|organizador|canasta|caja|bote|lonchera|tupper|bolsa|almacena|despensa)\b/i,
  },
  {
    category: 'Recámara',
    keywords: /\b(rec[aá]mara|cama|almohada|colch[oó]n|cl[oó]set|ropa|gancho|zapatera|bur[oó]|s[aá]bana)\b/i,
  },
  {
    category: 'Hogar',
    keywords: /\b(hogar|sala|l[aá]mpara|ventilador|tapete|puerta|ventana|decora|mesa|silla|cortina)\b/i,
  },
];

function inferCategory(text: string): string {
  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.keywords.test(text)) return rule.category;
  }
  return 'General';
}

const NOISE_LINE_RE =
  /^(favorito|nuevo|oferta|repuestos?|enjuaga|exprime|gira|precio rojo|al comprar|ultra|palanca|\$|\d+\s*$)/i;

/**
 * Parsea texto OCR en español de una página de catálogo Betterware/distribuidora.
 */
export function parseBetterwareOcrText(rawText: string): ExtractedCatalogData {
  const normalized = rawText.replace(/\r/g, '\n');
  const lines = normalized
    .split('\n')
    .map((l) => l.replace(/[|“”"•]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  // 1. Código de producto (5 dígitos típicos de Betterware, evitando años 2020-2030)
  let codigoBarras: string | null = null;
  const codeMatches = normalized.match(/\b(\d{5})\b/g) ?? [];
  for (const code of codeMatches) {
    const n = Number(code);
    if (n >= 10000 && n <= 99999) {
      codigoBarras = code;
      break;
    }
  }
  if (!codigoBarras) {
    const eanMatch = normalized.match(/\b(\d{8}|\d{12,13})\b/);
    if (eanMatch) codigoBarras = eanMatch[1];
  }

  // 2. Precios: soporta "$850", "$559*" y también "$" seguido de salto de línea "850"
  const priceValues: number[] = [];
  const priceRegex = /\$\s*(?:\n\s*)?(\d{2,5}(?:[.,]\d{2})?)/g;
  let match: RegExpExecArray | null;
  while ((match = priceRegex.exec(normalized)) !== null) {
    // Evitar montos de compra mínima tipo "al comprar $400"
    const contextBefore = normalized.slice(Math.max(0, match.index - 22), match.index).toLowerCase();
    if (contextBefore.includes('comprar') || contextBefore.includes('mínim')) continue;

    const val = Number.parseFloat(match[1].replace(',', '.'));
    if (Number.isFinite(val) && val >= 15 && val <= 25000) {
      priceValues.push(Math.round(val * 100) / 100);
    }
  }

  const uniquePrices = Array.from(new Set(priceValues));
  let precioCatalogo: number | null = null;
  let precioOferta: number | null = null;

  if (uniquePrices.length >= 2) {
    // Tomar los dos primeros precios detectados en la parte superior del catálogo
    const topTwo = uniquePrices.slice(0, 2);
    const maxP = Math.max(...topTwo);
    const minP = Math.min(...topTwo);
    precioCatalogo = maxP;
    precioOferta = minP < maxP ? minP : null;
  } else if (uniquePrices.length === 1) {
    precioCatalogo = uniquePrices[0];
  }

  // 3. Nombre del producto: primera línea limpia con letras antes del primer precio
  let nombre: string | null = null;
  for (const line of lines.slice(0, 8)) {
    const cleaned = line.replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñÜü0-9°\s-]/g, '').trim();
    if (cleaned.length < 3 || cleaned.length > 48) continue;
    if (NOISE_LINE_RE.test(cleaned)) continue;
    if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]{3,}/.test(cleaned)) continue;
    // Ignorar encabezados en puras mayúsculas largas que suelen ser eslóganes ("TRAPEA SIN AGACHARTE")
    if (cleaned === cleaned.toUpperCase() && cleaned.length > 14) continue;
    nombre = cleaned;
    break;
  }

  // 4. Descripción / especificaciones (capacidad, medidas, materiales, "Incluye...")
  const specLines = lines.filter((line) =>
    /(\b\d+\s*(?:L|ml|cm|m|kg|g|pzas?|piezas?)\b|incluye|microfibra|polipropileno|acero|silic[oó]n|pl[aá]stico|aluminio)/i.test(
      line
    )
  );
  const descripcion =
    specLines.length > 0
      ? specLines
          .slice(-2)
          .join(' · ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 180)
      : null;

  const categoria = inferCategory(`${nombre ?? ''} ${rawText}`);

  return {
    codigo_barras: codigoBarras,
    nombre,
    precio_catalogo: precioCatalogo,
    precio_oferta: precioOferta,
    categoria,
    descripcion,
  };
}

/**
 * Ejecuta OCR en español localmente en el navegador (lazy-loaded) cuando la IA remota no está disponible.
 */
export async function extractCatalogWithLocalOcr(blob: Blob): Promise<ExtractedCatalogData> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('spa');
  try {
    const {
      data: { text },
    } = await worker.recognize(blob);
    return parseBetterwareOcrText(text);
  } finally {
    await worker.terminate();
  }
}
