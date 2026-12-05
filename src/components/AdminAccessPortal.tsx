import React, { useEffect, useState } from 'react';
import { ArrowLeft, ExternalLink, KeyRound, Lock, ShieldAlert, UserCheck } from 'lucide-react';
import { BrandLogo } from '../context/BrandContext';
import { useAuth } from '../context/AuthContext';
import { apiUrl } from '../lib/api';

interface AdminAccessPortalProps {
  onNavigate: (path: string) => void;
}

function isInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export const AdminAccessPortal: React.FC<AdminAccessPortalProps> = ({ onNavigate }) => {
  const {
    user,
    authenticating,
    authError,
    needsNewTabForGoogle,
    clearAuthError,
    signInAdmin,
    bootstrapAdmin,
    signInWithGoogle,
    logout,
  } = useAuth();

  const [loadingStatus, setLoadingStatus] = useState(true);
  const [hasAdmin, setHasAdmin] = useState(true);
  const [requiresSetupKey, setRequiresSetupKey] = useState(false);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Admin login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // First-run creator bootstrap fields
  const [fullName, setFullName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [setupKey, setSetupKey] = useState('');

  useEffect(() => {
    clearAuthError();
    fetch(apiUrl('/api/auth/bootstrap-status'))
      .then(async (r) => {
        const ct = r.headers.get('content-type') || '';
        if (!r.ok || !ct.includes('application/json')) {
          setApiUnavailable(true);
          return null;
        }
        return r.json();
      })
      .then((data) => {
        if (data && typeof data.hasAdmin === 'boolean') {
          setHasAdmin(data.hasAdmin);
          setRequiresSetupKey(Boolean(data.requiresSetupKey));
          setApiUnavailable(false);
        }
      })
      .catch(() => {
        setApiUnavailable(true);
      })
      .finally(() => setLoadingStatus(false));
  }, [clearAuthError]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!email.trim() || !password) {
      setLocalError('Veuillez saisir votre email et votre mot de passe administrateur.');
      return;
    }
    const logged = await signInAdmin(email.trim(), password);
    if (logged && logged.role === 'admin') {
      onNavigate('/admin');
    }
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (fullName.trim().length < 2) {
      setLocalError('Veuillez saisir votre nom complet.');
      return;
    }
    if (!setupEmail.trim()) {
      setLocalError('Veuillez saisir votre adresse email.');
      return;
    }
    if (setupPassword.length < 8) {
      setLocalError('Le mot de passe créateur doit contenir au moins 8 caractères.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setLocalError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    const logged = await bootstrapAdmin({
      fullName: fullName.trim(),
      email: setupEmail.trim(),
      password: setupPassword,
      setupKey: requiresSetupKey ? setupKey.trim() : undefined,
    });
    if (logged && logged.role === 'admin') {
      onNavigate('/admin');
    }
  };

  const handleGoogleAdmin = async () => {
    setLocalError(null);
    const logged = await signInWithGoogle();
    if (!logged) return;
    if (logged.role === 'admin') {
      onNavigate('/admin');
    } else {
      setLocalError(
        'Ce compte Google est un compte enseignant et ne dispose pas des droits de console administrative.'
      );
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-[#130724] text-white flex flex-col">
      <header className="border-b border-white/10 bg-[#130724]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer">
            <BrandLogo surface="dark" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-violet-200 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à l&apos;accueil
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-lg w-full mx-auto px-4 sm:px-6 py-12 flex flex-col justify-center">
        <div className="rounded-2xl bg-white text-[#161124] border border-[#E5E0F0] shadow-2xl overflow-hidden">
          <div className="bg-[#3B0F70] text-white px-6 py-5 flex items-center gap-3">
            <KeyRound className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <div>
              <h1 className="font-display font-bold text-lg">
                Console Administrative OEM
              </h1>
              <p className="text-xs text-violet-100/85">
                Accès strictement réservé au créateur et aux administrateurs de la plateforme
              </p>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-5">
            {user && user.role !== 'admin' ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-start gap-3 text-sm text-red-800">
                  <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Accès refusé pour les comptes enseignants</p>
                    <p className="mt-1 text-xs leading-relaxed">
                      Vous êtes actuellement connecté en tant que <strong>{user.fullName}</strong> (Enseignant).
                      L&apos;espace enseignant est dédié aux examens, quiz et corrections : il ne donne pas accès à la console administrative.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('/enseignant')}
                    className="px-4 py-2 rounded-lg border border-[#E5E0F0] text-xs font-medium text-[#161124] hover:bg-[#FAF9FC] cursor-pointer"
                  >
                    Revenir à l&apos;Espace Enseignant
                  </button>
                  <button
                    type="button"
                    onClick={logout}
                    className="px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium hover:bg-[#5B21B6] cursor-pointer"
                  >
                    Changer de compte
                  </button>
                </div>
              </div>
            ) : loadingStatus ? (
              <p className="text-sm text-[#5C5470] text-center py-6">
                Vérification de la console administrative...
              </p>
            ) : apiUnavailable ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs text-amber-900 leading-relaxed">
                  <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <p className="font-semibold text-sm">Serveur API et base de données non connectés</p>
                    <p>
                      Cet hébergement statique (ex. GitHub Pages) affiche uniquement l&apos;interface frontend sans serveur Node.js ni base PostgreSQL.
                    </p>
                    <p>
                      Pour activer la console administrateur, importer le logo OEM et enregistrer toutes les données en base de données, ouvrez l&apos;URL complète de l&apos;application ou configurez la variable <code className="font-mono bg-amber-100 px-1 rounded">VITE_API_BASE_URL</code> dans GitHub Actions (et <code className="font-mono bg-amber-100 px-1 rounded">CORS_ALLOWED_ORIGINS</code> sur le serveur).
                    </p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('/')}
                    className="px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium hover:bg-[#5B21B6] cursor-pointer"
                  >
                    Retour à l&apos;accueil
                  </button>
                </div>
              </div>
            ) : (
              <>
                {displayError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 space-y-2">
                    <p>{displayError}</p>
                    {needsNewTabForGoogle && typeof window !== 'undefined' && (
                      <a
                        href={window.location.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-semibold text-[#3B0F70] underline"
                      >
                        Ouvrir la console dans un nouvel onglet
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}

                {!hasAdmin ? (
                  <form onSubmit={handleBootstrap} className="space-y-4">
                    <div className="rounded-xl bg-[#F4F1FA] border border-[#3B0F70]/25 p-3.5 text-xs text-[#3B0F70] leading-relaxed">
                      <strong>Première initialisation :</strong> créez le compte <strong>Administrateur Créateur</strong> pour activer la console, importer le logo officiel OEM et ajouter d&apos;autres administrateurs.
                    </div>

                    <div>
                      <label htmlFor="adm-boot-name" className="block text-xs font-medium text-[#161124] mb-1">
                        Nom complet *
                      </label>
                      <input
                        id="adm-boot-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nom du concepteur / administrateur"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>

                    <div>
                      <label htmlFor="adm-boot-email" className="block text-xs font-medium text-[#161124] mb-1">
                        Email administrateur *
                      </label>
                      <input
                        id="adm-boot-email"
                        type="email"
                        required
                        value={setupEmail}
                        onChange={(e) => setSetupEmail(e.target.value)}
                        placeholder="dnikemc@gmail.com"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="adm-boot-pass" className="block text-xs font-medium text-[#161124] mb-1">
                          Mot de passe (8 car. min.) *
                        </label>
                        <input
                          id="adm-boot-pass"
                          type="password"
                          required
                          minLength={8}
                          value={setupPassword}
                          onChange={(e) => setSetupPassword(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                        />
                      </div>
                      <div>
                        <label htmlFor="adm-boot-confirm" className="block text-xs font-medium text-[#161124] mb-1">
                          Confirmation *
                        </label>
                        <input
                          id="adm-boot-confirm"
                          type="password"
                          required
                          minLength={8}
                          value={setupConfirm}
                          onChange={(e) => setSetupConfirm(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                        />
                      </div>
                    </div>

                    {requiresSetupKey && (
                      <div>
                        <label htmlFor="adm-boot-key" className="block text-xs font-medium text-[#161124] mb-1">
                          Clé serveur d&apos;initialisation *
                        </label>
                        <input
                          id="adm-boot-key"
                          type="password"
                          required
                          value={setupKey}
                          onChange={(e) => setSetupKey(e.target.value)}
                          placeholder="ADMIN_SETUP_KEY"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] font-mono text-sm"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={authenticating}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#3B0F70] text-white font-semibold text-sm hover:bg-[#5B21B6] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {authenticating ? 'Initialisation...' : 'Activer la console administrateur'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleAdminLogin} className="space-y-4">
                    <div>
                      <label htmlFor="adm-login-email" className="block text-xs font-medium text-[#161124] mb-1">
                        Email administrateur
                      </label>
                      <input
                        id="adm-login-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="admin@oem.ml"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-login-pass" className="block text-xs font-medium text-[#161124] mb-1">
                        Mot de passe
                      </label>
                      <input
                        id="adm-login-pass"
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Votre mot de passe"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={authenticating}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#3B0F70] text-white font-semibold text-sm hover:bg-[#5B21B6] disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Lock className="w-4 h-4" />
                      {authenticating ? 'Connexion...' : 'Entrer dans la console'}
                    </button>
                  </form>
                )}

                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-[#E5E0F0]" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-white px-3 text-[#5C5470]">ou</span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={authenticating}
                  onClick={handleGoogleAdmin}
                  className="w-full py-2.5 px-4 rounded-lg border border-[#E5E0F0] bg-white text-[#161124] font-medium text-sm hover:bg-[#FAF9FC] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4 text-[#3B0F70]" />
                  {authenticating ? 'Connexion Google en cours...' : 'Connexion Google Créateur'}
                </button>

                {isInIframe() && (
                  <p className="text-[11px] text-[#5C5470] text-center">
                    Si la fenêtre Google ne s&apos;ouvre pas dans l&apos;aperçu :{' '}
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#3B0F70] underline inline-flex items-center gap-1"
                    >
                      ouvrir dans un nouvel onglet
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </p>
                )}

                <p className="text-[11px] text-[#5C5470] text-center pt-1">
                  Raccourci d&apos;accès rapide depuis toute la plateforme :{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-[#FAF9FC] border border-[#E5E0F0] font-mono text-[10px]">
                    Ctrl + Shift + A
                  </kbd>{' '}
                  ou{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-[#FAF9FC] border border-[#E5E0F0] font-mono text-[10px]">
                    Alt + Shift + A
                  </kbd>
                </p>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
