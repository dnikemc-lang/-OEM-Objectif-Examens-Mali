import React, { createContext, useCallback, useContext, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { AuthUser } from '../types/oem';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  authenticating: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<AuthUser | null>;
  signInDemo: (role: 'admin' | 'teacher') => Promise<AuthUser | null>;
  logout: () => Promise<void>;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  token: null,
  authenticating: false,
  authError: null,
  signInWithGoogle: async () => null,
  signInDemo: async () => null,
  logout: async () => {},
  authFetch: fetch,
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authenticating, setAuthenticating] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const signInWithGoogle = useCallback(async () => {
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
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Échec de validation de la session.');
      }
      const data = await resp.json();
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

  const signInDemo = useCallback(async (role: 'admin' | 'teacher') => {
    setAuthenticating(true);
    setAuthError(null);
    try {
      const resp = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Impossible d’ouvrir la session de démonstration.');
      }
      setToken(data.token);
      setUser(data.user);
      return data.user as AuthUser;
    } catch (err: any) {
      setAuthError(err?.message || 'Erreur de connexion démo.');
      return null;
    } finally {
      setAuthenticating(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setToken(null);
    setUser(null);
    setAuthError(null);
    try {
      await signOut(auth);
    } catch {
      // Ignore if signed in via demo token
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
        signInWithGoogle,
        signInDemo,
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
