import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ExternalLink, Shield, UserCheck } from 'lucide-react';
import { BrandLogo } from '../context/BrandContext';
import { useAuth } from '../context/AuthContext';
import { apiUrl } from '../lib/api';
import { School } from '../types/oem';

interface LoginPortalProps {
  initialMode?: 'login' | 'register';
  onNavigate: (path: string) => void;
}

export const LoginPortal: React.FC<LoginPortalProps> = ({
  initialMode = 'login',
  onNavigate,
}) => {
  const {
    user,
    authenticating,
    authError,
    needsNewTabForGoogle,
    clearAuthError,
    signInWithGoogle,
    signInWithEmail,
    registerAccount,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [schools, setSchools] = useState<School[]>([]);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register form
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [schoolId, setSchoolId] = useState<string>('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    fetch(apiUrl('/api/public/overview'))
      .then(async (r) => {
        const ct = r.headers.get('content-type') || '';
        if (!r.ok || !ct.includes('application/json')) {
          setApiUnavailable(true);
          return null;
        }
        return r.json();
      })
      .then((data) => {
        if (data?.schools) {
          setSchools(data.schools);
          setApiUnavailable(false);
        }
      })
      .catch(() => {
        setApiUnavailable(true);
      });
  }, []);

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setLocalError(null);
    clearAuthError();
  };

  const handleGoogleLogin = async () => {
    setLocalError(null);
    const logged = await signInWithGoogle();
    if (logged) {
      onNavigate('/enseignant');
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!loginEmail.trim() || !loginPassword) {
      setLocalError('Veuillez saisir votre adresse email et votre mot de passe.');
      return;
    }
    const logged = await signInWithEmail(loginEmail.trim(), loginPassword);
    if (logged) {
      onNavigate('/enseignant');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (fullName.trim().length < 2) {
      setLocalError('Veuillez saisir votre nom complet.');
      return;
    }
    if (!regEmail.trim()) {
      setLocalError('Veuillez saisir votre adresse email.');
      return;
    }
    if (regPassword.length < 6) {
      setLocalError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    if (regPassword !== regConfirm) {
      setLocalError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    const logged = await registerAccount({
      fullName: fullName.trim(),
      email: regEmail.trim(),
      password: regPassword,
      schoolId: schoolId ? Number(schoolId) : null,
    });
    if (logged) {
      onNavigate('/enseignant');
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-[#FAF9FC] flex flex-col">
      <header className="bg-white border-b border-[#E5E0F0]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer">
            <BrandLogo surface="light" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#5C5470] hover:text-[#3B0F70] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à l&apos;accueil
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-xl w-full mx-auto px-4 sm:px-6 py-12">
        <div className="rounded-xl bg-white border border-[#E5E0F0] shadow-sm overflow-hidden">
          <div className="bg-[#3B0F70] text-white px-6 py-4 flex items-center gap-3">
            <Shield className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <div>
              <h1 className="font-display font-bold text-lg">
                Espace Enseignant
              </h1>
              <p className="text-xs text-violet-100/80">
                Créez vos examens, quiz et corrigez les copies de vos élèves
              </p>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            {user ? (
              <div className="rounded-xl bg-[#F4F1FA] border border-[#E5E0F0] p-5 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#5C5470]">Session active</p>
                    <p className="font-display font-semibold text-base text-[#130724]">
                      {user.fullName}
                    </p>
                    <p className="text-xs text-[#5C5470]">
                      {user.email} · {user.role === 'admin' ? 'Administrateur' : 'Enseignant'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={logout}
                    className="px-3 py-1.5 rounded-lg border border-[#E5E0F0] bg-white text-xs font-medium text-[#161124] hover:bg-gray-50 cursor-pointer"
                  >
                    Se déconnecter
                  </button>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigate('/enseignant')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] cursor-pointer"
                  >
                    Ouvrir l&apos;Espace Enseignant
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 p-1 bg-[#FAF9FC] border border-[#E5E0F0] rounded-lg">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className={`py-2 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                      mode === 'login'
                        ? 'bg-white text-[#3B0F70] shadow-sm'
                        : 'text-[#5C5470] hover:text-[#130724]'
                    }`}
                  >
                    Se connecter
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('register')}
                    className={`py-2 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                      mode === 'register'
                        ? 'bg-white text-[#3B0F70] shadow-sm'
                        : 'text-[#5C5470] hover:text-[#130724]'
                    }`}
                  >
                    Créer un compte
                  </button>
                </div>

                {apiUnavailable && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                    <strong>Aperçu statique sans serveur :</strong> GitHub Pages seul ne peut pas exécuter la base de données PostgreSQL. Ouvrez l&apos;URL complète de l&apos;application ou configurez <code className="font-mono bg-amber-100 px-1 rounded">VITE_API_BASE_URL</code> pour enregistrer vos comptes et examens.
                  </div>
                )}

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
                        Ouvrir dans un nouvel onglet
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}

                {mode === 'login' ? (
                  <form onSubmit={handleEmailLogin} className="space-y-4">
                    <div>
                      <label htmlFor="login-email" className="block text-xs font-medium text-[#161124] mb-1.5">
                        Adresse email
                      </label>
                      <input
                        id="login-email"
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="enseignant@etablissement.ml"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>
                    <div>
                      <label htmlFor="login-password" className="block text-xs font-medium text-[#161124] mb-1.5">
                        Mot de passe
                      </label>
                      <input
                        id="login-password"
                        type="password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Votre mot de passe"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={authenticating}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#3B0F70] text-white font-semibold text-sm hover:bg-[#5B21B6] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {authenticating ? 'Connexion en cours...' : 'Se connecter'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleRegister} className="space-y-4">
                    <div>
                      <label htmlFor="reg-name" className="block text-xs font-medium text-[#161124] mb-1.5">
                        Nom complet *
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ex. Fatoumata Traoré"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-email" className="block text-xs font-medium text-[#161124] mb-1.5">
                        Adresse email *
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="nom@etablissement.ml"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>
                    {schools.length > 0 && (
                      <div>
                        <label htmlFor="reg-school" className="block text-xs font-medium text-[#161124] mb-1.5">
                          Établissement (optionnel)
                        </label>
                        <select
                          id="reg-school"
                          value={schoolId}
                          onChange={(e) => setSchoolId(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                        >
                          <option value="">Sélectionner un établissement</option>
                          {schools.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} ({s.city})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-password" className="block text-xs font-medium text-[#161124] mb-1.5">
                          Mot de passe *
                        </label>
                        <input
                          id="reg-password"
                          type="password"
                          required
                          minLength={6}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="6 caractères min."
                          className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                        />
                      </div>
                      <div>
                        <label htmlFor="reg-confirm" className="block text-xs font-medium text-[#161124] mb-1.5">
                          Confirmation *
                        </label>
                        <input
                          id="reg-confirm"
                          type="password"
                          required
                          minLength={6}
                          value={regConfirm}
                          onChange={(e) => setRegConfirm(e.target.value)}
                          placeholder="Répéter le mot de passe"
                          className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={authenticating}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#5B21B6] text-white font-semibold text-sm hover:bg-[#3B0F70] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {authenticating ? 'Création en cours...' : 'Créer mon compte'}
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
                  onClick={handleGoogleLogin}
                  className="w-full py-2.5 px-4 rounded-lg border border-[#E5E0F0] bg-white text-[#161124] font-medium text-sm hover:bg-[#FAF9FC] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4 text-[#3B0F70]" />
                  {authenticating ? 'Connexion Google en cours...' : 'Continuer avec Google'}
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
