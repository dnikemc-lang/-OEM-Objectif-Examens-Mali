import React, { useEffect, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { BrandLogo, useBrand } from '../context/BrandContext';
import { useAuth } from '../context/AuthContext';
import { apiUrl } from '../lib/api';
import { PWAInstallButton } from './pwa/PWAInstallButton';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

interface PublicStats {
  activeSchools: number;
  publishedExams: number;
  totalSubmissions: number;
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const { brand } = useBrand();
  const { user } = useAuth();
  const [examCode, setExamCode] = useState('');
  const [examCodeError, setExamCodeError] = useState<string | null>(null);
  const [trackingCode, setTrackingCode] = useState('');
  const [showCopyInput, setShowCopyInput] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [stats, setStats] = useState<PublicStats>({
    activeSchools: 0,
    publishedExams: 0,
    totalSubmissions: 0,
  });

  useEffect(() => {
    fetch(apiUrl('/api/public/overview'))
      .then(async (r) => {
        const ct = r.headers.get('content-type') || '';
        if (!r.ok || !ct.includes('application/json')) return null;
        return r.json();
      })
      .then((data) => {
        if (data?.stats) {
          setStats(data.stats);
        }
      })
      .catch(() => {});
  }, []);

  const handleOpenExam = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = examCode.trim().toUpperCase();
    if (!cleaned) {
      setExamCodeError('Veuillez saisir le code communiqué par votre enseignant.');
      return;
    }
    setExamCodeError(null);
    onNavigate(`/exam/${encodeURIComponent(cleaned)}`);
  };

  const handleOpenCopy = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = trackingCode.trim().toUpperCase();
    if (cleaned) {
      onNavigate(`/resultats/${encodeURIComponent(cleaned)}`);
    } else {
      onNavigate('/resultats');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9FC] text-[#161124]">
      {/* Minimal Clean Top Bar */}
      <header className="bg-white border-b border-[#E5E0F0]">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-left cursor-pointer shrink-0"
          >
            <BrandLogo surface="light" />
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5C5470]">
            <button
              type="button"
              onClick={() => onNavigate('/examens')}
              className="hover:text-[#3B0F70] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Examens ouverts
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/resultats')}
              className="hover:text-[#3B0F70] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Consulter une copie
            </button>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Aide sur l’utilisation d’OEM"
              className="p-2 rounded-lg text-[#5C5470] hover:text-[#3B0F70] hover:bg-[#F4F1FA] transition-colors cursor-pointer"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
            {user ? (
              <button
                type="button"
                onClick={() => onNavigate(user.role === 'admin' ? '/admin' : '/enseignant')}
                className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg bg-[#3B0F70] text-white text-xs sm:text-sm font-medium hover:bg-[#5B21B6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Mon espace
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/espace')}
                className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg border border-[#3B0F70] text-[#3B0F70] text-xs sm:text-sm font-medium hover:bg-[#F4F1FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Se connecter
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content: Centered Headline + 2 Cards (Élèves / Enseignants) */}
      <main className="flex-1 flex flex-col justify-between">
        <section className="py-7 sm:py-10 px-4 sm:px-6">
          <div className="max-w-5xl mx-auto">
            <div className="text-center max-w-3xl mx-auto mb-7 sm:mb-8">
              <h1 className="font-display font-bold text-2xl sm:text-4xl text-[#3B0F70] tracking-tight text-balance">
                Créez et organisez vos examens scolaires en ligne avec OEM.
              </h1>
              <p className="mt-2.5 text-sm sm:text-base text-[#5C5470]">
                {brand.tagline}
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-8 items-stretch">
              {/* Left Card: Élèves */}
              <div className="bg-white rounded-lg border border-[#E5E0F0] shadow-sm overflow-hidden flex flex-col">
                <div className="bg-[#3B0F70] text-white py-3 px-6 text-center font-display font-semibold text-base">
                  Élèves
                </div>

                <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-6">
                  <form onSubmit={handleOpenExam} className="space-y-4">
                    <div>
                      <label
                        htmlFor="home-exam-code"
                        className="block text-sm font-medium text-[#3B0F70] mb-2"
                      >
                        Entrez le code de l&apos;examen
                      </label>
                      <input
                        id="home-exam-code"
                        type="text"
                        value={examCode}
                        onChange={(e) => {
                          setExamCode(e.target.value);
                          if (examCodeError) setExamCodeError(null);
                        }}
                        placeholder="Ex. : OEM-A4F2B1"
                        className="w-full px-4 py-3 rounded-md border-2 border-[#3B0F70]/45 focus:border-[#3B0F70] focus:outline-none font-mono text-base text-[#130724] placeholder:text-[#968CA8]"
                      />
                      {examCodeError && (
                        <p className="mt-1.5 text-xs text-red-700">{examCodeError}</p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <button
                        type="submit"
                        className="px-6 py-2.5 rounded-md bg-[#3B0F70] text-white text-xs sm:text-sm font-semibold tracking-wide hover:bg-[#5B21B6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        ACCÉDER À L&apos;EXAMEN
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('/examens')}
                        className="text-xs font-medium text-[#5B21B6] underline hover:text-[#3B0F70] cursor-pointer"
                      >
                        Code oublié ? Voir les examens ouverts
                      </button>
                    </div>
                  </form>

                  <div className="pt-5 border-t border-[#E5E0F0] space-y-3">
                    <p className="text-sm text-[#161124]">
                      Accéder à une copie corrigée ou enregistrée
                    </p>

                    {!showCopyInput ? (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setShowCopyInput(true)}
                          className="px-5 py-2.5 rounded-md border border-[#3B0F70]/50 text-[#3B0F70] text-xs sm:text-sm font-semibold tracking-wide hover:bg-[#F4F1FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          ACCÉDER À MA COPIE
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleOpenCopy} className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          aria-label="Code de suivi de copie"
                          value={trackingCode}
                          onChange={(e) => setTrackingCode(e.target.value)}
                          placeholder="Code de suivi (Ex. OEM-2026-841A)"
                          className="flex-1 px-3.5 py-2 rounded-md border border-[#E5E0F0] font-mono text-sm focus:outline-none focus:border-[#3B0F70]"
                        />
                        <button
                          type="submit"
                          className="px-5 py-2 rounded-md border border-[#3B0F70] text-[#3B0F70] text-xs font-semibold hover:bg-[#F4F1FA] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          OUVRIR
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Card: Enseignants */}
              <div className="bg-white rounded-lg border border-[#E5E0F0] shadow-sm overflow-hidden flex flex-col">
                <div className="bg-[#5B21B6] text-white py-3 px-6 text-center font-display font-semibold text-base">
                  Enseignants
                </div>

                <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-8">
                  <ul className="space-y-3 text-sm sm:text-[15px] text-[#161124] leading-relaxed">
                    <li>- Créez vos examens et devoirs en quelques clics.</li>
                    <li>- Visualisez les notions non comprises par épreuve et par élève.</li>
                    <li>- Corrigez automatiquement les QCM, annotez et notez les rédactions.</li>
                    <li>- Partagez vos liens par classe et exportez en Excel et PDF.</li>
                  </ul>

                  <div className="flex flex-wrap items-center justify-end gap-3">
                    {user ? (
                      <button
                        type="button"
                        onClick={() => onNavigate(user.role === 'admin' ? '/admin' : '/enseignant')}
                        className="px-6 py-2.5 rounded-md bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold tracking-wide hover:bg-[#3B0F70] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        ACCÉDER À MON ESPACE
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onNavigate('/espace?mode=register')}
                          className="px-5 py-2.5 rounded-md border border-[#5B21B6]/50 text-[#5B21B6] text-xs sm:text-sm font-semibold tracking-wide hover:bg-[#F4F1FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          CRÉER UN COMPTE
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('/espace?mode=login')}
                          className="px-6 py-2.5 rounded-md bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold tracking-wide hover:bg-[#3B0F70] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          SE CONNECTER
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Bottom Stats Strip (clean white section like reference) */}
        <section className="bg-white border-t border-[#E5E0F0] py-7 px-4 sm:px-6">
          <div className="max-w-4xl mx-auto text-center">
            <p className="font-display font-semibold text-lg sm:text-2xl text-[#3B0F70] leading-snug">
              Plateforme OEM — Objectif Examens Mali :
            </p>
            <p className="mt-2 font-display font-semibold text-base sm:text-xl text-[#130724]">
              <span className="text-[#D4AF37] font-bold tabular-nums">{stats.publishedExams}</span>{' '}
              examen{stats.publishedExams > 1 ? 's' : ''} publié{stats.publishedExams > 1 ? 's' : ''},{' '}
              <span className="text-[#D4AF37] font-bold tabular-nums">{stats.totalSubmissions}</span>{' '}
              copie{stats.totalSubmissions > 1 ? 's' : ''} rendue{stats.totalSubmissions > 1 ? 's' : ''} et{' '}
              <span className="text-[#D4AF37] font-bold tabular-nums">{stats.activeSchools}</span>{' '}
              établissement{stats.activeSchools > 1 ? 's' : ''} actif{stats.activeSchools > 1 ? 's' : ''}.
            </p>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-[#E5E0F0] py-4 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5C5470]">
          <span>© {new Date().getFullYear()} OEM — Objectif Examens Mali</span>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => onNavigate('/examens')} className="hover:text-[#3B0F70] cursor-pointer">
              Espace Élève
            </button>
            <button type="button" onClick={() => onNavigate('/resultats')} className="hover:text-[#3B0F70] cursor-pointer">
              Consulter une copie
            </button>
            <button type="button" onClick={() => onNavigate('/espace')} className="hover:text-[#3B0F70] cursor-pointer">
              Espace Enseignant
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </footer>

      {/* Help Modal */}
      {helpOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="oem-help-title"
        >
          <div className="bg-white rounded-xl border border-[#E5E0F0] max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 id="oem-help-title" className="font-display font-bold text-lg text-[#130724]">
                Comment fonctionne OEM ?
              </h2>
              <button
                type="button"
                aria-label="Fermer l’aide"
                onClick={() => setHelpOpen(false)}
                className="p-1.5 rounded-lg text-[#5C5470] hover:bg-[#F4F1FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-[#5C5470] leading-relaxed">
              <p>
                <strong className="text-[#130724]">Pour les élèves :</strong> aucun compte n&apos;est nécessaire. Saisissez le code d&apos;examen fourni par votre enseignant, renseignez votre identité et composez. Conservez le code de suivi remis à la fin pour consulter votre copie et vos résultats.
              </p>
              <p>
                <strong className="text-[#130724]">Pour les enseignants :</strong> créez votre compte ou connectez-vous pour concevoir vos examens, copier-coller des questions depuis Word, diffuser les codes aux classes et corriger les copies.
              </p>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium cursor-pointer"
              >
                Compris
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
