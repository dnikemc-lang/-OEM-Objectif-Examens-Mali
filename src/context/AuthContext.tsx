import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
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
  needsNewTabForGoogle: boolean;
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
  needsNewTabForGoogle: false,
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

function isEmbeddedIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function formatFirebaseAuthError(err: any): { message: string; needsNewTab: boolean } {
  const code = typeof err?.code === 'string' ? err.code : '';
  const message = typeof err?.message === 'string' ? err.message : '';

  if (code === 'auth/unauthorized-domain' || message.includes('auth/unauthorized-domain')) {
    const host =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : 'ce domaine';
    return {
      message: `Connexion Google bloquée : le domaine « ${host} » n’est pas encore autorisé dans Firebase Console (projet zesty-vehicle-4zp7b → Authentication → Paramètres → Domaines autorisés). Ajoutez « ${host} » ou utilisez votre email et mot de passe.`,
      needsNewTab: false,
    };
  }
  if (
    code === 'auth/popup-blocked' ||
    message.includes('auth/popup-blocked') ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    message.includes('auth/operation-not-supported-in-this-environment')
  ) {
    return {
      message: isEmbeddedIframe()
        ? 'Votre navigateur a bloqué la fenêtre Google dans cet aperçu intégré. Cliquez sur « Ouvrir dans un nouvel onglet » ci-dessous pour vous connecter avec Google, ou utilisez votre email et mot de passe.'
        : 'La fenêtre Google a été bloquée par votre navigateur. Autorisez les popups pour ce site puis réessayez.',
      needsNewTab: isEmbeddedIframe(),
    };
  }
  if (code === 'auth/cancelled-popup-request' || message.includes('auth/cancelled-popup-request')) {
    return {
      message: 'Une tentative de connexion Google est déjà en cours ou a été bloquée par le navigateur. Réessayez ou ouvrez dans un nouvel onglet.',
      needsNewTab: isEmbeddedIframe(),
    };
  }
  if (code === 'auth/popup-closed-by-user' || message.includes('auth/popup-closed-by-user')) {
    return {
      message: 'La fenêtre de connexion Google a été fermée avant la confirmation.',
      needsNewTab: false,
    };
  }
  if (code === 'auth/network-request-failed' || message.includes('auth/network-request-failed')) {
    return {
      message: 'Erreur réseau lors de la communication avec Firebase. Vérifiez votre connexion Internet.',
      needsNewTab: false,
    };
  }
  if (message === 'Failed to fetch') {
    return {
      message: 'Le serveur API et la base de données ne sont pas joignables depuis cet environnement.',
      needsNewTab: false,
    };
  }
  return {
    message: message || 'Connexion Google interrompue.',
    needsNewTab: isEmbeddedIframe(),
  };
}

function formatApiFailure(err: any, fallback: string): string {
  const message = typeof err?.message === 'string' ? err.message : '';
  if (message === 'Failed to fetch') {
    return 'Le serveur API et la base de données PostgreSQL ne sont pas joignables depuis cet environnement.';
  }
  return message || fallback;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authenticating, setAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsNewTabForGoogle, setNeedsNewTabForGoogle] = useState(false);
  const manualLogoutRef = useRef(false);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setNeedsNewTabForGoogle(false);
  }, []);

  const exchangeFirebaseToken = useCallback(async (idToken: string): Promise<AuthUser | null> => {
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
          'Le serveur API et la base de données ne sont pas joignables depuis cet hébergement statique.'
      );
    }
    setToken(idToken);
    setUser(data.user);
    return data.user as AuthUser;
  }, []);

  useEffect(() => {
    if (!auth) return;
    let active = true;

    getRedirectResult(auth)
      .then(async (res) => {
        if (!active || !res?.user || manualLogoutRef.current) return;
        const idToken = await res.user.getIdToken();
        await exchangeFirebaseToken(idToken);
      })
      .catch((err) => {
        if (!active) return;
        const formatted = formatFirebaseAuthError(err);
        setAuthError(formatted.message);
        setNeedsNewTabForGoogle(formatted.needsNewTab);
      });

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!active || !fbUser || manualLogoutRef.current) return;
      try {
        const idToken = await fbUser.getIdToken();
        if (!active || manualLogoutRef.current) return;
        await exchangeFirebaseToken(idToken);
      } catch {
        // Ignore silent restore errors (user can explicitly sign in)
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [exchangeFirebaseToken]);

  const signInWithGoogle = useCallback(async () => {
    if (!auth) {
      setAuthError('Connexion Google indisponible sur cet environnement. Utilisez votre email et mot de passe.');
      return null;
    }
    manualLogoutRef.current = false;
    setAuthenticating(true);
    setAuthError(null);
    setNeedsNewTabForGoogle(false);
    try {
      // Reuse active Firebase session immediately if already authenticated
      if (auth.currentUser) {
        try {
          const idToken = await auth.currentUser.getIdToken(true);
          const restored = await exchangeFirebaseToken(idToken);
          if (restored) return restored;
        } catch {
          // Proceed to interactive Google popup
        }
      }

      googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      return await exchangeFirebaseToken(idToken);
    } catch (err: any) {
      const code = typeof err?.code === 'string' ? err.code : '';
      if (code === 'auth/popup-blocked' && !isEmbeddedIframe()) {
        try {
          await signInWithRedirect(auth, googleAuthProvider);
          return null;
        } catch (redirectErr: any) {
          const formatted = formatFirebaseAuthError(redirectErr);
          setAuthError(formatted.message);
          setNeedsNewTabForGoogle(formatted.needsNewTab);
          return null;
        }
      }
      const formatted = formatFirebaseAuthError(err);
      setAuthError(formatted.message);
      setNeedsNewTabForGoogle(formatted.needsNewTab);
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, [exchangeFirebaseToken]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthenticating(true);
    setAuthError(null);
    setNeedsNewTabForGoogle(false);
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
            'Service de connexion indisponible : aucun serveur API connecté.'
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
    setNeedsNewTabForGoogle(false);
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
    setNeedsNewTabForGoogle(false);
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
    setNeedsNewTabForGoogle(false);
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
    manualLogoutRef.current = true;
    setToken(null);
    setUser(null);
    setAuthError(null);
    setNeedsNewTabForGoogle(false);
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
        needsNewTabForGoogle,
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
