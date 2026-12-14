export interface CompressedImageResult {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
}

/**
 * Comprime y redimensiona una imagen en el navegador a un ancho máximo (por defecto 800px)
 * antes de subirla a Supabase Storage para ahorrar datos móviles y acelerar descargas.
 */
export async function compressImage(
  file: File,
  maxWidth = 800,
  quality = 0.82
): Promise<CompressedImageResult> {
  let bitmap: ImageBitmap | null = null;
  let imgElement: HTMLImageElement | null = null;
  let sourceWidth = 0;
  let sourceHeight = 0;

  if (typeof createImageBitmap === 'function') {
    try {
      bitmap = await createImageBitmap(file);
      sourceWidth = bitmap.width;
      sourceHeight = bitmap.height;
    } catch {
      bitmap = null;
    }
  }

  if (!bitmap) {
    imgElement = await loadImageFromFile(file);
    sourceWidth = imgElement.naturalWidth;
    sourceHeight = imgElement.naturalHeight;
  }

  const ratio = sourceWidth > maxWidth ? maxWidth / sourceWidth : 1;
  const targetWidth = Math.max(1, Math.round(sourceWidth * ratio));
  const targetHeight = Math.max(1, Math.round(sourceHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap?.close();
    throw new Error('No se pudo inicializar el lienzo para comprimir la imagen.');
  }

  // Fondo blanco limpio para evitar fondos negros si la imagen original era PNG transparente
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (bitmap) {
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();
  } else if (imgElement) {
    ctx.drawImage(imgElement, 0, 0, targetWidth, targetHeight);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('No se pudo comprimir la fotografía.'));
      },
      'image/jpeg',
      quality
    );
  });

  const previewUrl = URL.createObjectURL(blob);
  return { blob, previewUrl, width: targetWidth, height: targetHeight };
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer el archivo de imagen seleccionado.'));
    };
    img.src = objectUrl;
  });
}
