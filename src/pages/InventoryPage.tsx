import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Minus,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GlobalBankModal } from '../components/GlobalBankModal';
import { ProductFormModal } from '../components/ProductFormModal';
import { ShareCatalogModal } from '../components/ShareCatalogModal';
import { InventoryListSkeleton } from '../components/Skeletons';
import { StoreProfileModal } from '../components/StoreProfileModal';
import { useToast } from '../components/ToastProvider';
import { useAuth } from '../contexts/AuthContext';
import { STORE_NAME } from '../lib/supabase';
import {
  actualizarProducto,
  eliminarProducto,
  listarProductos,
  registrarMovimientoStock,
} from '../services/inventoryService';
import {
  CATEGORIAS,
  getPrecioEfectivo,
  tieneOferta,
  type Producto,
  type ProductoGlobal,
} from '../types/database';
import { playEntradaFeedback, playErrorFeedback } from '../utils/audioFeedback';
import { formatCurrency } from '../utils/format';

export function InventoryPage() {
  const { showToast } = useToast();
  const { perfil } = useAuth();

  const [productos, setProductos] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const [busyProductId, setBusyProductId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [globalBankOpen, setGlobalBankOpen] = useState(false);
  const [shareCatalogOpen, setShareCatalogOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [globalTemplate, setGlobalTemplate] = useState<ProductoGlobal | null>(null);
  const [productToEdit, setProductToEdit] = useState<Producto | null>(null);
  const [productToDelete, setProductToDelete] = useState<Producto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const existingBarcodes = useMemo(
    () => new Set(productos.map((p) => p.codigo_barras)),
    [productos]
  );

  const catalogPath = perfil?.slug ? `/catalogo/${perfil.slug}` : '/catalogo';

  const fetchInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listarProductos(false);
      setProductos(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar el inventario.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const stats = useMemo(() => {
    let totalPiezas = 0;
    let valorTotal = 0;
    for (const p of productos) {
      totalPiezas += p.stock;
      valorTotal += p.stock * getPrecioEfectivo(p);
    }
    return { totalPiezas, valorTotal };
  }, [productos]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return productos.filter((p) => {
      if (onlyAvailable && p.stock <= 0) return false;
      if (selectedCategory !== 'Todas' && p.categoria !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        p.codigo_barras.toLowerCase().includes(q) ||
        (p.descripcion?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [onlyAvailable, productos, searchQuery, selectedCategory]);

  const handleToggleCatalogVisibility = async (producto: Producto) => {
    if (busyProductId) return;
    setBusyProductId(producto.id);
    const nextActivo = !producto.activo;
    try {
      const updated = await actualizarProducto(producto.id, { activo: nextActivo });
      setProductos((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showToast(
        nextActivo ? 'Visible en tu catálogo público' : 'Oculto del catálogo público',
        'info',
        updated.nombre
      );
    } catch (err) {
      showToast(
        'No se pudo cambiar visibilidad',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusyProductId(null);
    }
  };

  const handleQuickStock = async (producto: Producto, delta: 1 | -1) => {
    if (busyProductId) return;
    setBusyProductId(producto.id);
    try {
      const tipo = delta > 0 ? 'ENTRADA' : 'AJUSTE';
      const { producto: updated } = await registrarMovimientoStock(producto, delta, tipo);
      setProductos((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      playEntradaFeedback();
    } catch (err) {
      playErrorFeedback();
      showToast(
        'No se pudo actualizar stock',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setBusyProductId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!productToDelete) return;
    setDeleting(true);
    try {
      await eliminarProducto(productToDelete.id);
      setProductos((prev) => prev.filter((p) => p.id !== productToDelete.id));
      showToast(`Eliminado: ${productToDelete.nombre}`, 'info');
      setProductToDelete(null);
    } catch (err) {
      showToast(
        'No se pudo eliminar',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 pt-4 nav-bottom-spacer">
      {/* Encabezado y acciones */}
      <header className="mb-3.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-extrabold tracking-tight text-slate-900">
            Mi Inventario
          </h1>
          <p className="text-xs font-medium text-slate-500">
            {productos.length} {productos.length === 1 ? 'producto' : 'productos'} ·{' '}
            {perfil?.nombre_tienda || 'Mi Tiendita'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setGlobalBankOpen(true)}
            title="Explorar Banco Global"
            className="flex min-h-11 items-center gap-1.5 rounded-2xl border border-brand-200 bg-brand-50 px-3 text-xs font-extrabold text-brand-800 transition hover:bg-brand-100 active:scale-95"
          >
            <Globe className="h-4 w-4 text-brand-600" />
            Banco
          </button>
          <button
            type="button"
            onClick={() => {
              setProductToEdit(null);
              setGlobalTemplate(null);
              setModalOpen(true);
            }}
            className="flex min-h-11 items-center gap-1 rounded-2xl bg-brand-500 px-3.5 text-xs font-extrabold text-white shadow-md shadow-brand-500/20 transition hover:bg-brand-600 active:scale-95"
          >
            <Plus className="h-4 w-4" />
            Nuevo
          </button>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Mi tiendita y cuenta"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs transition hover:bg-brand-50 hover:text-brand-700 active:scale-95"
          >
            <Store className="h-4.5 w-4.5" />
          </button>
        </div>
      </header>

      {/* Resumen superior rápido */}
      <section aria-label="Resumen de inventario" className="mb-3.5 grid grid-cols-2 gap-2.5">
        <div className="rounded-3xl bg-gradient-to-br from-brand-500 to-brand-600 p-4 text-white shadow-md shadow-brand-600/15">
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-100">
            Piezas en casa
          </p>
          <p className="mt-1 text-2xl font-extrabold tracking-tight">{stats.totalPiezas}</p>
        </div>
        <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Valor inventario
          </p>
          <p className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
            {formatCurrency(stats.valorTotal)}
          </p>
        </div>
      </section>

      {/* Acceso rápido al Catálogo Público (completo, por categoría o personalizado) */}
      <div className="mb-4 flex items-center gap-2 rounded-2xl border border-brand-200 bg-brand-50/70 p-2">
        <button
          type="button"
          onClick={() => setShareCatalogOpen(true)}
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-white px-3 text-xs font-extrabold text-brand-700 shadow-xs transition hover:bg-brand-50 active:scale-[0.98]"
        >
          <Share2 className="h-4 w-4" />
          Compartir catálogo (todo / categoría / a medida)
        </button>
        <Link
          to={catalogPath}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-3.5 text-xs font-extrabold text-white transition hover:bg-brand-600 active:scale-95"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Ver
        </Link>
      </div>

      {/* Buscador y filtros */}
      <search className="mb-4 space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="inventory-search" className="visually-hidden">
            Buscar producto por nombre o código de barras
          </label>
          <input
            id="inventory-search"
            type="search"
            autoCorrect="off"
            spellCheck={false}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nombre o código de barras..."
            className="min-h-12 w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-10 text-sm font-medium text-slate-900 shadow-xs focus:border-brand-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Chips de categorías */}
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
          {['Todas', ...CATEGORIAS].map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-9 shrink-0 rounded-full px-3.5 text-xs font-bold transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Toggle Solo disponibles */}
        <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-2">
          <span className="text-xs font-bold text-slate-700">
            Solo disponibles (stock &gt; 0)
          </span>
          <input
            type="checkbox"
            checked={onlyAvailable}
            onChange={(e) => setOnlyAvailable(e.target.checked)}
            className="h-5 w-5 rounded border-slate-300 accent-brand-500"
          />
        </label>
      </search>

      {/* Error de conexión / esquema */}
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-3xl border border-amber-200 bg-amber-50 p-4 text-amber-950"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">No se pudo cargar el inventario</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900/85">{error}</p>
              <button
                type="button"
                onClick={fetchInventory}
                className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-amber-900 px-3.5 text-xs font-bold text-white hover:bg-amber-950"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reintentar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lista de productos */}
      {loading ? (
        <InventoryListSkeleton />
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <Package className="h-7 w-7" />
          </div>
          <p className="text-base font-extrabold text-slate-800">
            {productos.length === 0
              ? 'Tu inventario está vacío'
              : 'Sin resultados para este filtro'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {productos.length === 0
              ? 'Escanea tu primer producto o presiona "+ Nuevo" para registrarlo.'
              : 'Prueba buscando con otro término o desactivando los filtros.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {filteredProducts.map((p) => {
            const isOffer = tieneOferta(p);
            const effective = getPrecioEfectivo(p);
            const busy = busyProductId === p.id;

            return (
              <li
                key={p.id}
                className="rounded-3xl border border-slate-200/80 bg-white p-3.5 shadow-xs transition hover:border-brand-200"
              >
                <div className="flex gap-3.5">
                  <div className="relative h-22 w-22 shrink-0 overflow-hidden rounded-2xl bg-slate-100">
                    {p.imagen_url ? (
                      <img
                        src={p.imagen_url}
                        alt={p.nombre}
                        crossOrigin="anonymous"
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-400">
                        <Package className="h-8 w-8" />
                      </div>
                    )}
                    {isOffer && (
                      <span className="absolute left-1.5 top-1.5 rounded-lg bg-coral-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow">
                        OFERTA
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          {p.categoria}
                        </span>
                        {!p.activo && (
                          <span className="ml-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            Oculto
                          </span>
                        )}
                        <h2 className="mt-1 line-clamp-2 text-sm font-extrabold leading-snug text-slate-900">
                          {p.nombre}
                        </h2>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleCatalogVisibility(p)}
                          aria-label={
                            p.activo
                              ? `Ocultar ${p.nombre} del catálogo público`
                              : `Mostrar ${p.nombre} en catálogo público`
                          }
                          aria-pressed={!p.activo}
                          title={
                            p.activo
                              ? 'Visible en catálogo (toca para ocultar)'
                              : 'Oculto del catálogo (toca para mostrar)'
                          }
                          className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                            p.activo
                              ? 'bg-brand-50 text-brand-700 hover:bg-brand-100'
                              : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                          }`}
                        >
                          {p.activo ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setProductToEdit(p);
                            setModalOpen(true);
                          }}
                          aria-label={`Editar ${p.nombre}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition hover:bg-brand-50 hover:text-brand-700"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setProductToDelete(p)}
                          aria-label={`Eliminar ${p.nombre}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {p.codigo_barras}
                    </p>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-1.5">
                        <span
                          className={`text-base font-extrabold ${
                            isOffer ? 'text-coral-600' : 'text-brand-700'
                          }`}
                        >
                          {formatCurrency(effective)}
                        </span>
                        {isOffer && (
                          <span className="text-xs font-semibold text-slate-400 line-through">
                            {formatCurrency(p.precio_catalogo)}
                          </span>
                        )}
                      </div>

                      {/* Badge de stock con controles rápidos [-] [+] */}
                      <div className="flex items-center gap-1.5 rounded-2xl bg-slate-100 p-1">
                        <button
                          type="button"
                          disabled={busy || p.stock <= 0}
                          onClick={() => handleQuickStock(p, -1)}
                          aria-label={`Restar 1 a ${p.nombre}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-700 shadow-xs transition hover:text-red-600 active:scale-90 disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span
                          className={`min-w-9 text-center text-sm font-extrabold ${
                            p.stock === 0 ? 'text-red-600' : 'text-slate-900'
                          }`}
                        >
                          {p.stock}
                        </span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleQuickStock(p, 1)}
                          aria-label={`Sumar 1 a ${p.nombre}`}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white shadow-xs transition hover:bg-brand-600 active:scale-90 disabled:opacity-50"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ProductFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setProductToEdit(null);
          setGlobalTemplate(null);
        }}
        globalTemplate={globalTemplate}
        productToEdit={productToEdit}
        onSaved={(saved, isNew) => {
          setProductos((prev) =>
            isNew ? [saved, ...prev] : prev.map((item) => (item.id === saved.id ? saved : item))
          );
          showToast(
            isNew ? `Producto registrado: ${saved.nombre}` : `Cambios guardados`,
            'success'
          );
        }}
      />

      <GlobalBankModal
        open={globalBankOpen}
        onClose={() => setGlobalBankOpen(false)}
        existingBarcodes={existingBarcodes}
        onSelectGlobal={(item) => {
          setProductToEdit(null);
          setGlobalTemplate(item);
          setModalOpen(true);
        }}
      />

      <ShareCatalogModal
        open={shareCatalogOpen}
        onClose={() => setShareCatalogOpen(false)}
        slug={perfil?.slug ?? ''}
        storeName={perfil?.nombre_tienda || STORE_NAME}
        productos={productos}
      />

      <StoreProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />

      <ConfirmDialog
        open={Boolean(productToDelete)}
        title="¿Eliminar producto?"
        description={`Se eliminará "${productToDelete?.nombre ?? ''}" junto con su historial de movimientos. Esta acción no se puede deshacer.`}
        confirmLabel="Sí, eliminar"
        cancelLabel="Conservar"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setProductToDelete(null)}
      />
    </div>
  );
}
