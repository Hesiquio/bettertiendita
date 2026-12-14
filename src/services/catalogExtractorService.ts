import { extractCatalogWithLocalOcr } from '../utils/betterwareOcrFallback';

export interface ExtractedCatalogData {
  codigo_barras: string | null;
  nombre: string | null;
  precio_catalogo: number | null;
  precio_oferta: number | null;
  categoria: string;
  descripcion: string | null;
}

export interface CatalogExtractionResult {
  data: ExtractedCatalogData;
  source: 'ai' | 'ocr';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('No se pudo leer la imagen para analizarla.'));
    };
    reader.onerror = () => reject(new Error('No se pudo convertir la imagen.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Extrae campos del catálogo usando primero la IA en /api/extract-catalog
 * y, si no está configurada o sin conexión, ejecuta OCR gratuito en el navegador.
 */
export async function extractCatalogProductFromBlob(
  blob: Blob
): Promise<CatalogExtractionResult> {
  try {
    const imageDataUrl = await blobToDataUrl(blob);
    const response = await fetch('/api/extract-catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl }),
    });

    const contentType = response.headers.get('content-type') ?? '';
    if (response.ok && contentType.includes('application/json')) {
      const payload = (await response.json()) as { data?: ExtractedCatalogData };
      if (payload.data) {
        return { data: payload.data, source: 'ai' };
      }
    }
  } catch {
    // Continuar con fallback OCR local
  }

  const ocrData = await extractCatalogWithLocalOcr(blob);
  return { data: ocrData, source: 'ocr' };
}
