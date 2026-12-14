import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  MessageCircle,
  Package,
  RefreshCw,
  Search,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import { CatalogGridSkeleton } from '../components/Skeletons';
import { useAuth } from '../contexts/AuthContext';
import { STORE_NAME } from '../lib/supabase';
import { cargarCatalogoPublicoPorSlug } from '../services/inventoryService';
import {
  CATEGORIAS,
  getPrecioEfectivo,
  tieneOferta,
  type PerfilTienda,
  type Producto,
} from '../types/database';
import { buildWhatsappProductUrl, formatCurrency } from '../utils/format';

export function CatalogPage() {
  const { slug: routeSlug } = useParams<{ slug?: string }>();
  const { perfil: authPerfil } = useAuth();

  const activeSlug = routeSlug || authPerfil?.slug || '';

  const [storePerfil, setStorePerfil] = useState<PerfilTienda | null>(null);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(Boolean(activeSlug));
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');

  const fetchCatalog = useCallback(async () => {
    if (!activeSlug) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const { perfil, productos: list } = await cargarCatalogoPublicoPorSlug(activeSlug);
      if (!perfil) {
        setNotFound(true);
        setStorePerfil(null);
        setProductos([]);
      } else {
        setStorePerfil(perfil);
        setProductos(list);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el catálogo.');
    } finally {
      setLoading(false);
    }
  }, [activeSlug]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  const availableCategories = useMemo(() => {
    const present = new Set(productos.map((p) => p.categoria));
    return ['Todas', ...CATEGORIAS.filter((c) => present.has(c))];
  }, [productos]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return productos.filter((p) => {
      if (selectedCategory !== 'Todas' && p.categoria !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        (p.descripcion?.toLowerCase().includes(q) ?? false) ||
        p.categoria.toLowerCase().includes(q)
      );
    });
  }, [productos, searchQuery, selectedCategory]);

  if (!activeSlug) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F4F8F8] px-5 text-center">
        <div className="max-w-sm rounded-3xl bg-white p-6 shadow-xl">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
            <Store className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Catálogo personalizado</h1>
          <p className="mt-2 text-sm text-slate-600">
            Pide a tu distribuidora su enlace personal de catálogo (por ejemplo{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">/catalogo/su-tienda</code>)
            o inicia sesión si eres administradora.
          </p>
          <Link
            to="/login"
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-brand-500 px-4 text-sm font-extrabold text-white shadow hover:bg-brand-600"
          >
            Iniciar sesión
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F4F8F8] pb-12">
      {/* Encabezado limpio para clientas */}
      <header className="bg-gradient-to-br from-brand-500 via-brand-600 to-teal-700 px-4 pb-6 pt-7 text-white shadow-lg">
        <div className="mx-auto max-w-3xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-extrabold uppercase tracking-wider backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-amber-200" />
            Entrega inmediata
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight sm:text-3xl">
            {storePerfil?.nombre_tienda || STORE_NAME}
          </h1>
          <p className="mt-1 text-sm text-teal-50/90">
            Catálogo disponible hoy. Toca el botón de WhatsApp en cualquier producto para apartarlo.
          </p>
        </div>
      </header>

      <main className="mx-auto -mt-3 max-w-3xl px-4">
        {/* Buscador y categorías */}
        <search className="mb-4 space-y-2.5 rounded-3xl bg-white p-3 shadow-md shadow-slate-900/5 ring-1 ring-slate-200/70">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <label htmlFor="catalog-search" className="visually-hidden">
              Buscar productos disponibles
            </label>
            <input
              id="catalog-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar producto de cocina, hogar, baño..."
              className="min-h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 pl-10 pr-10 text-sm font-medium text-slate-900 focus:border-brand-500 focus:bg-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {availableCategories.length > 2 && (
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {availableCategories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`min-h-9 shrink-0 rounded-full px-3.5 text-xs font-bold transition ${
                      active
                        ? 'bg-brand-500 text-white shadow-xs'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          )}
        </search>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-3xl border border-amber-200 bg-amber-50 p-4 text-amber-950"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <p className="text-sm font-bold">No se pudo cargar el catálogo</p>
                <p className="mt-1 text-xs text-amber-900/85">{error}</p>
                <button
                  type="button"
                  onClick={fetchCatalog}
                  className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-amber-900 px-3.5 text-xs font-bold text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reintentar
                </button>
              </div>
            </div>
          </div>
        )}

        {notFound ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <Store className="mx-auto mb-3 h-12 w-12 text-slate-300" />
            <p className="text-base font-extrabold text-slate-800">
              No encontramos la tiendita &quot;{activeSlug}&quot;
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Verifica el enlace con tu distribuidora.
            </p>
          </div>
        ) : loading ? (
          <CatalogGridSkeleton />
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <Package className="mx-auto mb-3 h-12 w-12 text-brand-400" />
            <p className="text-base font-extrabold text-slate-800">
              {productos.length === 0
                ? 'Pronto tendremos más productos disponibles'
                : 'No encontramos productos con esa búsqueda'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {productos.length === 0
                ? 'Vuelve más tarde o pregúntanos por WhatsApp.'
                : 'Intenta con otro nombre o categoría.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {filteredProducts.map((p) => {
              const isOffer = tieneOferta(p);
              const price = getPrecioEfectivo(p);
              const whatsappUrl = buildWhatsappProductUrl(
                p.nombre,
                price,
                storePerfil?.whatsapp
              );

              return (
                <article
                  key={p.id}
                  className="flex flex-col overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm transition hover:shadow-md"
                >
                  <div className="relative aspect-square w-full overflow-hidden bg-slate-100">
                    {p.imagen_url ? (
                      <img
                        src={p.imagen_url}
                        alt={p.nombre}
                        crossOrigin="anonymous"
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-slate-300">
                        <Package className="h-12 w-12" />
                      </div>
                    )}

                    <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-extrabold text-emerald-700 shadow-sm backdrop-blur">
                      <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                      Disponible
                    </span>

                    {isOffer && (
                      <span className="absolute right-2 top-2 rounded-full bg-coral-500 px-2 py-0.5 text-[10px] font-extrabold text-white shadow">
                        OFERTA
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-3">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-brand-600">
                      {p.categoria}
                    </span>
                    <h2 className="mt-0.5 line-clamp-2 text-sm font-extrabold leading-snug text-slate-900">
                      {p.nombre}
                    </h2>
                    {p.descripcion && (
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                        {p.descripcion}
                      </p>
                    )}

                    <div className="mt-auto pt-3">
                      <div className="mb-2.5 flex items-baseline gap-1.5">
                        <span
                          className={`text-lg font-extrabold ${
                            isOffer ? 'text-coral-600' : 'text-slate-900'
                          }`}
                        >
                          {formatCurrency(price)}
                        </span>
                        {isOffer && (
                          <span className="text-xs font-semibold text-slate-400 line-through">
                            {formatCurrency(p.precio_catalogo)}
                          </span>
                        )}
                      </div>

                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-[#25D366] px-3 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#1ebe5d] active:scale-95"
                      >
                        <MessageCircle className="h-4 w-4" />
                        Pedir por WhatsApp
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
