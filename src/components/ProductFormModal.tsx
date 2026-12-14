import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, ImagePlus, Loader2, PackageCheck, Trash2 } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { CATEGORIAS, type Producto } from '../types/database';
import { compressImage } from '../utils/imageCompressor';
import {
  actualizarProducto,
  crearProducto,
  subirImagenProducto,
} from '../services/inventoryService';

interface ProductFormModalProps {
  open: boolean;
  onClose: () => void;
  initialBarcode?: string;
  productToEdit?: Producto | null;
  onSaved: (producto: Producto, isNew: boolean) => void;
}

export function ProductFormModal({
  open,
  onClose,
  initialBarcode = '',
  productToEdit = null,
  onSaved,
}: ProductFormModalProps) {
  const isEditing = Boolean(productToEdit);
  const idPrefix = useId();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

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
  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setPendingBlob(null);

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
  }, [open, initialBarcode, productToEdit]);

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

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEditing ? 'Editar producto' : 'Registro rápido de producto'}
      subtitle={
        isEditing
          ? 'Actualiza precios, foto o existencias.'
          : 'Código nuevo detectado. Completa los datos y guarda en 10 segundos.'
      }
      lightDismiss={!saving}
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

        {/* Fotografía con compresión automática a 800px */}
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
                disabled={compressing}
                onClick={() => cameraInputRef.current?.click()}
                className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-brand-500 px-4 text-sm font-bold text-white shadow-sm transition hover:bg-brand-600 active:scale-[0.98]"
              >
                <Camera className="h-4 w-4" />
                Tomar foto a la caja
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
                disabled={compressing}
                onClick={() => galleryInputRef.current?.click()}
                className="flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98]"
              >
                <ImagePlus className="h-4 w-4 text-brand-600" />
                Elegir de galería
              </button>
            </div>
          </div>
        </div>

        {/* Código de barras */}
        <div>
          <label
            htmlFor={`${idPrefix}-barcode`}
            className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
          >
            Código de barras <span aria-hidden="true" className="text-red-500">*</span>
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
            placeholder="Ej. 7501234567890"
            className="field-input min-h-12 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 font-mono font-semibold text-slate-900 transition focus:border-brand-500 focus:bg-white"
          />
          <p className="field-error mt-1 items-center gap-1 text-xs font-medium text-red-600">
            Ingresa el código de barras del producto.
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
            placeholder="Ej. Organizador Giratorio 360°"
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
                placeholder="199"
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
                placeholder="149"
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
            placeholder="Ej. Capacidad 1.5 L, plástico libre de BPA, ideal para refri."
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
            disabled={saving}
            onClick={onClose}
            className="min-h-13 flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-100"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || compressing}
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
