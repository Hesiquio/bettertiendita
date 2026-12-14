import { useEffect, useId, useState, type FormEvent } from 'react';
import { Copy, ExternalLink, Loader2, LogOut, Save, Store } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ModalDialog } from './ModalDialog';
import { useToast } from './ToastProvider';
import { slugifyStoreName, useAuth } from '../contexts/AuthContext';

interface StoreProfileModalProps {
  open: boolean;
  onClose: () => void;
}

export function StoreProfileModal({ open, onClose }: StoreProfileModalProps) {
  const { user, perfil, updatePerfil, signOut } = useAuth();
  const { showToast } = useToast();
  const idPrefix = useId();

  const [nombreTienda, setNombreTienda] = useState('');
  const [slug, setSlug] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNombreTienda(perfil?.nombre_tienda ?? '');
    setSlug(perfil?.slug ?? '');
    setWhatsapp(perfil?.whatsapp ?? '');
  }, [open, perfil]);

  const publicUrl = `${window.location.origin}/catalogo/${slugifyStoreName(slug || perfil?.slug || 'mi-tiendita')}`;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!nombreTienda.trim()) {
      setError('Escribe el nombre de tu tiendita.');
      return;
    }
    setSaving(true);
    try {
      await updatePerfil({
        nombre_tienda: nombreTienda,
        slug: slug || nombreTienda,
        whatsapp: whatsapp || null,
      });
      showToast('Perfil de tiendita guardado', 'success');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar el perfil.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      showToast('Enlace de tu catálogo copiado', 'success', publicUrl);
    } catch {
      window.prompt('Copia tu enlace público:', publicUrl);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Mi Tiendita y Cuenta"
      subtitle={user?.email ?? ''}
    >
      <form onSubmit={handleSave} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700"
          >
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor={`${idPrefix}-store`}
            className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
          >
            Nombre de tu tiendita
          </label>
          <input
            id={`${idPrefix}-store`}
            type="text"
            required
            value={nombreTienda}
            onChange={(e) => setNombreTienda(e.target.value)}
            placeholder="Ej. Tiendita Betterware de Ana"
            className="min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 font-semibold text-slate-900 focus:border-brand-500"
          />
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-slug`}
            className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
          >
            Enlace personalizado del catálogo
          </label>
          <input
            id={`${idPrefix}-slug`}
            type="text"
            required
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="ej. ana-betterware"
            className="min-h-12 w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 font-mono text-sm font-semibold text-slate-900 focus:border-brand-500 focus:bg-white"
          />
          <div className="mt-2 flex items-center gap-2 rounded-2xl bg-brand-50 p-2.5 text-xs">
            <Store className="h-4 w-4 shrink-0 text-brand-600" />
            <span className="min-w-0 flex-1 truncate font-mono text-[11px] font-semibold text-brand-900">
              {publicUrl}
            </span>
            <button
              type="button"
              onClick={handleCopyUrl}
              aria-label="Copiar enlace"
              className="rounded-xl bg-white p-2 text-brand-700 shadow-xs hover:bg-brand-100"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <Link
              to={`/catalogo/${slugifyStoreName(slug || perfil?.slug || 'mi-tiendita')}`}
              onClick={onClose}
              aria-label="Ver mi catálogo público"
              className="rounded-xl bg-brand-500 p-2 text-white shadow-xs hover:bg-brand-600"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-wa`}
            className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
          >
            WhatsApp para recibir pedidos
          </label>
          <input
            id={`${idPrefix}-wa`}
            type="tel"
            inputMode="numeric"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="Con lada, solo números (ej. 5215512345678)"
            className="min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 font-medium text-slate-900 focus:border-brand-500"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Cuando tus clientas toquen &quot;Pedir por WhatsApp&quot; en tu catálogo, el mensaje llegará directo a este número.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 px-4 text-sm font-extrabold text-white shadow-md shadow-brand-500/20 transition hover:bg-brand-600 active:scale-[0.98] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Guardar cambios
        </button>

        <div className="border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={async () => {
              onClose();
              await signOut();
            }}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 text-sm font-extrabold text-red-700 transition hover:bg-red-100 active:scale-[0.98]"
          >
            <LogOut className="h-4 w-4" />
            Cerrar sesión
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
