import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toBlob } from 'html-to-image';
import {
  Check,
  Download,
  Loader2,
  Package,
  Search,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  STATUS_THEMES,
  WhatsappCanvas,
  type StatusThemeId,
} from '../components/WhatsappCanvas';
import { useToast } from '../components/ToastProvider';
import { useAuth } from '../contexts/AuthContext';
import { STORE_NAME } from '../lib/supabase';
import { listarProductos } from '../services/inventoryService';
import { getPrecioEfectivo, type Producto } from '../types/database';
import { formatCurrency } from '../utils/format';

const HEADER_PRESETS = [
  '¡Disponible hoy para entrega inmediata!',
  'Últimas piezas en existencia',
  '¡Ofertas disponibles hoy!',
];

export function StatusCreatorPage() {
  const { showToast } = useToast();
  const { perfil } = useAuth();
  const displayStoreName = perfil?.nombre_tienda || STORE_NAME;

  const [productos, setProductos] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [themeId, setThemeId] = useState<StatusThemeId>('turquesa');
  const [headerText, setHeaderText] = useState(HEADER_PRESETS[0]);
  const [footerText, setFooterText] = useState('Pide el tuyo por mensaje directo');

  const [exporting, setExporting] = useState(false);

  // Medición responsiva del contenedor de previsualización para escalar 1080x1920 con precisión
  const previewWrapperRef = useRef<HTMLDivElement>(null);
  const canvasNodeRef = useRef<HTMLDivElement>(null);
  const [previewScale, setPreviewScale] = useState(0.28);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const list = await listarProductos(true);
        setProductos(list);
        // Preseleccionar el primer producto disponible para que la vista previa cobre vida al instante
        if (list.length > 0) {
          setSelectedIds([list[0].id]);
        }
      } catch (err) {
        showToast(
          'No se pudieron cargar productos',
          'error',
          err instanceof Error ? err.message : undefined
        );
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [showToast]);

  useEffect(() => {
    const el = previewWrapperRef.current;
    if (!el) return;

    const updateScale = () => {
      const width = el.clientWidth;
      if (width > 0) {
        setPreviewScale(width / 1080);
      }
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const selectedProducts = useMemo(() => {
    const map = new Map(productos.map((p) => [p.id, p]));
    return selectedIds.map((id) => map.get(id)).filter((p): p is Producto => Boolean(p));
  }, [productos, selectedIds]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return productos;
    return productos.filter(
      (p) =>
        p.nombre.toLowerCase().includes(q) ||
        p.categoria.toLowerCase().includes(q) ||
        p.codigo_barras.includes(q)
    );
  }, [productos, search]);

  const toggleProduct = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 4) {
        showToast('Máximo 4 productos por estado', 'info', 'Quita uno para agregar otro.');
        return prev;
      }
      return [...prev, id];
    });
  };

  const generateStatusBlob = useCallback(async (): Promise<Blob> => {
    const node = canvasNodeRef.current;
    if (!node) throw new Error('No se encontró el lienzo de exportación.');

    // Esperar a que todas las fuentes carguen antes de rasterizar
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    const blob = await toBlob(node, {
      width: 1080,
      height: 1920,
      pixelRatio: 1,
      cacheBust: true,
      skipAutoScale: true,
      style: {
        transform: 'none',
        margin: '0',
      },
    });

    if (!blob) {
      throw new Error('No se pudo generar la imagen PNG.');
    }
    return blob;
  }, []);

  const triggerDownload = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `estado-whatsapp-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleShareOrDownload = async (forceDownload = false) => {
    if (selectedProducts.length === 0) {
      showToast('Selecciona al menos 1 producto', 'info');
      return;
    }

    setExporting(true);
    try {
      const blob = await generateStatusBlob();
      const file = new File([blob], `estado-${displayStoreName.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}.png`, {
        type: 'image/png',
      });

      const canNativeShare =
        !forceDownload &&
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] });

      if (canNativeShare) {
        try {
          await navigator.share({
            files: [file],
            title: headerText,
            text: footerText,
          });
          showToast('¡Imagen lista para compartir!', 'success');
        } catch (shareErr) {
          // Si la usuaria cancela el diálogo nativo, no mostrar error
          if ((shareErr as { name?: string })?.name !== 'AbortError') {
            triggerDownload(blob);
            showToast('Imagen descargada (1080×1920)', 'success');
          }
        }
      } else {
        triggerDownload(blob);
        showToast(
          'Imagen PNG descargada',
          'success',
          'Resolución 1080×1920 lista para subir a tus Estados de WhatsApp.'
        );
      }
    } catch (err) {
      showToast(
        'Error al generar imagen',
        'error',
        err instanceof Error
          ? err.message
          : 'Verifica que las fotos tengan permisos CORS públicos en Supabase.'
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 pt-4 nav-bottom-spacer">
      <header className="mb-3.5 flex items-center justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
            Formato 1080 × 1920 px
          </p>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            Creador de Estados
          </h1>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-3 py-1 text-xs font-extrabold text-brand-800">
          <Sparkles className="h-3.5 w-3.5" />
          {selectedProducts.length}/4 elegidos
        </span>
      </header>

      {/* Lienzo de Previsualización en Vivo */}
      <section aria-label="Previsualización de estado de WhatsApp" className="mb-4">
        <div className="mx-auto max-w-[300px] overflow-hidden rounded-[2rem] shadow-2xl ring-4 ring-white">
          <div
            ref={previewWrapperRef}
            style={{
              width: '100%',
              height: `${Math.round(1920 * previewScale)}px`,
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            {/* Contenedor visual escalado */}
            <div
              style={{
                width: '1080px',
                height: '1920px',
                transform: `scale(${previewScale})`,
                transformOrigin: 'top left',
              }}
            >
              <WhatsappCanvas
                ref={canvasNodeRef}
                products={selectedProducts}
                themeId={themeId}
                headerText={headerText}
                footerText={footerText}
                storeName={displayStoreName}
              />
            </div>
          </div>
        </div>

        {/* Botones de exportación principal y descarga directa */}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            disabled={exporting || selectedProducts.length === 0}
            onClick={() => handleShareOrDownload(false)}
            className="flex min-h-14 flex-1 items-center justify-center gap-2.5 rounded-2xl bg-[#25D366] px-5 text-base font-extrabold text-white shadow-lg shadow-emerald-600/25 transition hover:bg-[#1ebe5d] active:scale-[0.98] disabled:opacity-50"
          >
            {exporting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Generando PNG...
              </>
            ) : (
              <>
                <Share2 className="h-5 w-5" />
                Compartir en WhatsApp
              </>
            )}
          </button>

          <button
            type="button"
            disabled={exporting || selectedProducts.length === 0}
            onClick={() => handleShareOrDownload(true)}
            aria-label="Descargar imagen PNG"
            title="Descargar imagen PNG"
            className="flex min-h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs transition hover:bg-slate-50 active:scale-95 disabled:opacity-40"
          >
            <Download className="h-5 w-5" />
          </button>
        </div>
      </section>

      {/* Personalización rápida */}
      <section className="mb-4 space-y-3.5 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div>
          <span className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-slate-500">
            1. Plantilla de fondo
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(STATUS_THEMES) as StatusThemeId[]).map((id) => {
              const t = STATUS_THEMES[id];
              const active = themeId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setThemeId(id)}
                  aria-pressed={active}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 p-2.5 text-center transition active:scale-95 ${
                    active
                      ? 'border-brand-500 bg-brand-50/70'
                      : 'border-slate-200 bg-slate-50/50 hover:border-slate-300'
                  }`}
                >
                  <span
                    style={{ background: t.swatch }}
                    className="h-8 w-full rounded-xl border border-black/5 shadow-inner"
                  />
                  <span className="text-[11px] font-bold leading-tight text-slate-800">
                    {t.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="status-header-text"
            className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-slate-500"
          >
            2. Texto del encabezado
          </label>
          <input
            id="status-header-text"
            type="text"
            maxLength={65}
            value={headerText}
            onChange={(e) => setHeaderText(e.target.value)}
            className="min-h-11 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900 focus:border-brand-500 focus:bg-white"
          />
          <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
            {HEADER_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setHeaderText(preset)}
                className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600 hover:border-brand-300 hover:text-brand-700"
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="status-footer-text"
            className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-slate-500"
          >
            3. Pie de página
          </label>
          <input
            id="status-footer-text"
            type="text"
            maxLength={55}
            value={footerText}
            onChange={(e) => setFooterText(e.target.value)}
            className="min-h-11 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-semibold text-slate-900 focus:border-brand-500 focus:bg-white"
          />
        </div>
      </section>

      {/* Selector de 1 a 4 productos disponibles */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900">
            Elige productos disponibles (1 a 4)
          </h2>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs font-bold text-slate-500 hover:text-red-600"
            >
              Limpiar
            </button>
          )}
        </div>

        <search className="relative mb-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="status-product-search" className="visually-hidden">
            Buscar producto disponible
          </label>
          <input
            id="status-product-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar productos con stock..."
            className="min-h-11 w-full rounded-2xl border border-slate-200 bg-slate-50 pl-10 pr-9 text-sm font-medium text-slate-900 focus:border-brand-500 focus:bg-white"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </search>

        {loading ? (
          <div className="grid grid-cols-2 gap-2.5 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-24 rounded-2xl bg-slate-100" />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-8 text-center">
            <Package className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            <p className="text-xs font-bold text-slate-600">
              No hay productos disponibles con stock &gt; 0
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {filteredProducts.map((product) => {
              const orderIndex = selectedIds.indexOf(product.id);
              const isSelected = orderIndex !== -1;

              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => toggleProduct(product.id)}
                  aria-pressed={isSelected}
                  className={`relative flex items-center gap-2.5 rounded-2xl border-2 p-2 text-left transition active:scale-[0.98] ${
                    isSelected
                      ? 'border-brand-500 bg-brand-50/70 shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                    {product.imagen_url ? (
                      <img
                        src={product.imagen_url}
                        alt={product.nombre}
                        crossOrigin="anonymous"
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-400">
                        <Package className="h-6 w-6" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 pr-3">
                    <p className="line-clamp-2 text-xs font-bold leading-snug text-slate-900">
                      {product.nombre}
                    </p>
                    <p className="mt-1 text-xs font-extrabold text-brand-700">
                      {formatCurrency(getPrecioEfectivo(product))}
                    </p>
                  </div>

                  <span
                    className={`absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold ${
                      isSelected
                        ? 'bg-brand-500 text-white'
                        : 'border border-slate-300 bg-white text-transparent'
                    }`}
                  >
                    {isSelected ? orderIndex + 1 : <Check className="h-3 w-3" />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
