import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  Lock,
  Menu,
  Send,
  ShieldCheck,
  Smartphone,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo, useBrand } from '../context/BrandContext';
import { ExamSummary, School } from '../types/oem';
import { PWAInstallButton } from './pwa/PWAInstallButton';

interface LandingPageProps {
  onNavigate: (path: string) => void;
}

interface PublicOverviewResponse {
  schools: School[];
  exams: ExamSummary[];
  stats: {
    activeSchools: number;
    publishedExams: number;
    totalSubmissions: number;
  };
}

export const LandingPage: React.FC<LandingPageProps> = ({ onNavigate }) => {
  const { brand } = useBrand();
  const [overview, setOverview] = useState<PublicOverviewResponse | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [contactForm, setContactForm] = useState({
    fullName: '',
    organization: '',
    email: '',
    phone: '',
    requestType: 'demonstration',
    message: '',
  });
  const [contactSending, setContactSending] = useState(false);
  const [contactSuccess, setContactSuccess] = useState<string | null>(null);
  const [contactError, setContactError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/public/overview')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setOverview(data);
      })
      .catch(() => {});
  }, []);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    setContactSuccess(null);
    if (!contactForm.fullName.trim() || !contactForm.organization.trim() || !contactForm.email.trim() || !contactForm.message.trim()) {
      setContactError('Merci de compléter tous les champs requis.');
      return;
    }
    setContactSending(true);
    try {
      const resp = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contactForm),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Envoi impossible.');
      }
      setContactSuccess('Votre demande a bien été enregistrée. L’équipe OEM vous contactera rapidement.');
      setContactForm({
        fullName: '',
        organization: '',
        email: '',
        phone: '',
        requestType: 'demonstration',
        message: '',
      });
    } catch (err: any) {
      setContactError(err?.message || 'Erreur lors de l’envoi du formulaire.');
    } finally {
      setContactSending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9FC] text-[#161124]">
      {/* Top Bar: 3-zone contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#E5E0F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a href="#accueil" className="shrink-0">
            <BrandLogo surface="light" />
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#5C5470]">
            <a href="#accueil" className="hover:text-[#3B0F70] transition-colors whitespace-nowrap shrink-0">
              Accueil
            </a>
            <a href="#fonctionnalites" className="hover:text-[#3B0F70] transition-colors whitespace-nowrap shrink-0">
              Fonctionnalités
            </a>
            <a href="#etablissements" className="hover:text-[#3B0F70] transition-colors whitespace-nowrap shrink-0">
              Pour les établissements
            </a>
            <a href="#apropos" className="hover:text-[#3B0F70] transition-colors whitespace-nowrap shrink-0">
              À propos
            </a>
            <a href="#contact" className="hover:text-[#3B0F70] transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/espace')}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Accéder à mon espace
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-2 rounded-lg border border-[#E5E0F0] text-[#161124] hover:bg-[#F4F1FA]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#E5E0F0] bg-white px-4 py-4 space-y-3">
            <a href="#accueil" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium text-[#161124]">
              Accueil
            </a>
            <a href="#fonctionnalites" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium text-[#161124]">
              Fonctionnalités
            </a>
            <a href="#etablissements" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium text-[#161124]">
              Pour les établissements
            </a>
            <a href="#apropos" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium text-[#161124]">
              À propos
            </a>
            <a href="#contact" onClick={() => setMobileMenuOpen(false)} className="block py-2 text-sm font-medium text-[#161124]">
              Contact
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('/espace');
              }}
              className="w-full py-2.5 px-4 rounded-lg bg-[#3B0F70] text-white text-sm font-medium"
            >
              Accéder à mon espace
            </button>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section id="accueil" className="oem-gradient-hero text-white py-14 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="grid lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-mono tracking-wider text-[#F5D77F] mb-4">
                  RÉPUBLIQUE DU MALI · ÉVALUATION SCOLAIRE NUMÉRIQUE
                </p>
                <h1 className="font-display font-bold text-3xl sm:text-5xl leading-tight tracking-tight text-balance">
                  L'éducation malienne entre dans une nouvelle dimension.
                </h1>
                <p className="mt-5 text-base sm:text-lg text-violet-100/90 leading-relaxed max-w-xl">
                  OEM simplifie l'organisation des examens, modernise les évaluations scolaires et rapproche les élèves, les enseignants et les établissements grâce au numérique.
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onNavigate('/examens')}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#D4AF37] text-[#130724] font-semibold text-sm hover:bg-[#E5C454] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Accéder aux examens
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#presentation"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-white/25 text-white font-medium text-sm hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                  >
                    Découvrir la plateforme
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6 flex">
                <div className="w-full rounded-2xl overflow-hidden border border-white/15 bg-[#1D0B38] shadow-2xl min-h-[280px] flex items-center justify-center relative">
                  <img
                    src="/src/assets/images/hero_mali_edtech_1796483817879.jpg"
                    alt="Infrastructure numérique éducative OEM au Mali"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover lg:h-full"
                  />
                </div>
              </div>
            </div>

            {/* 4-column live KPI strip below hero */}
            <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 pt-8 border-t border-white/15">
              <div className="rounded-xl bg-white/5 border border-white/10 p-4">
                <div className="text-2xl font-display font-bold tabular-nums text-[#F5D77F]">
                  {overview?.stats.activeSchools ?? 4}
                </div>
                <div className="mt-1 text-xs text-violet-100/80">Établissements actifs sur OEM</div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-4">
                <div className="text-2xl font-display font-bold tabular-nums text-white">
                  {overview?.stats.publishedExams ?? 2}
                </div>
                <div className="mt-1 text-xs text-violet-100/80">Épreuves ouvertes en ligne</div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-4">
                <div className="text-2xl font-display font-bold tabular-nums text-white">10 s</div>
                <div className="mt-1 text-xs text-violet-100/80">Sauvegarde serveur continue</div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 p-4">
                <div className="text-2xl font-display font-bold tabular-nums text-white">0 compte</div>
                <div className="mt-1 text-xs text-violet-100/80">Requis pour l'élève participant</div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 1: Présentation d'OEM */}
        <section id="presentation" className="py-16 sm:py-20 bg-white border-b border-[#E5E0F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="max-w-3xl">
              <p className="text-xs font-medium tracking-wide text-[#5B21B6]">01 · Présentation d'OEM</p>
              <h2 className="mt-2 font-display font-bold text-2xl sm:text-4xl text-[#130724] text-balance">
                Une infrastructure d'évaluation fiable, pensée pour les réalités scolaires du Mali
              </h2>
              <p className="mt-4 text-base text-[#5C5470] leading-relaxed">
                Objectif Examens Mali (OEM) réunit la simplicité d'accès pour les élèves et la rigueur académique attendue par les enseignants, proviseurs et inspecteurs. Chaque copie est protégée contre les coupures réseau, horodatée par le serveur et dotée d'un code de suivi unique.
              </p>
            </div>

            <div className="mt-12 grid md:grid-cols-3 gap-6">
              <div className="rounded-xl border border-[#E5E0F0] bg-[#FAF9FC] p-6">
                <ShieldCheck className="w-6 h-6 text-[#3B0F70]" />
                <h3 className="mt-4 font-display font-semibold text-lg text-[#130724]">Zéro perte de copie</h3>
                <p className="mt-2 text-sm text-[#5C5470] leading-relaxed">
                  Double sauvegarde automatique toutes les 10 secondes sur le serveur et en cache local IndexedDB pour reprendre sans encombre après une coupure.
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E0F0] bg-[#FAF9FC] p-6">
                <Clock className="w-6 h-6 text-[#3B0F70]" />
                <h3 className="mt-4 font-display font-semibold text-lg text-[#130724]">Chronomètre certifié</h3>
                <p className="mt-2 text-sm text-[#5C5470] leading-relaxed">
                  Heures d'ouverture et de clôture contrôlées par le serveur, alerte visuelle dans les dix dernières minutes et remise automatique à échéance.
                </p>
              </div>
              <div className="rounded-xl border border-[#E5E0F0] bg-[#FAF9FC] p-6">
                <FileSpreadsheet className="w-6 h-6 text-[#3B0F70]" />
                <h3 className="mt-4 font-display font-semibold text-lg text-[#130724]">Procès-verbaux instantanés</h3>
                <p className="mt-2 text-sm text-[#5C5470] leading-relaxed">
                  Pré-correction automatique des QCM et exportation directe en tableaux Excel (.xlsx) et procès-verbaux PDF aux couleurs de votre établissement.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Fonctionnement de la plateforme */}
        <section className="py-16 sm:py-20 bg-[#FAF9FC] border-b border-[#E5E0F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium tracking-wide text-[#5B21B6]">02 · Fonctionnement</p>
              <h2 className="mt-2 font-display font-bold text-2xl sm:text-3xl text-[#130724]">
                De la création du sujet à la publication des notes en quatre étapes
              </h2>
            </div>

            <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                {
                  num: '01.',
                  title: 'Conception rapide',
                  desc: 'L’enseignant rédige ou colle ses questions depuis Word, fixe la durée, le coefficient et le barème.',
                },
                {
                  num: '02.',
                  title: 'Diffusion par lien ou WhatsApp',
                  desc: 'Un code et un lien unique sont générés pour la classe concernée et partagés en un clic.',
                },
                {
                  num: '03.',
                  title: 'Composition sécurisée',
                  desc: 'L’élève renseigne son identité, compose sur téléphone, tablette ou ordinateur et reçoit son reçu.',
                },
                {
                  num: '04.',
                  title: 'Correction & publication',
                  desc: 'Les QCM sont notés automatiquement ; l’enseignant corrige les rédactions et publie les résultats.',
                },
              ].map((step) => (
                <div key={step.num} className="rounded-xl bg-white border border-[#E5E0F0] p-6">
                  <span className="font-mono text-sm font-semibold text-[#D4AF37]">{step.num}</span>
                  <h3 className="mt-3 font-display font-semibold text-base text-[#130724]">{step.title}</h3>
                  <p className="mt-2 text-sm text-[#5C5470] leading-relaxed">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3 & 4: Espace Élèves & Espace Enseignants */}
        <section id="fonctionnalites" className="py-16 sm:py-20 bg-white border-b border-[#E5E0F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-16">
            {/* Espace élèves */}
            <div className="grid lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-[#E5E0F0] bg-[#F4F1FA] min-h-[280px]">
                <img
                  src="/src/assets/images/feature_student_exam_1796483817671.jpg"
                  alt="Élèves maliens composant un examen numérique sur tablette"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-medium text-[#5B21B6]">03 · Espace élèves</p>
                <h2 className="mt-2 font-display font-bold text-2xl sm:text-3xl text-[#130724]">
                  Une participation immédiate, sans création de compte complexe
                </h2>
                <p className="mt-4 text-sm sm:text-base text-[#5C5470] leading-relaxed">
                  L’élève ouvre le lien reçu, renseigne son nom, son prénom, sa classe et son établissement, puis démarre immédiatement son épreuve. Un contrôle d’empreinte empêche les doubles envois et permet la reprise en cas d’interruption.
                </p>
                <ul className="mt-6 space-y-2.5 text-sm text-[#161124]">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#3B0F70] mt-0.5 shrink-0" />
                    <span>Affichage question par question ou vue globale de toute l'épreuve</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#3B0F70] mt-0.5 shrink-0" />
                    <span>Importation directe d'une photo de feuille de brouillon ou de schéma</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#3B0F70] mt-0.5 shrink-0" />
                    <span>Attestation de remise et consultation des résultats via code de suivi OEM</span>
                  </li>
                </ul>
                <div className="mt-7">
                  <button
                    type="button"
                    onClick={() => onNavigate('/examens')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] transition-colors cursor-pointer"
                  >
                    Tester une épreuve de démonstration
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Espace enseignants */}
            <div className="grid lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center order-2 lg:order-1">
                <p className="text-xs font-medium text-[#5B21B6]">04 · Espace enseignants</p>
                <h2 className="mt-2 font-display font-bold text-2xl sm:text-3xl text-[#130724]">
                  Concevez vos sujets en quelques minutes et corrigez sans papier égaré
                </h2>
                <p className="mt-4 text-sm sm:text-base text-[#5C5470] leading-relaxed">
                  Importez vos questions directement par copier-coller depuis Microsoft Word, associez schémas et barèmes, suivez les copies reçues en temps réel et attribuez vos notes manuelles aux rédactions.
                </p>
                <ul className="mt-6 space-y-2.5 text-sm text-[#161124]">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#3B0F70] mt-0.5 shrink-0" />
                    <span>QCM simple ou multiple, Vrai/Faux, réponse courte, dissertation et photo élève</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#3B0F70] mt-0.5 shrink-0" />
                    <span>Partage du lien unique directement sur les groupes WhatsApp de classe</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[#3B0F70] mt-0.5 shrink-0" />
                    <span>Analyse des questions les plus difficiles et exportation Excel / PDF</span>
                  </li>
                </ul>
                <div className="mt-7">
                  <button
                    type="button"
                    onClick={() => onNavigate('/espace')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#3B0F70] text-[#3B0F70] text-sm font-medium hover:bg-[#F4F1FA] transition-colors cursor-pointer"
                  >
                    Ouvrir l'espace enseignant
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-[#E5E0F0] bg-[#F4F1FA] min-h-[280px] order-1 lg:order-2">
                <img
                  src="/src/assets/images/feature_teacher_studio_1796483820773.jpg"
                  alt="Enseignante malienne analysant les copies numériques sur OEM"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Section 5 & 6: Gestion des examens & Correction et résultats */}
        <section className="py-16 sm:py-20 bg-[#FAF9FC] border-b border-[#E5E0F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-8">
            <div className="rounded-2xl bg-white border border-[#E5E0F0] p-8">
              <p className="text-xs font-medium text-[#5B21B6]">05 · Gestion des examens</p>
              <h3 className="mt-2 font-display font-bold text-2xl text-[#130724]">
                Tous les formats d'épreuves scolaires pris en charge
              </h3>
              <p className="mt-3 text-sm text-[#5C5470] leading-relaxed">
                De l'interrogation écrite de 20 minutes aux examens blancs du DEF et du Baccalauréat malien (TSE, TLL, TSS, TSEXP), paramétrez coefficients, plages horaires et barèmes détaillés.
              </p>
              <div className="mt-6 grid grid-cols-2 gap-3 text-sm text-[#161124]">
                <div className="p-3 rounded-lg bg-[#FAF9FC] border border-[#E5E0F0]">QCM choix unique</div>
                <div className="p-3 rounded-lg bg-[#FAF9FC] border border-[#E5E0F0]">QCM choix multiples</div>
                <div className="p-3 rounded-lg bg-[#FAF9FC] border border-[#E5E0F0]">Vrai / Faux & Réponse courte</div>
                <div className="p-3 rounded-lg bg-[#FAF9FC] border border-[#E5E0F0]">Rédaction & Photo de copie</div>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E5E0F0] p-8">
              <p className="text-xs font-medium text-[#5B21B6]">06 · Correction et résultats</p>
              <h3 className="mt-2 font-display font-bold text-2xl text-[#130724]">
                Correction hybride et statistiques par classe
              </h3>
              <p className="mt-3 text-sm text-[#5C5470] leading-relaxed">
                Gagnez des heures sur chaque paquet de copies grâce à l'évaluation automatique instantanée des questions fermées, puis ajustez les points et appréciations sur les réponses rédigées et photographies.
              </p>
              <div className="mt-6 grid grid-cols-2 gap-3 text-sm text-[#161124]">
                <div className="p-3 rounded-lg bg-[#FAF9FC] border border-[#E5E0F0]">Moyenne & taux de réussite</div>
                <div className="p-3 rounded-lg bg-[#FAF9FC] border border-[#E5E0F0]">Questions les plus difficiles</div>
                <div className="p-3 rounded-lg bg-[#FAF9FC] border border-[#E5E0F0]">Export Excel (.xlsx)</div>
                <div className="p-3 rounded-lg bg-[#FAF9FC] border border-[#E5E0F0]">Procès-verbal PDF officiel</div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 7: Avantages pour les établissements */}
        <section id="etablissements" className="py-16 sm:py-20 bg-white border-b border-[#E5E0F0]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="max-w-3xl">
              <p className="text-xs font-medium text-[#5B21B6]">07 · Pour les établissements</p>
              <h2 className="mt-2 font-display font-bold text-2xl sm:text-3xl text-[#130724]">
                Un centre de pilotage complet pour les directions scolaires et académies
              </h2>
            </div>

            <div className="mt-10 grid md:grid-cols-3 gap-6">
              <div className="p-6 rounded-xl border border-[#E5E0F0]">
                <Building2 className="w-6 h-6 text-[#3B0F70]" />
                <h3 className="mt-4 font-display font-semibold text-base text-[#130724]">Multi-établissements & Classes</h3>
                <p className="mt-2 text-sm text-[#5C5470]">
                  Administrez lycées, écoles fondamentales, filières, matières et comptes enseignants depuis un espace unique.
                </p>
              </div>
              <div className="p-6 rounded-xl border border-[#E5E0F0]">
                <Upload className="w-6 h-6 text-[#3B0F70]" />
                <h3 className="mt-4 font-display font-semibold text-base text-[#130724]">Identité visuelle dédiée</h3>
                <p className="mt-2 text-sm text-[#5C5470]">
                  Importez le logo officiel OEM et adaptez l’interface, les entêtes d’examens et les exports PDF en quelques clics.
                </p>
              </div>
              <div className="p-6 rounded-xl border border-[#E5E0F0]">
                <Lock className="w-6 h-6 text-[#3B0F70]" />
                <h3 className="mt-4 font-display font-semibold text-base text-[#130724]">Traçabilité et journaux</h3>
                <p className="mt-2 text-sm text-[#5C5470]">
                  Suivez chaque création d’épreuve, modification de barème, remise de copie et publication de résultats.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 8: Fonctionnalités à venir & À propos */}
        <section id="apropos" className="py-16 sm:py-20 bg-[#130724] text-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="grid lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5">
                <p className="text-xs font-mono text-[#F5D77F]">08 · Écosystème évolutif</p>
                <h2 className="mt-2 font-display font-bold text-2xl sm:text-3xl text-balance">
                  Construit pour accompagner toute la vie scolaire au Mali
                </h2>
                <p className="mt-4 text-sm sm:text-base text-violet-100/85 leading-relaxed">
                  L’architecture modulaire d’OEM prépare l’intégration progressive des services attendus par les directions d’établissements, les enseignants et les familles maliennes.
                </p>
                <div className="mt-6">
                  <PWAInstallButton variant="dark" />
                </div>
              </div>

              <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
                {[
                  { icon: Users, title: 'Espace Parent & Bulletins', desc: 'Consultation des notes, bulletins trimestriels et communication directe parents-enseignants.' },
                  { icon: ClipboardCheck, title: 'Présences & Retards', desc: 'Appel numérique quotidien et alertes automatiques vers les responsables légaux.' },
                  { icon: BookOpen, title: 'Devoirs à domicile', desc: 'Distribution de devoirs notés et dépôt de copies photographiées.' },
                  { icon: Smartphone, title: 'WhatsApp, SMS & Android hors ligne', desc: 'Passerelles de notification locales et synchronisation différée avancée.' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="rounded-xl bg-white/5 border border-white/10 p-5">
                      <Icon className="w-5 h-5 text-[#F5D77F]" />
                      <h3 className="mt-3 font-display font-semibold text-base text-white">{item.title}</h3>
                      <p className="mt-1.5 text-xs sm:text-sm text-violet-100/75 leading-relaxed">{item.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Section 9: Contact et demande de démonstration */}
        <section id="contact" className="py-16 sm:py-20 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="grid lg:grid-cols-12 gap-10">
              <div className="lg:col-span-5">
                <p className="text-xs font-medium text-[#5B21B6]">09 · Contact & Démonstration</p>
                <h2 className="mt-2 font-display font-bold text-2xl sm:text-3xl text-[#130724]">
                  Déployez OEM dans votre établissement
                </h2>
                <p className="mt-4 text-sm sm:text-base text-[#5C5470] leading-relaxed">
                  Vous dirigez un lycée, une école fondamentale, un institut de formation ou une académie au Mali ? Demandez une démonstration accompagnée avec notre équipe.
                </p>
                <div className="mt-8 space-y-3 text-sm text-[#161124]">
                  <div className="flex items-center gap-3">
                    <GraduationCap className="w-4 h-4 text-[#3B0F70]" />
                    <span>Bamako · Ségou · Sikasso · Kayes · Mopti · Koulikoro</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Layers className="w-4 h-4 text-[#3B0F70]" />
                    <span>Accompagnement à l'importation des classes et sujets</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <FileText className="w-4 h-4 text-[#3B0F70]" />
                    <span>Données de démonstration prêtes à tester immédiatement</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <form onSubmit={handleContactSubmit} className="rounded-2xl border border-[#E5E0F0] bg-[#FAF9FC] p-6 sm:p-8 space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-medium text-[#161124] mb-1.5">
                        Nom complet *
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        value={contactForm.fullName}
                        onChange={(e) => setContactForm((p) => ({ ...p, fullName: e.target.value }))}
                        placeholder="Ex. Ibrahim Touré"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-org" className="block text-xs font-medium text-[#161124] mb-1.5">
                        Établissement / Structure *
                      </label>
                      <input
                        id="contact-org"
                        type="text"
                        required
                        value={contactForm.organization}
                        onChange={(e) => setContactForm((p) => ({ ...p, organization: e.target.value }))}
                        placeholder="Ex. Lycée Askia Mohamed"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-medium text-[#161124] mb-1.5">
                        Adresse email *
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        value={contactForm.email}
                        onChange={(e) => setContactForm((p) => ({ ...p, email: e.target.value }))}
                        placeholder="direction@etablissement.ml"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-phone" className="block text-xs font-medium text-[#161124] mb-1.5">
                        Téléphone / WhatsApp
                      </label>
                      <input
                        id="contact-phone"
                        type="tel"
                        value={contactForm.phone}
                        onChange={(e) => setContactForm((p) => ({ ...p, phone: e.target.value }))}
                        placeholder="+223 70 00 00 00"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-type" className="block text-xs font-medium text-[#161124] mb-1.5">
                      Objet de la demande
                    </label>
                    <select
                      id="contact-type"
                      value={contactForm.requestType}
                      onChange={(e) => setContactForm((p) => ({ ...p, requestType: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                    >
                      <option value="demonstration">Demande de démonstration établissement</option>
                      <option value="partenariat">Partenariat institutionnel / Académie</option>
                      <option value="support">Information technique & déploiement</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="contact-msg" className="block text-xs font-medium text-[#161124] mb-1.5">
                      Votre message *
                    </label>
                    <textarea
                      id="contact-msg"
                      rows={4}
                      required
                      value={contactForm.message}
                      onChange={(e) => setContactForm((p) => ({ ...p, message: e.target.value }))}
                      placeholder="Précisez le nombre d'élèves, les niveaux concernés et vos attentes..."
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                    />
                  </div>

                  {contactError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                      {contactError}
                    </div>
                  )}
                  {contactSuccess && (
                    <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                      {contactSuccess}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={contactSending}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    {contactSending ? 'Envoi en cours...' : 'Envoyer la demande'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#130724] text-violet-100/80 border-t border-white/10 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <BrandLogo surface="dark" />
            <p className="mt-2 text-xs text-violet-200/70 max-w-md">{brand.tagline}</p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs">
            <button type="button" onClick={() => onNavigate('/examens')} className="hover:text-white cursor-pointer">
              Espace Élève
            </button>
            <button type="button" onClick={() => onNavigate('/resultats')} className="hover:text-white cursor-pointer">
              Consulter un résultat
            </button>
            <button type="button" onClick={() => onNavigate('/espace')} className="hover:text-white cursor-pointer">
              Connexion Enseignant / Admin
            </button>
            <span className="text-violet-300/60">© {new Date().getFullYear()} OEM — Objectif Examens Mali</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
