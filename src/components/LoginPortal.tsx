import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, GraduationCap, Shield, UserCheck } from 'lucide-react';
import { BrandLogo } from '../context/BrandContext';
import { useAuth } from '../context/AuthContext';

interface LoginPortalProps {
  onNavigate: (path: string) => void;
}

export const LoginPortal: React.FC<LoginPortalProps> = ({ onNavigate }) => {
  const { user, authenticating, authError, signInWithGoogle, signInDemo, logout } = useAuth();
  const [examCode, setExamCode] = useState('MATH-TSE-2026');
  const [trackingCode, setTrackingCode] = useState('');

  const handleGoogleLogin = async () => {
    const logged = await signInWithGoogle();
    if (logged) {
      onNavigate(logged.role === 'admin' ? '/admin' : '/enseignant');
    }
  };

  const handleDemoLogin = async (role: 'admin' | 'teacher') => {
    const logged = await signInDemo(role);
    if (logged) {
      onNavigate(role === 'admin' ? '/admin' : '/enseignant');
    }
  };

  const handleOpenExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examCode.trim()) return;
    onNavigate(`/exam/${encodeURIComponent(examCode.trim())}`);
  };

  const handleOpenResult = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingCode.trim()) return;
    onNavigate(`/resultats/${encodeURIComponent(trackingCode.trim().toUpperCase())}`);
  };

  return (
    <div className="min-h-screen bg-[#FAF9FC] flex flex-col">
      <header className="bg-white border-b border-[#E5E0F0]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer">
            <BrandLogo surface="light" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#5C5470] hover:text-[#3B0F70] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à l'accueil
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-12">
        <div className="max-w-2xl mb-10">
          <h1 className="font-display font-bold text-3xl text-[#130724]">Accéder à votre espace OEM</h1>
          <p className="mt-2 text-sm sm:text-base text-[#5C5470]">
            Les élèves participent sans compte avec leur code d’examen. Les enseignants et administrateurs se connectent de manière sécurisée.
          </p>
        </div>

        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Student Access */}
          <div className="lg:col-span-5 rounded-2xl bg-white border border-[#E5E0F0] p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#F4F1FA] flex items-center justify-center text-[#3B0F70]">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-semibold text-lg text-[#130724]">Espace Élève</h2>
                <p className="text-xs text-[#5C5470]">Aucun compte requis · Accès direct par code</p>
              </div>
            </div>

            <form onSubmit={handleOpenExam} className="space-y-3">
              <label htmlFor="portal-exam-code" className="block text-xs font-medium text-[#161124]">
                Code de l'examen
              </label>
              <div className="flex gap-2">
                <input
                  id="portal-exam-code"
                  type="text"
                  value={examCode}
                  onChange={(e) => setExamCode(e.target.value)}
                  placeholder="Ex. MATH-TSE-2026"
                  className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-lg bg-[#D4AF37] text-[#130724] font-semibold text-sm hover:bg-[#E5C454] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Participer
                </button>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/examens')}
                className="text-xs font-medium text-[#3B0F70] hover:underline cursor-pointer"
              >
                Voir toutes les épreuves de démonstration disponibles
              </button>
            </form>

            <div className="pt-5 border-t border-[#E5E0F0]">
              <form onSubmit={handleOpenResult} className="space-y-3">
                <label htmlFor="portal-tracking-code" className="block text-xs font-medium text-[#161124]">
                  Consulter ma copie / mes résultats (code de suivi)
                </label>
                <div className="flex gap-2">
                  <input
                    id="portal-tracking-code"
                    type="text"
                    value={trackingCode}
                    onChange={(e) => setTrackingCode(e.target.value)}
                    placeholder="Ex. OEM-2026-841A"
                    className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-lg border border-[#E5E0F0] text-[#161124] font-medium text-sm hover:bg-[#FAF9FC] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Vérifier
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Teacher & Admin Auth */}
          <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E5E0F0] p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#3B0F70] flex items-center justify-center text-white">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-semibold text-lg text-[#130724]">
                  Espace Enseignant & Administration Générale
                </h2>
                <p className="text-xs text-[#5C5470]">Authentification sécurisée avec gestion des rôles</p>
              </div>
            </div>

            {user ? (
              <div className="rounded-xl bg-[#F4F1FA] border border-[#E5E0F0] p-5 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#5C5470]">Session active {user.isDemo ? '· Mode Démonstration' : ''}</p>
                    <p className="font-display font-semibold text-base text-[#130724]">{user.fullName}</p>
                    <p className="text-xs text-[#5C5470]">{user.email} · Rôle : {user.role === 'admin' ? 'Administrateur général' : 'Enseignant'}</p>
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
                    Ouvrir l'Espace Enseignant
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  {user.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => onNavigate('/admin')}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#130724] text-white text-sm font-medium hover:bg-[#2A144A] cursor-pointer"
                    >
                      Ouvrir l'Administration Générale
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div>
                  <button
                    type="button"
                    disabled={authenticating}
                    onClick={handleGoogleLogin}
                    className="w-full py-3 px-4 rounded-xl bg-[#3B0F70] text-white font-medium text-sm hover:bg-[#5B21B6] disabled:opacity-60 transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    <UserCheck className="w-4 h-4" />
                    {authenticating ? 'Connexion en cours...' : 'Se connecter avec Google (Compte officiel)'}
                  </button>
                  <p className="mt-2 text-xs text-[#5C5470]">
                    Utilisez votre compte Google institutionnel ou personnel autorisé pour accéder à vos examens et établissements.
                  </p>
                </div>

                {authError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                    {authError}
                  </div>
                )}

                <div className="pt-6 border-t border-[#E5E0F0]">
                  <p className="text-xs font-medium text-[#130724] mb-1">
                    Environnement de test et de démonstration
                  </p>
                  <p className="text-xs text-[#5C5470] mb-4">
                    Explorez immédiatement les fonctionnalités complètes avec les données de démonstration identifiées.
                  </p>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={authenticating}
                      onClick={() => handleDemoLogin('teacher')}
                      className="py-2.5 px-4 rounded-lg border border-[#3B0F70]/30 bg-[#F4F1FA] text-[#3B0F70] text-sm font-medium hover:bg-[#EAE3F7] transition-colors cursor-pointer"
                    >
                      Démo Enseignant
                    </button>
                    <button
                      type="button"
                      disabled={authenticating}
                      onClick={() => handleDemoLogin('admin')}
                      className="py-2.5 px-4 rounded-lg border border-[#130724]/25 bg-white text-[#130724] text-sm font-medium hover:bg-[#FAF9FC] transition-colors cursor-pointer"
                    >
                      Démo Administrateur
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
