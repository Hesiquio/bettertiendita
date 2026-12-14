import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { STORE_NAME, supabase } from '../lib/supabase';
import type { PerfilTienda } from '../types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  perfil: PerfilTienda | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (params: {
    email: string;
    password: string;
    nombreTienda: string;
    whatsapp?: string;
  }) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  updatePerfil: (updates: {
    nombre_tienda: string;
    slug: string;
    whatsapp: string | null;
  }) => Promise<PerfilTienda>;
  refreshPerfil: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function slugifyStoreName(input: string): string {
  const base = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return base || 'mi-tiendita';
}

function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) {
    return 'Correo o contraseña incorrectos.';
  }
  if (m.includes('email not confirmed')) {
    return 'Tu correo aún no está confirmado. Revisa tu bandeja de entrada o spam.';
  }
  if (m.includes('user already registered')) {
    return 'Ya existe una cuenta registrada con este correo. Inicia sesión.';
  }
  if (m.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (m.includes('rate limit') || m.includes('too many requests')) {
    return 'Demasiados intentos seguidos. Espera un momento e intenta de nuevo.';
  }
  return message;
}

async function ensureUserPerfil(authUser: User): Promise<PerfilTienda | null> {
  const { data: existing, error: fetchError } = await supabase
    .from('perfiles')
    .select('*')
    .eq('id', authUser.id)
    .maybeSingle();

  if (fetchError) {
    // Si la tabla perfiles aún no existe en BD, no bloquear el arranque
    console.warn('[Auth] No se pudo consultar perfiles:', fetchError.message);
    return null;
  }

  if (existing) {
    return existing as PerfilTienda;
  }

  const meta = (authUser.user_metadata ?? {}) as Record<string, unknown>;
  const defaultName =
    (typeof meta.nombre_tienda === 'string' && meta.nombre_tienda.trim()) ||
    authUser.email?.split('@')[0] ||
    STORE_NAME;
  const defaultWhatsapp =
    typeof meta.whatsapp === 'string' ? meta.whatsapp.replace(/\D/g, '') || null : null;

  const baseSlug = slugifyStoreName(defaultName);
  const candidateSlug = `${baseSlug}-${authUser.id.slice(0, 4)}`;

  const { data: created, error: insertError } = await supabase
    .from('perfiles')
    .insert({
      id: authUser.id,
      slug: candidateSlug,
      nombre_tienda: defaultName,
      whatsapp: defaultWhatsapp,
    })
    .select('*')
    .single();

  if (insertError) {
    console.warn('[Auth] No se pudo crear perfil inicial:', insertError.message);
    return null;
  }

  return created as PerfilTienda;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<PerfilTienda | null>(null);
  const [loading, setLoading] = useState(true);

  const loadPerfil = useCallback(async (u: User | null) => {
    if (!u) {
      setPerfil(null);
      return;
    }
    const p = await ensureUserPerfil(u);
    setPerfil(p);
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        setSession(data.session);
        await loadPerfil(data.session?.user ?? null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      loadPerfil(nextSession?.user ?? null).catch(() => {});
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadPerfil]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) throw new Error(translateAuthError(error.message));
  }, []);

  const signUp = useCallback(
    async ({
      email,
      password,
      nombreTienda,
      whatsapp,
    }: {
      email: string;
      password: string;
      nombreTienda: string;
      whatsapp?: string;
    }) => {
      const cleanName = nombreTienda.trim() || STORE_NAME;
      const cleanPhone = whatsapp?.replace(/\D/g, '') || '';

      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            nombre_tienda: cleanName,
            whatsapp: cleanPhone || null,
          },
        },
      });

      if (error) throw new Error(translateAuthError(error.message));

      if (data.session?.user) {
        const p = await ensureUserPerfil(data.session.user);
        setPerfil(p);
        return { needsEmailConfirmation: false };
      }

      return { needsEmailConfirmation: true };
    },
    []
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setSession(null);
    setPerfil(null);
  }, []);

  const updatePerfil = useCallback(
    async (updates: { nombre_tienda: string; slug: string; whatsapp: string | null }) => {
      if (!session?.user) throw new Error('Debes iniciar sesión primero.');
      const cleanSlug = slugifyStoreName(updates.slug);
      const cleanPhone = updates.whatsapp?.replace(/\D/g, '') || null;

      const { data, error } = await supabase
        .from('perfiles')
        .upsert({
          id: session.user.id,
          nombre_tienda: updates.nombre_tienda.trim() || STORE_NAME,
          slug: cleanSlug,
          whatsapp: cleanPhone,
        })
        .select('*')
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new Error('Ese enlace personalizado ya está en uso por otra tiendita. Elige otro.');
        }
        throw new Error(error.message);
      }

      const updated = data as PerfilTienda;
      setPerfil(updated);
      return updated;
    },
    [session]
  );

  const refreshPerfil = useCallback(async () => {
    await loadPerfil(session?.user ?? null);
  }, [loadPerfil, session]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      perfil,
      loading,
      signIn,
      signUp,
      signOut,
      updatePerfil,
      refreshPerfil,
    }),
    [session, perfil, loading, signIn, signUp, signOut, updatePerfil, refreshPerfil]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
