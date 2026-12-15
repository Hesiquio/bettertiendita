import { useEffect, useId, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Filter,
  Globe,
  ListChecks,
  MessageCircle,
  Package,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ModalDialog } from './ModalDialog';
import { useToast } from './ToastProvider';
import { getPrecioEfectivo, type Producto } from '../types/database';
import { formatCurrency } from '../utils/format';

type ShareMode = 'todo' | 'categoria' | 'personalizado';

interface ShareCatalogModalProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  storeName: string;
  productos: Producto[];
}

export function ShareCatalogModal({
  open,
  onClose,
  slug,
  storeName,
  productos,
}: ShareCatalogModalProps) {
  const { showToast } = useToast();
  const idPrefix = useId();

  // Solo productos visibles y con existencias aparecen en el catálogo público
  const publicProductos = useMemo(
    () => productos.filter((p) => p.activo && p.stock > 0),
    [productos]
  );

  const availableCategories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of publicProductos) {
      counts.set(p.categoria, (counts.get(p.categoria) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [publicProductos]);

  const [mode, setMode] = useState<ShareMode>('todo');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [customTitle, setCustomTitle] = useState('');
  const [lockSelection, setLockSelection] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!open) return;
    setSearch('');
    if (!selectedCategory && availableCategories.length > 0) {
      setSelectedCategory(availableCategories[0][0]);
    }
  }, [open, availableCategories, selectedCategory]);

  const filteredCustomProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return publicProductos;
    return publicProductos.filter(
      (p) =>
        p.nombre.toLowerCase().includes(q) ||
        p.categoria.toLowerCase().includes(q) ||
        p.codigo_barras.toLowerCase().includes(q)
    );
  }, [publicProductos, search]);

  const toggleCode = (code: string) => {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const { relativePath, fullUrl, countIncluded, shareMessage } = useMemo(() => {
    const basePath = slug ? `/catalogo/${slug}` : '/catalogo';
    const params = new URLSearchParams();
    let count = publicProductos.length;
    let headline = `¡Hola! Te comparto mi catálogo disponible de ${storeName} con entrega inmediata:`;

    if (mode === 'categoria' && selectedCategory) {
      params.set('categoria', selectedCategory);
      if (lockSelection) params.set('solo', '1');
      count = publicProductos.filter((p) => p.categoria === selectedCategory).length;
      headline = `¡Hola! Te comparto los productos disponibles de ${selectedCategory} en ${storeName} (entrega inmediata):`;
    } else if (mode === 'personalizado') {
      if (selectedCodes.length > 0) {
        params.set('items', selectedCodes.join(','));
      }
      if (customTitle.trim()) {
        params.set('titulo', customTitle.trim());
      }
      if (lockSelection) {
        params.set('solo', '1');
      }
      count = selectedCodes.length;
      headline = customTitle.trim()
        ? `¡Hola! Te armé esta selección (${customTitle.trim()}) disponible para entrega inmediata en ${storeName}:`
        : `¡Hola! Te comparto esta selección personalizada disponible hoy en ${storeName}:`;
    }

    const qs = params.toString();
    const rel = qs ? `${basePath}?${qs}` : basePath;
    const abs = `${window.location.origin}${rel}`;
    return {
      relativePath: rel,
      fullUrl: abs,
      countIncluded: count,
      shareMessage: `${headline}\n${abs}`,
    };
  }, [customTitle, lockSelection, mode, publicProductos, selectedCategory, selectedCodes, slug, storeName]);

  const canShareCurrent =
    mode === 'todo'
      ? publicProductos.length > 0
      : mode === 'categoria'
        ? Boolean(selectedCategory) && countIncluded > 0
        : selectedCodes.length > 0;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      showToast('Enlace copiado al portapapeles', 'success', fullUrl);
    } catch {
      window.prompt('Copia este enlace:', fullUrl);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: customTitle.trim() || `Catálogo ${storeName}`,
          text: shareMessage,
          url: fullUrl,
        });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    handleCopy();
  };

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Compartir mi Catálogo"
      subtitle="Envía todo tu catálogo, una categoría específica o una selección personalizada."
    >
      <div className="space-y-4">
        {publicProductos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
            <Package className="mx-auto mb-2 h-8 w-8 text-slate-400" />
            <p className="text-sm font-extrabold text-slate-800">
              No tienes productos visibles con stock &gt; 0
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Asegúrate de tener productos activos (ícono de ojo visible) y al menos 1 pieza en stock.
            </p>
          </div>
        ) : (
          <>
            {/* Selector de 3 modos */}
            <div
              role="tablist"
              aria-label="Tipo de catálogo a compartir"
              className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1"
            >
              {(
                [
                  { id: 'todo', label: 'Completo', icon: Globe },
                  { id: 'categoria', label: 'Categoría', icon: Filter },
                  { id: 'personalizado', label: 'A medida', icon: ListChecks },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMode(id)}
                    className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-extrabold transition ${
                      active
                        ? 'bg-white text-brand-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                );
              })}
            </div>

            {/* MODO 1: Catálogo completo */}
            {mode === 'todo' && (
              <div className="rounded-2xl border border-brand-200 bg-brand-50/70 p-3.5 text-xs text-brand-950">
                <p className="font-extrabold">
                  Se incluirán tus {publicProductos.length} productos disponibles y visibles.
                </p>
                <p className="mt-1 text-brand-900/80">
                  Los productos agotados o marcados como ocultos (ícono de ojo tachado) se omiten automáticamente.
                </p>
              </div>
            )}

            {/* MODO 2: Por categoría */}
            {mode === 'categoria' && (
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Elige la categoría a enviar
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {availableCategories.map(([cat, count]) => {
                    const active = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedCategory(cat)}
                        className={`flex min-h-12 items-center justify-between rounded-2xl border-2 px-3.5 text-left text-xs font-extrabold transition active:scale-[0.98] ${
                          active
                            ? 'border-brand-500 bg-brand-50 text-brand-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <span>{cat}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] ${
                            active
                              ? 'bg-brand-500 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2">
                  <span className="pr-3 text-xs font-bold text-slate-700">
                    Mostrar únicamente esta categoría (sin botón de ver todo)
                  </span>
                  <input
                    type="checkbox"
                    checked={lockSelection}
                    onChange={(e) => setLockSelection(e.target.checked)}
                    className="h-5 w-5 rounded border-slate-300 accent-brand-500"
                  />
                </label>
              </div>
            )}

            {/* MODO 3: Catálogo personalizado (selección exacta de productos) */}
            {mode === 'personalizado' && (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor={`${idPrefix}-custom-title`}
                    className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-500"
                  >
                    Título personalizado <span className="font-normal text-slate-400">(opcional)</span>
                  </label>
                  <input
                    id={`${idPrefix}-custom-title`}
                    type="text"
                    maxLength={48}
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="Ej. Selección para Laura · Ofertas de hoy"
                    className="min-h-11 w-full rounded-2xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-brand-500"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    Elige los productos ({selectedCodes.length} seleccionados)
                  </span>
                  {selectedCodes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedCodes([])}
                      className="text-xs font-bold text-red-600 hover:underline"
                    >
                      Limpiar
                    </button>
                  )}
                </div>

                <search className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <label htmlFor={`${idPrefix}-search`} className="visually-hidden">
                    Buscar producto para selección personalizada
                  </label>
                  <input
                    id={`${idPrefix}-search`}
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar producto..."
                    className="min-h-10 w-full rounded-2xl border border-slate-200 bg-slate-50 pl-9 pr-9 text-xs font-medium text-slate-900 focus:border-brand-500 focus:bg-white"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </search>

                <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
                  {filteredCustomProducts.map((p) => {
                    const checked = selectedCodes.includes(p.codigo_barras);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={checked}
                        onClick={() => toggleCode(p.codigo_barras)}
                        className={`flex w-full items-center gap-2.5 rounded-2xl border-2 p-2 text-left transition ${
                          checked
                            ? 'border-brand-500 bg-brand-50/70'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                          {p.imagen_url ? (
                            <img
                              src={p.imagen_url}
                              alt={p.nombre}
                              crossOrigin="anonymous"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-slate-400">
                              <Package className="h-5 w-5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-extrabold text-slate-900">
                            {p.nombre}
                          </p>
                          <p className="text-[11px] font-bold text-brand-700">
                            {formatCurrency(getPrecioEfectivo(p))}{' '}
                            <span className="font-normal text-slate-400">· {p.categoria}</span>
                          </p>
                        </div>
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                            checked
                              ? 'bg-brand-500 text-white'
                              : 'border border-slate-300 bg-white text-transparent'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>

                <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2">
                  <span className="pr-3 text-xs font-bold text-slate-700">
                    Mostrar solo estos productos (ocultar botón &quot;Ver catálogo completo&quot;)
                  </span>
                  <input
                    type="checkbox"
                    checked={lockSelection}
                    onChange={(e) => setLockSelection(e.target.checked)}
                    className="h-5 w-5 rounded border-slate-300 accent-brand-500"
                  />
                </label>
              </div>
            )}

            {/* Previsualización del enlace generado */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-500">
                <span>Enlace listo para compartir</span>
                <span className="text-brand-700">
                  {countIncluded} {countIncluded === 1 ? 'producto' : 'productos'}
                </span>
              </div>
              <p className="truncate font-mono text-[11px] font-semibold text-slate-800">
                {fullUrl}
              </p>
            </div>

            {/* Botones de acción */}
            <div className="space-y-2">
              <a
                href={canShareCurrent ? whatsappShareUrl : undefined}
                target="_blank"
                rel="noopener noreferrer"
                aria-disabled={!canShareCurrent}
                onClick={(e) => {
                  if (!canShareCurrent) {
                    e.preventDefault();
                    showToast('Selecciona al menos 1 producto primero', 'info');
                  }
                }}
                className={`flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 text-sm font-extrabold text-white shadow-md shadow-emerald-600/20 transition hover:bg-[#1ebe5d] active:scale-[0.98] ${
                  !canShareCurrent ? 'pointer-events-none opacity-45' : ''
                }`}
              >
                <MessageCircle className="h-5 w-5" />
                Enviar por WhatsApp
              </a>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!canShareCurrent}
                  onClick={handleCopy}
                  className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 text-xs font-extrabold text-slate-800 shadow-xs transition hover:bg-slate-50 active:scale-95 disabled:opacity-45"
                >
                  <Copy className="h-3.5 w-3.5 text-brand-600" />
                  Copiar
                </button>

                <button
                  type="button"
                  disabled={!canShareCurrent}
                  onClick={handleNativeShare}
                  className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 text-xs font-extrabold text-slate-800 shadow-xs transition hover:bg-slate-50 active:scale-95 disabled:opacity-45"
                >
                  <Share2 className="h-3.5 w-3.5 text-brand-600" />
                  Compartir
                </button>

                <Link
                  to={relativePath}
                  onClick={(e) => {
                    if (!canShareCurrent) {
                      e.preventDefault();
                      return;
                    }
                    onClose();
                  }}
                  className={`flex min-h-11 items-center justify-center gap-1.5 rounded-2xl bg-brand-500 px-3 text-xs font-extrabold text-white shadow-xs transition hover:bg-brand-600 active:scale-95 ${
                    !canShareCurrent ? 'pointer-events-none opacity-45' : ''
                  }`}
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Ver
                </Link>
              </div>
            </div>
          </>
        )}
      </div>
    </ModalDialog>
  );
}
