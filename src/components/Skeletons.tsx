export function InventoryListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Cargando productos">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex animate-pulse items-center gap-3.5 rounded-3xl border border-slate-200/70 bg-white p-3.5 shadow-sm"
        >
          <div className="h-20 w-20 shrink-0 rounded-2xl bg-slate-200" />
          <div className="flex-1 space-y-2.5">
            <div className="h-4 w-3/4 rounded-lg bg-slate-200" />
            <div className="h-3 w-1/3 rounded-lg bg-slate-100" />
            <div className="flex items-center justify-between pt-1">
              <div className="h-5 w-20 rounded-lg bg-teal-100" />
              <div className="h-9 w-28 rounded-xl bg-slate-100" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function CatalogGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-busy="true" aria-label="Cargando catálogo">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-sm animate-pulse"
        >
          <div className="aspect-square w-full bg-slate-200" />
          <div className="space-y-2 p-3">
            <div className="h-4 w-4/5 rounded-lg bg-slate-200" />
            <div className="h-5 w-1/2 rounded-lg bg-teal-100" />
            <div className="h-10 w-full rounded-xl bg-emerald-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SalesListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Cargando movimientos">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="flex animate-pulse items-center gap-3 rounded-2xl border border-slate-200/70 bg-white p-3.5"
        >
          <div className="h-12 w-12 shrink-0 rounded-xl bg-slate-200" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-2/3 rounded bg-slate-200" />
            <div className="h-3 w-1/2 rounded bg-slate-100" />
          </div>
          <div className="h-6 w-16 rounded-lg bg-slate-200" />
        </div>
      ))}
    </div>
  );
}
