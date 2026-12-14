import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookOpen,
  Camera,
  CheckCircle2,
  Globe,
  ImagePlus,
  Link2,
  Loader2,
  PackageCheck,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { CATEGORIAS, type Producto, type ProductoGlobal } from '../types/database';
import { compressImage } from '../utils/imageCompressor';
import {
  lookupBetterwareProduct,
  type BetterwareWebProduct,
} from '../services/betterwareLookupService';
import { extractCatalogProductFromBlob } from '../services/catalogExtractorService';
import {
  actualizarProducto,
  crearProducto,
  subirImagenProducto,
} from '../services/inventoryService';

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  initialBarcode?: string;
  globalTemplate?: ProductoGlobal | null;
  betterwareTemplate?: BetterwareWebProduct | null;
  productToEdit?: Producto | null;
  onSaved: (producto: Producto, isNew: boolean) => void;
}

export function ProductFormModal({
  open,
  onClose,
  initialBarcode = '',
  globalTemplate = null,
  betterwareTemplate = null,
  productToEdit = null,
  onSaved,
}: ProductFormModalProps) {
  const isEditing = Boolean(productToEdit);
  const idPrefix = useId();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const catalogCameraInputRef = useRef<HTMLInputElement>(null);
  const catalogGalleryInputRef = useRef<HTMLInputElement>(null);

  const [codigoBarras, setCodigoBarras] = useState('');
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [precioCatalogo, setPrecioCatalogo] = useState('');
  const [precioOferta, setPrecioOferta] = useState('');
  const [stock, setStock] = useState('1');
  const [categoria, setCategoria] = useState<string>('Cocina');
  const [activo, setActivo] = useState(true);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(null);
  const [officialImages, setOfficialImages] = useState<string[]>([]);
  const [betterwareQuery, setBetterwareQuery] = useState('');
  const [searchingBetterware, setSearchingBetterware] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [analyzingCatalog, setAnalyzingCatalog] = useState(false);
  const [catalogNotice, setCatalogNotice] = useState<{
    type: 'success' | 'warning';
    text: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const applyBetterwareProduct = (bw: BetterwareWebProduct, keepExistingBarcode = false) => {
    if ((!keepExistingBarcode || !codigoBarras.trim()) && bw.codigo_barras) {
      setCodigoBarras(bw.codigo_barras);
    }
    if (bw.nombre) setNombre(bw.nombre);
    if (bw.descripcion) setDescripcion(bw.descripcion);
    if (bw.precio_catalogo > 0) setPrecioCatalogo(String(bw.precio_catalogo));
    if (bw.precio_oferta !== null) setPrecioOferta(String(bw.precio_oferta));
    if (bw.categoria && CATEGORIAS.includes(bw.categoria as (typeof CATEGORIAS)[number])) {
      setCategoria(bw.categoria);
    }
    if (bw.imagen_url) {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
      setPendingBlob(null);
      setExistingImageUrl(bw.imagen_url);
      setPreviewUrl(bw.imagen_url);
    }
    setOfficialImages(bw.imagenes ?? []);
  };

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setCatalogNotice(null);
    setPendingBlob(null);
    setBetterwareQuery('');
    setOfficialImages([]);

    if (productToEdit) {
      setCodigoBarras(productToEdit.codigo_barras);
      setNombre(productToEdit.nombre);
      setDescripcion(productToEdit.descripcion ?? '');
      setPrecioCatalogo(String(productToEdit.precio_catalogo));
      setPrecioOferta(
        productToEdit.precio_oferta !== null ? String(productToEdit.precio_oferta) : ''
      );
      setStock(String(productToEdit.stock));
      setCategoria(productToEdit.categoria || 'General');
      setActivo(productToEdit.activo);
      setExistingImageUrl(productToEdit.imagen_url);
      setPreviewUrl(productToEdit.imagen_url);
    } else if (globalTemplate) {
      setCodigoBarras(globalTemplate.codigo_barras || initialBarcode);
      setNombre(globalTemplate.nombre);
      setDescripcion(globalTemplate.descripcion ?? '');
      setPrecioCatalogo(String(globalTemplate.precio_sugerido));
      setPrecioOferta(
        globalTemplate.precio_oferta_sugerido !== null
          ? String(globalTemplate.precio_oferta_sugerido)
          : ''
      );
      setStock('1');
      setCategoria(globalTemplate.categoria || 'General');
      setActivo(true);
      setExistingImageUrl(globalTemplate.imagen_url);
      setPreviewUrl(globalTemplate.imagen_url);
    } else if (betterwareTemplate) {
      setCodigoBarras(initialBarcode || betterwareTemplate.codigo_barras || '');
      setNombre(betterwareTemplate.nombre);
      setDescripcion(betterwareTemplate.descripcion ?? '');
      setPrecioCatalogo(
        betterwareTemplate.precio_catalogo > 0 ? String(betterwareTemplate.precio_catalogo) : ''
      );
      setPrecioOferta(
        betterwareTemplate.precio_oferta !== null ? String(betterwareTemplate.precio_oferta) : ''
      );
      setStock('1');
      setCategoria(betterwareTemplate.categoria || 'General');
      setActivo(true);
      setExistingImageUrl(betterwareTemplate.imagen_url);
      setPreviewUrl(betterwareTemplate.imagen_url);
      setOfficialImages(betterwareTemplate.imagenes ?? []);
      setCatalogNotice({
        type: 'success',
        text: '¡Ficha importada desde betterware.com.mx! Foto HD oficial lista (0 KB en Storage).',
      });
    } else {
      setCodigoBarras(initialBarcode);
      setNombre('');
      setDescripcion('');
      setPrecioCatalogo('');
      setPrecioOferta('');
      setStock('1');
      setCategoria('Cocina');
      setActivo(true);
      setExistingImageUrl(null);
      setPreviewUrl(null);
    }
  }, [open, initialBarcode, globalTemplate, betterwareTemplate, productToEdit]);

  // Limpiar URL temporal de vista previa al desmontar o cambiar
  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleImagePicked = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFormError(null);
    setCompressing(true);
    try {
      const compressed = await compressImage(file, 800, 0.82);
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
      setPendingBlob(compressed.blob);
      setPreviewUrl(compressed.previewUrl);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    } finally {
      setCompressing(false);
    }
  };

  /**
   * Toma una foto o captura de página del catálogo, la analiza con IA para llenar
   * automáticamente los campos y además la deja lista como foto del producto.
   */
  const handleCatalogImagePicked = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFormError(null);
    setCatalogNotice(null);
    setAnalyzingCatalog(true);

    try {
      // 1) Versión nítida de 1080px para lectura precisa de precios y letras pequeñas
      const forAi = await compressImage(file, 1080, 0.86);
      // 2) Versión ligera de 800px para guardar en Supabase Storage como foto del producto
      const forStorage = await compressImage(file, 800, 0.82);

      // Revocar preview de AI (no se usa en pantalla)
      URL.revokeObjectURL(forAi.previewUrl);

      // Si aún no hay foto seleccionada (o estamos registrando uno nuevo), usar esta captura
      if (!previewUrl || !isEditing) {
        if (previewUrl && previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(previewUrl);
        }
        setPendingBlob(forStorage.blob);
        setPreviewUrl(forStorage.previewUrl);
      } else {
        URL.revokeObjectURL(forStorage.previewUrl);
      }

      const { data: extracted, source } = await extractCatalogProductFromBlob(forAi.blob);
      let filledCount = 0;

      // Respetar el código si ya vino escaneado de la caja; si estaba vacío, autollenar
      if (!codigoBarras.trim() && extracted.codigo_barras) {
        setCodigoBarras(extracted.codigo_barras);
        filledCount += 1;
      }
      if (extracted.nombre) {
        setNombre(extracted.nombre);
        filledCount += 1;
      }
      if (extracted.precio_catalogo !== null) {
        setPrecioCatalogo(String(extracted.precio_catalogo));
        filledCount += 1;
      }
      if (extracted.precio_oferta !== null) {
        setPrecioOferta(String(extracted.precio_oferta));
        filledCount += 1;
      }
      if (extracted.categoria && CATEGORIAS.includes(extracted.categoria as (typeof CATEGORIAS)[number])) {
        setCategoria(extracted.categoria);
        filledCount += 1;
      }
      if (extracted.descripcion) {
        setDescripcion(extracted.descripcion);
        filledCount += 1;
      }

      if (filledCount > 0) {
        setCatalogNotice({
          type: 'success',
          text:
            source === 'ai'
              ? `✨ ¡Listo! IA detectó ${filledCount} campos del catálogo. Revisa los datos y guarda.`
              : `¡Listo! Se detectaron ${filledCount} campos desde la foto (lectura local). Revisa y completa si falta algún dato.`,
        });
      } else {
        setCatalogNotice({
          type: 'warning',
          text: 'Guardamos la imagen, pero no pudimos leer el texto con claridad. Completa los campos manualmente.',
        });
      }
    } catch (err) {
      setCatalogNotice({
        type: 'warning',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo leer el catálogo automáticamente. Puedes llenar los campos manualmente.',
      });
    } finally {
      setAnalyzingCatalog(false);
    }
  };

  const handleBetterwareSearch = async () => {
    const q = betterwareQuery.trim();
    if (!q || searchingBetterware) return;
    setFormError(null);
    setCatalogNotice(null);
    setSearchingBetterware(true);
    try {
      const found = await lookupBetterwareProduct(q);
      applyBetterwareProduct(found, Boolean(initialBarcode));
      setCatalogNotice({
        type: 'success',
        text: `¡Listo! Importamos "${found.nombre}" directo de betterware.com.mx con foto oficial HD.`,
      });
    } catch (err) {
      setCatalogNotice({
        type: 'warning',
        text:
          err instanceof Error
            ? err.message
            : 'No se encontró ese producto en betterware.com.mx.',
      });
    } finally {
      setSearchingBetterware(false);
    }
  };

  const handleRemoveImage = () => {
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setPendingBlob(null);
    setPreviewUrl(null);
    setExistingImageUrl(null);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    const parsedCatalogo = Number.parseFloat(precioCatalogo.replace(',', '.'));
    const parsedOferta = precioOferta.trim()
      ? Number.parseFloat(precioOferta.replace(',', '.'))
      : null;
    const parsedStock = Number.parseInt(stock, 10);

    if (!codigoBarras.trim()) {
      setFormError('Ingresa o escanea el código de barras.');
      return;
    }
    if (!nombre.trim()) {
      setFormError('Escribe el nombre del producto.');
      return;
    }
    if (!Number.isFinite(parsedCatalogo) || parsedCatalogo <= 0) {
      setFormError('Ingresa un precio de catálogo válido mayor a 0.');
      return;
    }
    if (parsedOferta !== null && (!Number.isFinite(parsedOferta) || parsedOferta <= 0)) {
      setFormError('El precio de oferta debe ser un número mayor a 0 o dejarse vacío.');
      return;
    }
    if (!Number.isFinite(parsedStock) || parsedStock < 0) {
      setFormError('El stock debe ser 0 o mayor.');
      return;
    }

    setSaving(true);
    try {
      let finalImageUrl = existingImageUrl;
      if (pendingBlob) {
        finalImageUrl = await subirImagenProducto(pendingBlob, codigoBarras);
      }

      if (isEditing && productToEdit) {
        const updated = await actualizarProducto(productToEdit.id, {
          codigo_barras: codigoBarras,
          nombre,
          descripcion: descripcion || null,
          precio_catalogo: parsedCatalogo,
          precio_oferta: parsedOferta,
          stock: parsedStock,
          categoria,
          imagen_url: finalImageUrl,
          activo,
        });
        onSaved(updated, false);
      } else {
        const created = await crearProducto({
          catalogo_id: globalTemplate?.id ?? null,
          codigo_barras: codigoBarras,
          nombre,
          descripcion: descripcion || null,
          precio_catalogo: parsedCatalogo,
          precio_oferta: parsedOferta,
          stock: parsedStock,
          categoria,
          imagen_url: finalImageUrl,
          activo: true,
        });
        onSaved(created, true);
      }
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error al guardar el producto.');
    } finally {
      setSaving(false);
    }
  };

  const isBusy = saving || compressing || analyzingCatalog || searchingBetterware;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEditing ? 'Editar producto' : 'Registro rápido de producto'}
      subtitle={
        isEditing
          ? 'Actualiza precios, foto o existencias.'
          : 'Toma foto al catálogo para autollenar o completa los datos manualmente.'
      }
      lightDismiss={!saving && !analyzingCatalog}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
          >
            {formError}
          </div>
        )}

        {globalTemplate && !isEditing && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-semibold text-emerald-900">
            <Globe className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>
              <strong>¡Encontrado en el Banco Global!</strong> Reutilizamos la foto (0 KB extra) y
              los datos base. Puedes personalizar precio, nombre o stock solo para tu tiendita.
            </span>
          </div>
        )}

        {/* Importar directo desde betterware.com.mx (link, código o nombre) */}
        <div className="rounded-3xl border border-brand-200 bg-gradient-to-br from-brand-50 via-white to-teal-50/70 p-3.5 shadow-xs space-y-3">
          <div>
            <div className="flex items-start gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-brand-500 text-white shadow-sm">
                <Link2 className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold text-slate-900">
                  Importar de betterware.com.mx
                </p>
                <p className="text-xs leading-snug text-slate-600">
                  Pega el link del producto o escribe su código/nombre (ej. <span className="font-mono font-bold">22463</span>) para traer foto HD, precio y descripción en 1 segundo.
                </p>
              </div>
            </div>

            <div className="mt-2.5 flex gap-2">
              <label htmlFor={`${idPrefix}-bw-query`} className="visually-hidden">
                Enlace de Betterware o código de producto
              </label>
              <input
                id={`${idPrefix}-bw-query`}
                type="text"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={betterwareQuery}
                onChange={(e) => setBetterwareQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleBetterwareSearch();
                  }
                }}
                placeholder="Pega link de Betterware o código 22463..."
                className="min-h-11 flex-1 rounded-2xl border border-brand-200 bg-white px-3.5 text-xs font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-brand-500"
              />
              <button
                type="button"
                disabled={isBusy || !betterwareQuery.trim()}
                onClick={handleBetterwareSearch}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-brand-600 px-3.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-brand-700 active:scale-95 disabled:opacity-45"
              >
                {searchingBetterware ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                Traer
              </button>
            </div>
          </div>

          {/* Alternativa: foto o captura del catálogo impreso/PDF */}
          <div className="border-t border-brand-200/60 pt-2.5">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-brand-600" />
              ¿No está en la web? Autollena desde foto o captura del catálogo:
            </p>

            <input
              ref={catalogCameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleCatalogImagePicked}
              className="visually-hidden"
              id={`${idPrefix}-catalog-camera`}
            />
            <input
              ref={catalogGalleryInputRef}
              type="file"
              accept="image/*"
              onChange={handleCatalogImagePicked}
              className="visually-hidden"
              id={`${idPrefix}-catalog-gallery`}
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => catalogCameraInputRef.current?.click()}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-extrabold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50"
              >
                {analyzingCatalog ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BookOpen className="h-3.5 w-3.5 text-teal-300" />
                )}
                Foto al catálogo
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => catalogGalleryInputRef.current?.click()}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-brand-300 bg-white px-3 text-xs font-extrabold text-brand-800 shadow-xs transition hover:bg-brand-50 active:scale-[0.98] disabled:opacity-50"
              >
                {analyzingCatalog ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5 text-brand-600" />
                )}
                Subir captura
              </button>
            </div>
          </div>

          {(analyzingCatalog || searchingBetterware) && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-2xl bg-brand-100/70 px-3 py-2 text-xs font-bold text-brand-900"
            >
              <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
              {searchingBetterware
                ? 'Consultando ficha oficial en betterware.com.mx...'
                : 'Leyendo nombre, precios, código y medidas del catálogo...'}
            </div>
          )}

          {catalogNotice && !analyzingCatalog && !searchingBetterware && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-2xl px-3 py-2 text-xs font-semibold ${
                catalogNotice.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                  : 'bg-amber-50 text-amber-900 ring-1 ring-amber-200'
              }`}
            >
              {catalogNotice.type === 'success' && (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <span>{catalogNotice.text}</span>
            </div>
          )}
        </div>

        {/* Fotografía del producto con compresión automática a 800px */}
        <div>
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
            Foto del producto (máx. 800px)
          </span>

          <div className="flex items-center gap-3">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-teal-200 bg-brand-50">
              {compressing ? (
                <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
              ) : previewUrl ? (
                <>
                  <img
                    src={previewUrl}
                    alt="Vista previa del producto"
                    crossOrigin="anonymous"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    aria-label="Quitar foto"
                    className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/75 text-white shadow hover:bg-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : (
                <Camera className="h-7 w-7 text-brand-400" />
              )}
            </div>

            <div className="grid flex-1 grid-cols-1 gap-2">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImagePicked}
                className="visually-hidden"
                id={`${idPrefix}-camera`}
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={() => cameraInputRef.current?.click()}
                className="flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-brand-500 px-4 text-xs font-extrabold text-white shadow-sm transition hover:bg-brand-600 active:scale-[0.98] disabled:opacity-50"
              >
                <Camera className="h-4 w-4" />
                {previewUrl ? 'Cambiar foto (cámara)' : 'Tomar foto a la caja'}
              </button>

              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={handleImagePicked}
                className="visually-hidden"
                id={`${idPrefix}-gallery`}
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={() => galleryInputRef.current?.click()}
                className="flex min-h-10 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-xs font-bold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] disabled:opacity-50"
              >
                <ImagePlus className="h-4 w-4 text-brand-600" />
                Elegir foto de galería
              </button>
            </div>
          </div>

          {/* Selector de fotos HD oficiales cuando viene de Betterware.com.mx */}
          {officialImages.length > 1 && (
            <div className="mt-2.5">
              <p className="mb-1.5 text-[11px] font-bold text-slate-500">
                Fotos oficiales de Betterware (toca para elegir):
              </p>
              <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                {officialImages.map((imgUrl, idx) => {
                  const selected = previewUrl === imgUrl;
                  return (
                    <button
                      key={imgUrl}
                      type="button"
                      onClick={() => {
                        if (previewUrl && previewUrl.startsWith('blob:')) {
                          URL.revokeObjectURL(previewUrl);
                        }
                        setPendingBlob(null);
                        setExistingImageUrl(imgUrl);
                        setPreviewUrl(imgUrl);
                      }}
                      aria-label={`Elegir foto oficial ${idx + 1}`}
                      aria-pressed={selected}
                      className={`h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                        selected
                          ? 'border-brand-500 ring-2 ring-brand-200'
                          : 'border-slate-200 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={imgUrl}
                        alt={`Foto oficial ${idx + 1}`}
                        crossOrigin="anonymous"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Código de barras / código Betterware */}
        <div>
          <label
            htmlFor={`${idPrefix}-barcode`}
            className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
          >
            Código de barras / clave <span aria-hidden="true" className="text-red-500">*</span>
          </label>
          <input
            id={`${idPrefix}-barcode`}
            name="codigo_barras"
            type="text"
            required
            inputMode="numeric"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            value={codigoBarras}
            onChange={(e) => setCodigoBarras(e.target.value)}
            placeholder="Ej. 22463 o 7501234567890"
            className="field-input min-h-12 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 font-mono font-semibold text-slate-900 transition focus:border-brand-500 focus:bg-white"
          />
          <p className="field-error mt-1 items-center gap-1 text-xs font-medium text-red-600">
            Ingresa el código de barras o clave del producto.
          </p>
        </div>

        {/* Nombre */}
        <div>
          <label
            htmlFor={`${idPrefix}-name`}
            className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
          >
            Nombre del producto <span aria-hidden="true" className="text-red-500">*</span>
          </label>
          <input
            id={`${idPrefix}-name`}
            name="nombre"
            type="text"
            required
            autoFocus={!isEditing && Boolean(initialBarcode)}
            enterKeyHint="next"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej. Fácil Mop"
            className="field-input min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 font-medium text-slate-900 transition focus:border-brand-500"
          />
          <p className="field-error mt-1 items-center gap-1 text-xs font-medium text-red-600">
            El nombre del producto es obligatorio.
          </p>
        </div>

        {/* Precios */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={`${idPrefix}-price`}
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
            >
              Precio catálogo <span aria-hidden="true" className="text-red-500">*</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400">
                $
              </span>
              <input
                id={`${idPrefix}-price`}
                name="precio_catalogo"
                type="number"
                step="0.01"
                min="0.01"
                required
                inputMode="decimal"
                enterKeyHint="next"
                value={precioCatalogo}
                onChange={(e) => setPrecioCatalogo(e.target.value)}
                placeholder="850"
                className="field-input min-h-12 w-full rounded-2xl border border-slate-300 bg-white pl-8 pr-3 font-bold text-slate-900 transition focus:border-brand-500"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-offer`}
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
            >
              Precio oferta <span className="font-normal text-slate-400">(opc.)</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-coral-500">
                $
              </span>
              <input
                id={`${idPrefix}-offer`}
                name="precio_oferta"
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                enterKeyHint="next"
                value={precioOferta}
                onChange={(e) => setPrecioOferta(e.target.value)}
                placeholder="559"
                className="min-h-12 w-full rounded-2xl border border-slate-300 bg-white pl-8 pr-3 font-bold text-coral-600 transition focus:border-coral-500"
              />
            </div>
          </div>
        </div>

        {/* Stock y Categoría */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={`${idPrefix}-stock`}
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
            >
              {isEditing ? 'Stock actual' : 'Stock inicial'}
            </label>
            <input
              id={`${idPrefix}-stock`}
              name="stock"
              type="number"
              min="0"
              step="1"
              required
              inputMode="numeric"
              enterKeyHint="next"
              value={stock}
              onChange={(e) => setStock(e.target.value)}
              className="field-input min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 font-bold text-slate-900 transition focus:border-brand-500"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-category`}
              className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
            >
              Categoría
            </label>
            <select
              id={`${idPrefix}-category`}
              name="categoria"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-3.5 font-semibold text-slate-800 transition focus:border-brand-500"
            >
              {CATEGORIAS.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Descripción opcional */}
        <div>
          <label
            htmlFor={`${idPrefix}-desc`}
            className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
          >
            Detalles cortos <span className="font-normal text-slate-400">(medidas, capacidad...)</span>
          </label>
          <textarea
            id={`${idPrefix}-desc`}
            name="descripcion"
            rows={2}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Ej. 5 L · Mango 1.2 m, cubeta 45×26×21 cm. Incluye repuesto."
            className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 transition focus:border-brand-500"
          />
        </div>

        {isEditing && (
          <label className="flex min-h-12 items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2">
            <div>
              <span className="block text-sm font-bold text-slate-800">Visible en catálogo público</span>
              <span className="block text-xs text-slate-500">
                Desactívalo para ocultarlo temporalmente a tus clientas.
              </span>
            </div>
            <input
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300 accent-brand-500"
            />
          </label>
        )}

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            disabled={saving || analyzingCatalog}
            onClick={onClose}
            className="min-h-13 flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-100"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isBusy}
            className="flex min-h-13 flex-[1.5] items-center justify-center gap-2 rounded-2xl bg-brand-500 px-5 text-base font-extrabold text-white shadow-lg shadow-brand-500/25 transition hover:bg-brand-600 active:scale-[0.98] disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <PackageCheck className="h-5 w-5" />
                {isEditing ? 'Guardar cambios' : 'Registrar producto'}
              </>
            )}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
