import React, { createContext, useCallback, useContext, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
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
      const resp = await fetch('/api/auth/session', {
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
            'Le serveur API n’est pas joignable depuis cet aperçu statique. Démarrez le serveur Node/Express pour la connexion.'
        );
      }
      setToken(idToken);
      setUser(data.user);
      return data.user as AuthUser;
    } catch (err: any) {
      setAuthError(err?.message || 'Connexion Google interrompue.');
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthenticating(true);
    setAuthError(null);
    try {
      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await safeReadJson(resp);
      if (!resp.ok || !data?.user || !data?.token) {
        throw new Error(
          data?.error ||
            'Service de connexion indisponible dans un aperçu statique sans serveur.'
        );
      }
      setToken(data.token);
      setUser(data.user);
      return data.user as AuthUser;
    } catch (err: any) {
      setAuthError(err?.message || 'Identifiants incorrects.');
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, []);

  const registerAccount = useCallback(async (params: RegisterParams) => {
    setAuthenticating(true);
    setAuthError(null);
    try {
      const resp = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await safeReadJson(resp);
      if (!resp.ok || !data?.user || !data?.token) {
        throw new Error(
          data?.error ||
            'Création de compte impossible sans le serveur API actif.'
        );
      }
      setToken(data.token);
      setUser(data.user);
      return data.user as AuthUser;
    } catch (err: any) {
      setAuthError(err?.message || 'Impossible de créer le compte.');
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, []);

  const signInAdmin = useCallback(async (email: string, password: string) => {
    setAuthenticating(true);
    setAuthError(null);
    try {
      const resp = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await safeReadJson(resp);
      if (!resp.ok || !data?.user || !data?.token) {
        throw new Error(
          data?.error ||
            'Console administrative inaccessible depuis cet aperçu statique.'
        );
      }
      setToken(data.token);
      setUser(data.user);
      return data.user as AuthUser;
    } catch (err: any) {
      setAuthError(err?.message || 'Connexion administrateur refusée.');
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, []);

  const bootstrapAdmin = useCallback(async (params: AdminBootstrapParams) => {
    setAuthenticating(true);
    setAuthError(null);
    try {
      const resp = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await safeReadJson(resp);
      if (!resp.ok || !data?.user || !data?.token) {
        throw new Error(
          data?.error ||
            'Initialisation administrateur impossible sans le serveur API actif.'
        );
      }
      setToken(data.token);
      setUser(data.user);
      return data.user as AuthUser;
    } catch (err: any) {
      setAuthError(err?.message || 'Impossible d’initialiser le compte administrateur.');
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
      return fetch(input, { ...init, headers });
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
