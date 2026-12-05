import React, { createContext, useCallback, useContext, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiUrl } from '../lib/api';
import { AuthUser } from '../types/oem';

interface RegisterParams {
  fullName: string;
  email: string;
  password: string;
  schoolId?: number | null;
}

interface AdminBootstrapParams {
  fullName: string;
  email: string;
  password: string;
  setupKey?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  authenticating: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<AuthUser | null>;
  signInWithEmail: (email: string, password: string) => Promise<AuthUser | null>;
  signInAdmin: (email: string, password: string) => Promise<AuthUser | null>;
  bootstrapAdmin: (params: AdminBootstrapParams) => Promise<AuthUser | null>;
  registerAccount: (params: RegisterParams) => Promise<AuthUser | null>;
  logout: () => Promise<void>;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  token: null,
  authenticating: false,
  authError: null,
  clearAuthError: () => {},
  signInWithGoogle: async () => null,
  signInWithEmail: async () => null,
  signInAdmin: async () => null,
  bootstrapAdmin: async () => null,
  registerAccount: async () => null,
  logout: async () => {},
  authFetch: fetch,
});

async function safeReadJson(resp: Response): Promise<any> {
  const ct = resp.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    return null;
  }
  return resp.json().catch(() => null);
}

function formatFirebaseAuthError(err: any): string {
  const code = typeof err?.code === 'string' ? err.code : '';
  const message = typeof err?.message === 'string' ? err.message : '';
  if (code === 'auth/unauthorized-domain' || message.includes('auth/unauthorized-domain')) {
    const host =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : 'ce domaine';
    return `Connexion Google bloquée : le domaine « ${host} » n’est pas encore autorisé dans Firebase Console (projet zesty-vehicle-4zp7b → Authentication → Paramètres → Domaines autorisés). Ajoutez « ${host} » dans Firebase ou connectez-vous avec votre email et mot de passe.`;
  }
  if (code === 'auth/popup-closed-by-user' || message.includes('auth/popup-closed-by-user')) {
    return 'La fenêtre de connexion Google a été fermée avant la confirmation.';
  }
  if (code === 'auth/popup-blocked' || message.includes('auth/popup-blocked')) {
    return 'La fenêtre Google a été bloquée par votre navigateur. Autorisez les fenêtres contextuelles ou utilisez votre email.';
  }
  if (code === 'auth/network-request-failed' || message.includes('auth/network-request-failed')) {
    return 'Erreur réseau lors de la communication avec Firebase. Vérifiez votre connexion Internet.';
  }
  if (message === 'Failed to fetch') {
    return 'Le serveur API et la base de données ne sont pas joignables depuis cet environnement.';
  }
  return message || 'Connexion Google interrompue.';
}

function formatApiFailure(err: any, fallback: string): string {
  const message = typeof err?.message === 'string' ? err.message : '';
  if (message === 'Failed to fetch') {
    return 'Le serveur API et la base de données PostgreSQL ne sont pas joignables depuis cet environnement (vérifiez VITE_API_BASE_URL ou utilisez l’URL complète du serveur).';
  }
  return message || fallback;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authenticating, setAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const signInWithGoogle = useCallback(async () => {
    if (!auth) {
      setAuthError('Connexion Google indisponible sur cet environnement. Utilisez votre email et mot de passe.');
      return null;
    }
    setAuthenticating(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const resp = await fetch(apiUrl('/api/auth/session'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
      });
      const data = await safeReadJson(resp);
      if (!resp.ok || !data?.user) {
        throw new Error(
          data?.error ||
            'Le serveur API et la base de données ne sont pas joignables depuis cet hébergement statique. Utilisez l’URL complète de l’application ou configurez VITE_API_BASE_URL.'
        );
      }
      setToken(idToken);
      setUser(data.user);
      return data.user as AuthUser;
    } catch (err: any) {
      setAuthError(formatFirebaseAuthError(err));
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthenticating(true);
    setAuthError(null);
    try {
      const resp = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await safeReadJson(resp);
      if (!resp.ok || !data?.user || !data?.token) {
        throw new Error(
          data?.error ||
            'Service de connexion indisponible : aucun serveur API connecté (VITE_API_BASE_URL requis sur GitHub Pages).'
        );
      }
      setToken(data.token);
      setUser(data.user);
      return data.user as AuthUser;
    } catch (err: any) {
      setAuthError(formatApiFailure(err, 'Identifiants incorrects.'));
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, []);

  const registerAccount = useCallback(async (params: RegisterParams) => {
    setAuthenticating(true);
    setAuthError(null);
    try {
      const resp = await fetch(apiUrl('/api/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await safeReadJson(resp);
      if (!resp.ok || !data?.user || !data?.token) {
        throw new Error(
          data?.error ||
            'Création de compte impossible : aucun serveur API et base de données connectés.'
        );
      }
      setToken(data.token);
      setUser(data.user);
      return data.user as AuthUser;
    } catch (err: any) {
      setAuthError(formatApiFailure(err, 'Impossible de créer le compte.'));
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, []);

  const signInAdmin = useCallback(async (email: string, password: string) => {
    setAuthenticating(true);
    setAuthError(null);
    try {
      const resp = await fetch(apiUrl('/api/admin/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await safeReadJson(resp);
      if (!resp.ok || !data?.user || !data?.token) {
        throw new Error(
          data?.error ||
            'Console administrative inaccessible : aucun serveur API connecté.'
        );
      }
      setToken(data.token);
      setUser(data.user);
      return data.user as AuthUser;
    } catch (err: any) {
      setAuthError(formatApiFailure(err, 'Connexion administrateur refusée.'));
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, []);

  const bootstrapAdmin = useCallback(async (params: AdminBootstrapParams) => {
    setAuthenticating(true);
    setAuthError(null);
    try {
      const resp = await fetch(apiUrl('/api/admin/bootstrap'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await safeReadJson(resp);
      if (!resp.ok || !data?.user || !data?.token) {
        throw new Error(
          data?.error ||
            'Initialisation administrateur impossible sans serveur API connecté.'
        );
      }
      setToken(data.token);
      setUser(data.user);
      return data.user as AuthUser;
    } catch (err: any) {
      setAuthError(formatApiFailure(err, 'Impossible d’initialiser le compte administrateur.'));
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setToken(null);
    setUser(null);
    setAuthError(null);
    if (auth) {
      try {
        await signOut(auth);
      } catch {
        // Ignore if signed in via email/password session
      }
    }
  }, []);

  const authFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const target = typeof input === 'string' ? apiUrl(input) : input;
      return fetch(target, { ...init, headers });
    },
    [token]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        authenticating,
        authError,
        clearAuthError,
        signInWithGoogle,
        signInWithEmail,
        signInAdmin,
        bootstrapAdmin,
        registerAccount,
        logout,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  return useContext(AuthContext);
}
