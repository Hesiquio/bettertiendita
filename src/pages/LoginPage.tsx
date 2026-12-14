import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  ShoppingBag,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { STORE_NAME } from '../lib/supabase';

export function LoginPage() {
  const { user, loading, signIn, signUp } = useAuth();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [nombreTienda, setNombreTienda] = useState('');
  const [whatsapp, setWhatsapp] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F4F8F8]">
        <Loader2 className="h-9 w-9 animate-spin text-brand-500" />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/escaner" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setConfirmationSent(false);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else {
        if (!nombreTienda.trim()) {
          setError('Escribe el nombre de tu tiendita o tu nombre.');
          setSubmitting(false);
          return;
        }
        const res = await signUp({
          email,
          password,
          nombreTienda,
          whatsapp,
        });
        if (res.needsEmailConfirmation) {
          setConfirmationSent(true);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar el acceso.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-gradient-to-b from-brand-500 via-brand-600 to-teal-800 px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        {/* Branding */}
        <div className="mb-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-3xl bg-white/18 shadow-lg backdrop-blur">
            <ShoppingBag className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">{STORE_NAME}</h1>
          <p className="mt-1 text-sm text-teal-100">
            Tu inventario privado + Banco Global compartido de productos
          </p>
        </div>

        {/* Tarjeta de acceso */}
        <div className="rounded-[2rem] bg-white p-6 shadow-2xl">
          {/* Selector Iniciar sesión / Crear cuenta */}
          <div
            role="tablist"
            aria-label="Modo de acceso"
            className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError(null);
                setConfirmationSent(false);
              }}
              className={`min-h-11 rounded-xl text-sm font-extrabold transition ${
                mode === 'login'
                  ? 'bg-white text-brand-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup');
                setError(null);
                setConfirmationSent(false);
              }}
              className={`min-h-11 rounded-xl text-sm font-extrabold transition ${
                mode === 'signup'
                  ? 'bg-white text-brand-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Crear cuenta
            </button>
          </div>

          {confirmationSent ? (
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5 text-center">
              <CheckCircle2 className="mx-auto mb-2.5 h-10 w-10 text-emerald-600" />
              <h2 className="text-base font-extrabold text-emerald-950">
                ¡Cuenta creada! Revisa tu correo
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-emerald-800">
                Enviamos un enlace de confirmación a <strong>{email}</strong>. Confírmalo y luego
                inicia sesión aquí.
              </p>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setConfirmationSent(false);
                }}
                className="mt-4 min-h-11 w-full rounded-2xl bg-emerald-600 px-4 text-sm font-extrabold text-white hover:bg-emerald-700"
              >
                Ir a Iniciar sesión
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700"
                >
                  {error}
                </div>
              )}

              {mode === 'signup' && (
                <>
                  <div>
                    <label
                      htmlFor="signup-store-name"
                      className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
                    >
                      Nombre de tu tiendita <span aria-hidden="true" className="text-red-500">*</span>
                    </label>
                    <input
                      id="signup-store-name"
                      name="store_name"
                      type="text"
                      required
                      enterKeyHint="next"
                      value={nombreTienda}
                      onChange={(e) => setNombreTienda(e.target.value)}
                      placeholder="Ej. Tiendita de María"
                      className="field-input min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 font-medium text-slate-900 focus:border-brand-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="signup-whatsapp"
                      className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
                    >
                      Tu WhatsApp para pedidos <span className="font-normal text-slate-400">(opc.)</span>
                    </label>
                    <input
                      id="signup-whatsapp"
                      name="whatsapp"
                      type="tel"
                      inputMode="numeric"
                      enterKeyHint="next"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      placeholder="Ej. 5215512345678"
                      className="min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 font-medium text-slate-900 focus:border-brand-500"
                    />
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
                >
                  Correo electrónico <span aria-hidden="true" className="text-red-500">*</span>
                </label>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  required
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  className="field-input min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 font-medium text-slate-900 focus:border-brand-500"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1 block text-xs font-bold uppercase tracking-wider text-slate-600"
                >
                  Contraseña <span aria-hidden="true" className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    enterKeyHint="done"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="field-input min-h-12 w-full rounded-2xl border border-slate-300 bg-white pl-4 pr-12 font-medium text-slate-900 focus:border-brand-500"
                  />
                  <button
                    type="button"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    {showPassword ? <EyeOff className="h-4.5 w-4.5" /> : <Eye className="h-4.5 w-4.5" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-brand-500 px-5 text-base font-extrabold text-white shadow-lg shadow-brand-500/25 transition hover:bg-brand-600 active:scale-[0.98] disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    {mode === 'login' ? 'Entrando...' : 'Creando cuenta...'}
                  </>
                ) : mode === 'login' ? (
                  <>
                    <LogIn className="h-5 w-5" />
                    Entrar a mi inventario
                  </>
                ) : (
                  <>
                    <UserPlus className="h-5 w-5" />
                    Crear mi tiendita
                  </>
                )}
              </button>
            </form>
          )}

          <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-brand-50/75 p-3 text-xs text-brand-900">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
            <p className="leading-snug">
              Tu stock, precios y ventas son <strong>100% privados</strong>, y además aprovechas las
              fotos y fichas del <strong>Banco Global</strong> compartido.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
