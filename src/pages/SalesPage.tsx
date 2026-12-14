import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Package,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SalesListSkeleton } from '../components/Skeletons';
import { useToast } from '../components/ToastProvider';
import {
  cancelarVentaMovimiento,
  listarMovimientos,
} from '../services/inventoryService';
import type { MovimientoConProducto, TipoMovimiento } from '../types/database';
import { formatCurrency, formatRelativeDay } from '../utils/format';

type PeriodKey = 'hoy' | 'semana' | 'mes';

export function SalesPage() {
  const { showToast } = useToast();

  const [movimientos, setMovimientos] = useState<MovimientoConProducto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [period, setPeriod] = useState<PeriodKey>('hoy');
  const [typeFilter, setTypeFilter] = useState<'TODOS' | TipoMovimiento>('TODOS');

  const [saleToCancel, setSaleToCancel] = useState<MovimientoConProducto | null>(null);
  const [canceling, setCanceling] = useState(false);

  const fetchMovimientos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listarMovimientos(200);
      setMovimientos(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los movimientos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMovimientos();
  }, [fetchMovimientos]);

  const metrics = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(startOfToday);
    // Inicio de semana (lunes)
    const dayOfWeek = (startOfToday.getDay() + 6) % 7;
    startOfWeek.setDate(startOfToday.getDate() - dayOfWeek);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const bucket = {
      hoy: { total: 0, piezas: 0, ops: 0 },
      semana: { total: 0, piezas: 0, ops: 0 },
      mes: { total: 0, piezas: 0, ops: 0 },
    };

    for (const m of movimientos) {
      if (m.tipo !== 'VENTA') continue;
      const dt = new Date(m.created_at);
      const monto = Number(m.precio_unitario ?? 0) * Math.abs(m.cantidad);
      const qty = Math.abs(m.cantidad);

      if (dt >= startOfToday) {
        bucket.hoy.total += monto;
        bucket.hoy.piezas += qty;
        bucket.hoy.ops += 1;
      }
      if (dt >= startOfWeek) {
        bucket.semana.total += monto;
        bucket.semana.piezas += qty;
        bucket.semana.ops += 1;
      }
      if (dt >= startOfMonth) {
        bucket.mes.total += monto;
        bucket.mes.piezas += qty;
        bucket.mes.ops += 1;
      }
    }

    return bucket;
  }, [movimientos]);

  const activeMetric = metrics[period];

  const filteredMovimientos = useMemo(() => {
    if (typeFilter === 'TODOS') return movimientos;
    return movimientos.filter((m) => m.tipo === typeFilter);
  }, [movimientos, typeFilter]);

  const handleConfirmCancelSale = async () => {
    if (!saleToCancel) return;
    setCanceling(true);
    try {
      await cancelarVentaMovimiento(saleToCancel);
      setMovimientos((prev) => prev.filter((item) => item.id !== saleToCancel.id));
      showToast(
        'Venta cancelada y stock restaurado',
        'success',
        saleToCancel.producto
          ? `+${saleToCancel.cantidad} devuelto a ${saleToCancel.producto.nombre}`
          : undefined
      );
      setSaleToCancel(null);
    } catch (err) {
      showToast(
        'No se pudo deshacer la venta',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setCanceling(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 pt-4 nav-bottom-spacer">
      <header className="mb-3.5 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            Resumen de Ventas
          </h1>
          <p className="text-xs font-medium text-slate-500">
            Ingresos recaudados e historial de movimientos
          </p>
        </div>

        <button
          type="button"
          onClick={fetchMovimientos}
          aria-label="Actualizar movimientos"
          className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 shadow-xs transition hover:bg-slate-50 active:scale-95"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-brand-600' : ''}`} />
        </button>
      </header>

      {/* Selector de periodo */}
      <div
        role="tablist"
        aria-label="Periodo de ventas"
        className="mb-3 grid grid-cols-3 gap-1.5 rounded-2xl bg-white p-1.5 shadow-xs ring-1 ring-slate-200/80"
      >
        {(
          [
            { key: 'hoy', label: 'Hoy' },
            { key: 'semana', label: 'Esta semana' },
            { key: 'mes', label: 'Este mes' },
          ] as const
        ).map(({ key, label }) => {
          const active = period === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setPeriod(key)}
              className={`min-h-10 rounded-xl text-xs font-extrabold transition ${
                active
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Tarjeta principal de recaudación */}
      <section className="mb-3.5 rounded-3xl bg-gradient-to-br from-brand-500 via-brand-600 to-teal-700 p-5 text-white shadow-xl shadow-brand-700/20">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-teal-100">
            Total recaudado ({period === 'hoy' ? 'Hoy' : period === 'semana' ? 'Semana' : 'Mes'})
          </span>
          <TrendingUp className="h-5 w-5 text-teal-200" />
        </div>
        <p className="mt-1.5 text-4xl font-extrabold tracking-tight">
          {formatCurrency(activeMetric.total)}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-white/15 pt-3.5">
          <div>
            <p className="text-[11px] font-semibold text-teal-100">Piezas vendidas</p>
            <p className="text-lg font-extrabold">{activeMetric.piezas}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-teal-100">Ventas registradas</p>
            <p className="text-lg font-extrabold">{activeMetric.ops}</p>
          </div>
        </div>
      </section>

      {/* Mini comparativa rápida de los 3 periodos */}
      <div className="mb-4 grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3 text-center">
          <p className="text-[10px] font-bold uppercase text-slate-400">Hoy</p>
          <p className="mt-0.5 text-sm font-extrabold text-slate-900">
            {formatCurrency(metrics.hoy.total)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3 text-center">
          <p className="text-[10px] font-bold uppercase text-slate-400">Semana</p>
          <p className="mt-0.5 text-sm font-extrabold text-slate-900">
            {formatCurrency(metrics.semana.total)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3 text-center">
          <p className="text-[10px] font-bold uppercase text-slate-400">Mes</p>
          <p className="mt-0.5 text-sm font-extrabold text-slate-900">
            {formatCurrency(metrics.mes.total)}
          </p>
        </div>
      </div>

      {/* Filtro de historial */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold text-slate-900">Últimos movimientos</h2>
        <div className="flex gap-1">
          {(['TODOS', 'VENTA', 'ENTRADA', 'AJUSTE'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                typeFilter === t
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {t === 'TODOS'
                ? 'Todos'
                : t === 'VENTA'
                  ? 'Ventas'
                  : t === 'ENTRADA'
                    ? 'Entradas'
                    : 'Ajustes'}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-3xl border border-amber-200 bg-amber-50 p-4 text-amber-950"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-bold">Error al consultar movimientos</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900/85">{error}</p>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <SalesListSkeleton />
      ) : filteredMovimientos.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
          <p className="text-sm font-extrabold text-slate-700">Aún no hay movimientos aquí</p>
          <p className="mt-1 text-xs text-slate-500">
            Escanea entradas o ventas desde la pestaña Escáner para ver el historial en vivo.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filteredMovimientos.map((mov) => {
            const isVenta = mov.tipo === 'VENTA';
            const isEntrada = mov.tipo === 'ENTRADA';
            const subtotal = Number(mov.precio_unitario ?? 0) * Math.abs(mov.cantidad);

            return (
              <li
                key={mov.id}
                className="flex items-center gap-3 rounded-3xl border border-slate-200/80 bg-white p-3 shadow-xs"
              >
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-2xl bg-slate-100">
                  {mov.producto?.imagen_url ? (
                    <img
                      src={mov.producto.imagen_url}
                      alt={mov.producto.nombre}
                      crossOrigin="anonymous"
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                      <Package className="h-5 w-5" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        isVenta
                          ? 'bg-emerald-100 text-emerald-800'
                          : isEntrada
                            ? 'bg-brand-100 text-brand-800'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {isVenta && <ArrowUpRight className="h-3 w-3" />}
                      {isEntrada && <ArrowDownLeft className="h-3 w-3" />}
                      {!isVenta && !isEntrada && <SlidersHorizontal className="h-2.5 w-2.5" />}
                      {mov.tipo} · {mov.cantidad}
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      {formatRelativeDay(mov.created_at)}
                    </span>
                  </div>

                  <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
                    {mov.producto?.nombre ?? 'Producto eliminado'}
                  </p>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1">
                  {isVenta ? (
                    <span className="text-sm font-extrabold text-emerald-700">
                      +{formatCurrency(subtotal)}
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-slate-500">
                      {mov.precio_unitario ? formatCurrency(mov.precio_unitario) : '—'}
                    </span>
                  )}

                  {isVenta && (
                    <button
                      type="button"
                      onClick={() => setSaleToCancel(mov)}
                      className="inline-flex items-center gap-1 rounded-xl bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-600 transition hover:bg-red-100 active:scale-95"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Deshacer
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(saleToCancel)}
        title="¿Deshacer esta venta?"
        description={`Se cancelará la venta de "${saleToCancel?.producto?.nombre ?? 'este producto'}" y se devolverá ${saleToCancel?.cantidad ?? 1} pieza(s) al inventario.`}
        confirmLabel="Sí, deshacer venta"
        cancelLabel="Mantener"
        destructive
        loading={canceling}
        onConfirm={handleConfirmCancelSale}
        onCancel={() => setSaleToCancel(null)}
      />
    </div>
  );
}
