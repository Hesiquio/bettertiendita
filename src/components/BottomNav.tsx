import { NavLink } from 'react-router-dom';
import { BarChart3, Boxes, ScanBarcode, Sparkles } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/escaner', label: 'Escáner', icon: ScanBarcode },
  { to: '/inventario', label: 'Inventario', icon: Boxes },
  { to: '/estados', label: 'Estados', icon: Sparkles },
  { to: '/ventas', label: 'Ventas', icon: BarChart3 },
] as const;

export function BottomNav() {
  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-lg pb-safe shadow-[0_-4px_24px_rgba(15,23,42,0.06)]"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4 px-2 pt-1.5">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl px-1 transition-all active:scale-95 ${
                isActive
                  ? 'text-brand-600 font-extrabold'
                  : 'text-slate-500 font-semibold hover:text-slate-800'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`flex h-8 w-12 items-center justify-center rounded-full transition-colors ${
                    isActive ? 'bg-brand-100 text-brand-700' : 'bg-transparent'
                  }`}
                >
                  <Icon className="h-5 w-5" strokeWidth={isActive ? 2.4 : 2} />
                </span>
                <span className="text-[11px] leading-none">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
