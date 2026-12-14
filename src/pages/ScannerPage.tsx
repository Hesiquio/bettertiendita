import { useCallback, useState, type FormEvent } from 'react';
import {
  ArrowDownToLine,
  Camera,
  CameraOff,
  Keyboard,
  Loader2,
  Minus,
  Package,
  Pencil,
  Plus,
  ScanBarcode,
  ShoppingBag,
  Sparkles,
  Store,
} from 'lucide-react';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { ProductFormModal } from '../components/ProductFormModal';
import { StoreProfileModal } from '../components/StoreProfileModal';
import { useToast } from '../components/ToastProvider';
import { useAuth } from '../contexts/AuthContext';
import { STORE_NAME } from '../lib/supabase';
import {
  buscarEnBancoGlobal,
  buscarPorCodigoBarras,
  registrarMovimientoStock,
} from '../services/inventoryService';
import {
  lookupBetterwareProduct,
  type BetterwareWebProduct,
} from '../services/betterwareLookupService';
import {
  getPrecioEfectivo,
  tieneOferta,
  type Producto,
  type ProductoGlobal,
} from '../types/database';
import {
  playEntradaFeedback,
  playErrorFeedback,
  playNuevoCodigoFeedback,
  playVentaFeedback,
} from '../utils/audioFeedback';
import { formatCurrency } from '../utils/format';

type ScannerMode = 'entrada' | 'venta';

export function ScannerPage() {
  const { showToast } = useToast();
  const { perfil } = useAuth();

  const [mode, setMode] = useState<ScannerMode>('entrada');
  const [cameraActive, setCameraActive] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [manualCode, setManualCode] = useState('');

  const [lastProduct, setLastProduct] = useState<Producto | null>(null);
  const [lastActionLabel, setLastActionLabel] = useState<string>('');
  const [adjustingQuick, setAdjustingQuick] = useState(false);

  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [pendingBarcode, setPendingBarcode] = useState('');
  const [globalMatch, setGlobalMatch] = useState<ProductoGlobal | null>(null);
  const [betterwareMatch, setBetterwareMatch] = useState<BetterwareWebProduct | null>(null);
  const [editingProduct, setEditingProduct] = useState<Producto | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const processBarcode = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code || processing) return;

      setProcessing(true);
      try {
        const producto = await buscarPorCodigoBarras(code);

        if (!producto) {
          // 1) Buscar en el Banco Global compartido
          const globalFound = await buscarEnBancoGlobal(code).catch(() => null);
          // 2) Si tampoco está en el Banco Global, intentar buscarlo directo en betterware.com.mx
          const bwFound = !globalFound
            ? await lookupBetterwareProduct(code).catch(() => null)
            : null;

          playNuevoCodigoFeedback();
          setPendingBarcode(code);
          setGlobalMatch(globalFound);
          setBetterwareMatch(bwFound);
          setEditingProduct(null);
          setRegisterModalOpen(true);

          if (globalFound) {
            showToast(
              `Encontrado en Banco Global: ${globalFound.nombre}`,
              'info',
              'Revisa tus precios y stock y presiona Guardar.'
            );
          } else if (bwFound) {
            showToast(
              `Encontrado en Betterware.com.mx: ${bwFound.nombre}`,
              'success',
              'Foto HD y ficha listas. Revisa el precio de oferta y guarda.'
            );
          }
          return;
        }

        if (mode === 'entrada') {
          const { producto: updated } = await registrarMovimientoStock(producto, 1, 'ENTRADA');
          playEntradaFeedback();
          setLastProduct(updated);
          setLastActionLabel('+1 agregado al inventario');
          showToast(
            `+1 ${updated.nombre}`,
            'success',
            `Stock actual: ${updated.stock} ${updated.stock === 1 ? 'pieza' : 'piezas'}`
          );
        } else {
          if (producto.stock <= 0) {
            playErrorFeedback();
            setLastProduct(producto);
            setLastActionLabel('Sin existencias disponibles');
            showToast(
              `Sin stock: ${producto.nombre}`,
              'error',
              'Cambia a Modo Entrada o ajusta existencias antes de vender.'
            );
            return;
          }

          const { producto: updated, monto } = await registrarMovimientoStock(
            producto,
            -1,
            'VENTA'
          );
          playVentaFeedback();
          setLastProduct(updated);
          setLastActionLabel(`Venta registrada · ${formatCurrency(monto)}`);
          showToast(
            `Venta: ${formatCurrency(monto)}`,
            'success',
            `${updated.nombre} · Quedan ${updated.stock}`
          );
        }
      } catch (err) {
        playErrorFeedback();
        showToast(
          'No se pudo procesar el código',
          'error',
          err instanceof Error ? err.message : 'Verifica tu conexión a Supabase.'
        );
      } finally {
        setProcessing(false);
      }
    },
    [mode, processing, showToast]
  );

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    setManualCode('');
    processBarcode(cleaned);
  };

  const handleQuickStockDelta = async (delta: 1 | -1) => {
    if (!lastProduct || adjustingQuick) return;
    setAdjustingQuick(true);
    try {
      const tipo = delta > 0 ? 'ENTRADA' : mode === 'venta' ? 'VENTA' : 'AJUSTE';
      const { producto: updated, monto } = await registrarMovimientoStock(
        lastProduct,
        delta,
        tipo
      );
      setLastProduct(updated);
      if (delta > 0) {
        playEntradaFeedback();
        setLastActionLabel('+1 pieza sumada');
      } else if (tipo === 'VENTA') {
        playVentaFeedback();
        setLastActionLabel(`Venta adicional · ${formatCurrency(monto)}`);
      } else {
        playEntradaFeedback();
        setLastActionLabel('-1 pieza ajustada');
      }
    } catch (err) {
      playErrorFeedback();
      showToast(
        'No se pudo ajustar el stock',
        'error',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setAdjustingQuick(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-4 pt-4 nav-bottom-spacer">
      {/* Encabezado */}
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-bold uppercase tracking-wider text-brand-600">
            {perfil?.nombre_tienda || STORE_NAME}
          </p>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">Escáner Rápido</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPendingBarcode('');
              setGlobalMatch(null);
              setBetterwareMatch(null);
              setEditingProduct(null);
              setRegisterModalOpen(true);
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-slate-900 px-3 text-xs font-extrabold text-white shadow-xs transition hover:bg-slate-800 active:scale-95"
          >
            <Sparkles className="h-3.5 w-3.5 text-teal-300" />
            Catálogo
          </button>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Mi tiendita y cuenta"
            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs transition hover:bg-brand-50 hover:text-brand-700 active:scale-95"
          >
            <Store className="h-4.5 w-4.5" />
          </button>
        </div>
      </header>

      {/* Selector de Modo táctil (Entrada / Venta) */}
      <div
        role="group"
        aria-label="Modo del escáner"
        className="mb-3.5 grid grid-cols-2 gap-2 rounded-3xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200/80"
      >
        <button
          type="button"
          onClick={() => setMode('entrada')}
          aria-pressed={mode === 'entrada'}
          className={`flex min-h-13 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-extrabold transition-all active:scale-[0.98] ${
            mode === 'entrada'
              ? 'bg-brand-500 text-white shadow-md shadow-brand-500/25'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <ArrowDownToLine className="h-4 w-4" />
          Entrada (+1)
        </button>

        <button
          type="button"
          onClick={() => setMode('venta')}
          aria-pressed={mode === 'venta'}
          className={`flex min-h-13 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-extrabold transition-all active:scale-[0.98] ${
            mode === 'venta'
              ? 'bg-coral-500 text-white shadow-md shadow-coral-500/25'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <ShoppingBag className="h-4 w-4" />
          Venta (-1)
        </button>
      </div>

      {/* Cámara Escáner (bajo demanda para ahorrar batería y permisos) */}
      <div className="relative">
        {cameraActive ? (
          <div className="space-y-2">
            <div className="relative">
              <BarcodeScanner
                onDetected={processBarcode}
                paused={registerModalOpen || processing}
                cooldownMs={2000}
                accentMode={mode}
              />

              <button
                type="button"
                onClick={() => setCameraActive(false)}
                className="absolute left-3 top-3 inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-slate-900/80 px-3 text-xs font-extrabold text-white shadow-lg backdrop-blur transition hover:bg-slate-900 active:scale-95"
              >
                <CameraOff className="h-4 w-4 text-red-300" />
                Apagar cámara
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/90 bg-white px-5 py-7 text-center shadow-sm">
            <div
              className={`mb-3 flex h-14 w-14 items-center justify-center rounded-2xl ${
                mode === 'entrada'
                  ? 'bg-brand-50 text-brand-600'
                  : 'bg-red-50 text-coral-600'
              }`}
            >
              <ScanBarcode className="h-7 w-7" />
            </div>
            <p className="text-sm font-extrabold text-slate-900">
              Cámara apagada
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
              Actívala solo cuando quieras escanear cajas o usa el campo de código manual abajo.
            </p>
            <button
              type="button"
              onClick={() => setCameraActive(true)}
              className={`mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-extrabold text-white shadow-md transition active:scale-[0.98] ${
                mode === 'entrada'
                  ? 'bg-brand-500 shadow-brand-500/25 hover:bg-brand-600'
                  : 'bg-coral-500 shadow-coral-500/25 hover:bg-coral-600'
              }`}
            >
              <Camera className="h-4.5 w-4.5" />
              Activar escáner con cámara
            </button>
          </div>
        )}

        {processing && (
          <div className="absolute inset-0 flex items-center justify-center rounded-3xl bg-slate-950/60 backdrop-blur-xs">
            <div className="flex items-center gap-2.5 rounded-2xl bg-white px-5 py-3 text-sm font-bold text-slate-900 shadow-xl">
              <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
              Buscando producto...
            </div>
          </div>
        )}
      </div>

      {/* Entrada manual de respaldo */}
      <form onSubmit={handleManualSubmit} className="mt-3 flex gap-2">
        <div className="relative flex-1">
          <Keyboard className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <label htmlFor="manual-barcode-input" className="visually-hidden">
            Escribir código de barras manualmente
          </label>
          <input
            id="manual-barcode-input"
            type="text"
            inputMode="numeric"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="go"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Escribir código manual..."
            className="min-h-12 w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-3 font-mono text-sm font-semibold text-slate-800 shadow-xs placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-brand-500"
          />
        </div>
        <button
          type="submit"
          disabled={processing || !manualCode.trim()}
          className="min-h-12 shrink-0 rounded-2xl bg-slate-900 px-4 text-sm font-bold text-white transition hover:bg-slate-800 active:scale-95 disabled:opacity-40"
        >
          Aplicar
        </button>
      </form>

      {/* Tarjeta flotante del último producto escaneado */}
      {lastProduct ? (
        <section
          aria-label="Último producto escaneado"
          className="mt-4 rounded-3xl border border-brand-200 bg-white p-4 shadow-lg shadow-brand-900/5"
        >
          <div className="flex items-start gap-3.5">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-slate-100 ring-1 ring-slate-200/80">
              {lastProduct.imagen_url ? (
                <img
                  src={lastProduct.imagen_url}
                  alt={lastProduct.nombre}
                  crossOrigin="anonymous"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-slate-400">
                  <Package className="h-8 w-8" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700">
                  <Sparkles className="h-3 w-3" />
                  {lastActionLabel}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProduct(lastProduct);
                    setRegisterModalOpen(true);
                  }}
                  aria-label="Editar producto"
                  className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>

              <h2 className="mt-1 truncate text-base font-extrabold text-slate-900">
                {lastProduct.nombre}
              </h2>

              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-lg font-extrabold text-brand-700">
                  {formatCurrency(getPrecioEfectivo(lastProduct))}
                </span>
                {tieneOferta(lastProduct) && (
                  <span className="text-xs font-semibold text-slate-400 line-through">
                    {formatCurrency(lastProduct.precio_catalogo)}
                  </span>
                )}
                <span className="ml-auto font-mono text-[11px] text-slate-400">
                  {lastProduct.codigo_barras}
                </span>
              </div>
            </div>
          </div>

          {/* Controles rápidos +1 / -1 para cajas con varias piezas */}
          <div className="mt-3.5 flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-3.5 py-2.5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Stock actual
              </p>
              <p className="text-2xl font-extrabold leading-none text-slate-900">
                {lastProduct.stock}{' '}
                <span className="text-xs font-semibold text-slate-500">
                  {lastProduct.stock === 1 ? 'pieza' : 'piezas'}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={adjustingQuick || lastProduct.stock <= 0}
                onClick={() => handleQuickStockDelta(-1)}
                aria-label="Restar una pieza"
                className="flex h-12 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs transition hover:bg-red-50 hover:text-red-600 active:scale-95 disabled:opacity-40"
              >
                <Minus className="h-5 w-5" />
              </button>
              <button
                type="button"
                disabled={adjustingQuick}
                onClick={() => handleQuickStockDelta(1)}
                aria-label="Sumar una pieza"
                className="flex h-12 w-14 items-center justify-center rounded-2xl bg-brand-500 text-white shadow-md shadow-brand-500/20 transition hover:bg-brand-600 active:scale-95 disabled:opacity-50"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="mt-4 rounded-3xl border border-dashed border-slate-300 bg-white/70 px-4 py-5 text-center">
          <p className="text-sm font-bold text-slate-700">
            Escanea cualquier producto para empezar
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Si el código es nuevo, se abrirá el registro rápido automáticamente con foto desde tu cámara.
          </p>
        </div>
      )}

      {/* Modal de Registro Rápido / Edición */}
      <ProductFormModal
        open={registerModalOpen}
        onClose={() => {
          setRegisterModalOpen(false);
          setEditingProduct(null);
          setGlobalMatch(null);
          setBetterwareMatch(null);
          setPendingBarcode('');
        }}
        initialBarcode={pendingBarcode}
        globalTemplate={globalMatch}
        betterwareTemplate={betterwareMatch}
        productToEdit={editingProduct}
        onSaved={(saved, isNew) => {
          setLastProduct(saved);
          setLastActionLabel(
            isNew ? `Nuevo producto (${saved.stock} en stock)` : 'Producto actualizado'
          );
          playEntradaFeedback();
          showToast(
            isNew ? `Registrado: ${saved.nombre}` : `Actualizado: ${saved.nombre}`,
            'success',
            `Stock: ${saved.stock} · ${formatCurrency(getPrecioEfectivo(saved))}`
          );
        }}
      />

      <StoreProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}
