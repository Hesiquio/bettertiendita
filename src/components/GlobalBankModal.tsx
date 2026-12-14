import { useEffect, useMemo, useState } from 'react';
import { Check, Globe, Loader2, Package, Plus, Search, X } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { listarBancoGlobal } from '../services/inventoryService';
import type { ProductoGlobal } from '../types/database';
import { formatCurrency } from '../utils/format';

interface GlobalBankModalProps {
  open: boolean;
  onClose: () => void;
  existingBarcodes: Set<string>;
  onSelectGlobal: (item: ProductoGlobal) => void;
}

export function GlobalBankModal({
  open,
  onClose,
  existingBarcodes,
  onSelectGlobal,
}: GlobalBankModalProps) {
  const [items, setItems] = useState<ProductoGlobal[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setLoading(true);
    setError(null);
    listarBancoGlobal(250)
      .then(setItems)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'No se pudo cargar el Banco Global.')
      )
      .finally(() => setLoading(false));
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.nombre.toLowerCase().includes(q) ||
        item.codigo_barras.toLowerCase().includes(q) ||
        item.categoria.toLowerCase().includes(q)
    );
  }, [items, search]);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Banco Global de Productos"
      subtitle="Aprovecha fotos y fichas que ya subió la comunidad sin duplicar imágenes."
    >
      <div className="space-y-3">
        <search className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="global-bank-search" className="visually-hidden">
            Buscar en el Banco Global
          </label>
          <input
            id="global-bank-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre o código (ej. 22463)..."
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

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-10 text-brand-600">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center">
            <Globe className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">Sin productos en el Banco Global</p>
            <p className="mt-1 text-xs text-slate-500">
              Cada producto nuevo que registres se comparte aquí para ahorrar fotos y tiempo.
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {filtered.map((item) => {
              const alreadyInMine = existingBarcodes.has(item.codigo_barras);
              const price =
                item.precio_oferta_sugerido && item.precio_oferta_sugerido > 0
                  ? item.precio_oferta_sugerido
                  : item.precio_sugerido;

              return (
                <li
                  key={item.id}
                  className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-xs"
                >
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                    {item.imagen_url ? (
                      <img
                        src={item.imagen_url}
                        alt={item.nombre}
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

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {item.categoria}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {item.codigo_barras}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-sm font-extrabold text-slate-900">
                      {item.nombre}
                    </p>
                    <div className="mt-0.5 flex items-baseline gap-1.5">
                      <span className="text-xs font-extrabold text-brand-700">
                        {formatCurrency(price)}
                      </span>
                      {item.precio_oferta_sugerido &&
                        item.precio_oferta_sugerido < item.precio_sugerido && (
                          <span className="text-[11px] text-slate-400 line-through">
                            {formatCurrency(item.precio_sugerido)}
                          </span>
                        )}
                    </div>
                  </div>

                  {alreadyInMine ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-2 text-[11px] font-extrabold text-emerald-700">
                      <Check className="h-3.5 w-3.5" />
                      Ya lo tienes
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onSelectGlobal(item);
                      }}
                      className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-brand-500 px-3 text-xs font-extrabold text-white shadow-xs transition hover:bg-brand-600 active:scale-95"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Usar
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ModalDialog>
  );
}
