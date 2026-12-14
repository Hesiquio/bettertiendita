import { useState, type FormEvent, type ReactNode } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { ADMIN_PIN, STORE_NAME } from '../lib/supabase';

const SESSION_KEY = 'bettertiendita_pin_unlocked';

export function AdminPinGate({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState<boolean>(() => {
    if (!ADMIN_PIN) return true;
    return sessionStorage.getItem(SESSION_KEY) === ADMIN_PIN;
  });
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  if (unlocked) return <>{children}</>;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (pin.trim() === ADMIN_PIN) {
      sessionStorage.setItem(SESSION_KEY, ADMIN_PIN);
      setUnlocked(true);
      setError(false);
    } else {
      setError(true);
      setPin('');
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-brand-500 to-brand-700 px-5 py-10 text-white">
      <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-slate-900 shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <Lock className="h-7 w-7" />
        </div>
        <h1 className="text-center text-xl font-extrabold text-slate-900">{STORE_NAME}</h1>
        <p className="mt-1 text-center text-sm text-slate-500">
          Ingresa tu PIN de administradora para gestionar el inventario.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="admin-pin-input" className="visually-hidden">
              PIN de administrador
            </label>
            <input
              id="admin-pin-input"
              type="password"
              inputMode="numeric"
              autoFocus
              required
              maxLength={8}
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                if (error) setError(false);
              }}
              placeholder="••••"
              className="min-h-14 w-full rounded-2xl border border-slate-300 bg-slate-50 text-center text-2xl font-extrabold tracking-[0.5em] text-slate-900 focus:border-brand-500 focus:bg-white"
            />
            {error && (
              <p role="alert" className="mt-2 text-center text-xs font-semibold text-red-600">
                PIN incorrecto. Inténtalo de nuevo.
              </p>
            )}
          </div>

          <button
            type="submit"
            className="flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 text-base font-extrabold text-white shadow-lg shadow-brand-500/25 transition hover:bg-brand-600 active:scale-[0.98]"
          >
            <ShieldCheck className="h-5 w-5" />
            Entrar
          </button>
        </form>
      </div>
    </div>
  );
}
