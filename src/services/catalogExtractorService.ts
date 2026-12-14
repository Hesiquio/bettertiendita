export interface ExtractedCatalogData {
  codigo_barras: string | null;
  nombre: string | null;
  precio_catalogo: number | null;
  precio_oferta: number | null;
  categoria: string;
  descripcion: string | null;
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
 * Envía una foto o captura de página de catálogo al endpoint /api/extract-catalog
 * para autollenar código, nombre, precio catálogo, precio oferta, categoría y descripción.
 */
export async function extractCatalogProductFromBlob(
  blob: Blob
): Promise<ExtractedCatalogData> {
  const imageDataUrl = await blobToDataUrl(blob);

  const response = await fetch('/api/extract-catalog', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageDataUrl }),
  });

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'El lector de catálogo con IA solo está activo en el despliegue de Vercel (o con `vercel dev`).'
    );
  }

  const payload = (await response.json()) as {
    data?: ExtractedCatalogData;
    error?: string;
  };

  if (!response.ok || !payload.data) {
    throw new Error(
      payload.error || 'No se pudieron detectar campos de esta imagen del catálogo.'
    );
  }

  return payload.data;
}
