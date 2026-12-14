import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AdminPinGate } from './components/AdminPinGate';
import { BottomNav } from './components/BottomNav';
import { ToastProvider } from './components/ToastProvider';

const CatalogPage = lazy(() =>
  import('./pages/CatalogPage').then((m) => ({ default: m.CatalogPage }))
);
const InventoryPage = lazy(() =>
  import('./pages/InventoryPage').then((m) => ({ default: m.InventoryPage }))
);
const SalesPage = lazy(() =>
  import('./pages/SalesPage').then((m) => ({ default: m.SalesPage }))
);
const ScannerPage = lazy(() =>
  import('./pages/ScannerPage').then((m) => ({ default: m.ScannerPage }))
);
const StatusCreatorPage = lazy(() =>
  import('./pages/StatusCreatorPage').then((m) => ({ default: m.StatusCreatorPage }))
);

function RouteFallback() {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center p-6">
      <div className="h-9 w-9 animate-spin rounded-full border-4 border-brand-200 border-t-brand-500" />
    </div>
  );
}

function AdminLayout() {
  return (
    <AdminPinGate>
      <div className="min-h-dvh bg-[#F4F8F8]">
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
        <BottomNav />
      </div>
    </AdminPinGate>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          {/* Ruta pública limpia para clientas (sin barra de administración) */}
          <Route
            path="/catalogo"
            element={
              <Suspense fallback={<RouteFallback />}>
                <CatalogPage />
              </Suspense>
            }
          />

          {/* Rutas de administración móvil-primero */}
          <Route element={<AdminLayout />}>
            <Route path="/escaner" element={<ScannerPage />} />
            <Route path="/inventario" element={<InventoryPage />} />
            <Route path="/estados" element={<StatusCreatorPage />} />
            <Route path="/ventas" element={<SalesPage />} />
          </Route>

          <Route path="/" element={<Navigate to="/escaner" replace />} />
          <Route path="*" element={<Navigate to="/escaner" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
