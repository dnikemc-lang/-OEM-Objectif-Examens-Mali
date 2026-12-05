import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  Building2,
  Check,
  FileText,
  GraduationCap,
  Layers,
  LogOut,
  Palette,
  Settings,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { BrandLogo, useBrand } from '../context/BrandContext';
import { useAuth } from '../context/AuthContext';
import { apiUrl } from '../lib/api';
import {
  AuthUser,
  BrandSettings,
  ExamSummary,
  FutureModuleConfig,
  School,
  SchoolClass,
  Subject,
  SubmissionRecord,
} from '../types/oem';
import { PWAInstallButton } from './pwa/PWAInstallButton';

interface AdminDashboardProps {
  onNavigate: (path: string) => void;
}

interface AdminOverviewData {
  schools: School[];
  classes: SchoolClass[];
  subjects: Subject[];
  users: AuthUser[];
  exams: ExamSummary[];
  submissions: SubmissionRecord[];
  activityLogs: Array<{
    id: number;
    actorName: string;
    action: string;
    targetType: string;
    targetLabel: string;
    createdAt: string;
  }>;
  notifications: Array<{
    id: number;
    title: string;
    message: string;
    channel: string;
    audience: string;
    isRead: boolean;
    createdAt: string;
  }>;
  contactRequests: Array<{
    id: number;
    fullName: string;
    organization: string;
    email: string;
    phone: string;
    requestType: string;
    message: string;
    status: string;
    createdAt: string;
  }>;
  futureModules: FutureModuleConfig[];
  brand: BrandSettings | null;
}

type AdminTab =
  | 'overview'
  | 'schools'
  | 'academics'
  | 'users'
  | 'exams'
  | 'branding'
  | 'logs'
  | 'settings';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const { user, authFetch, logout } = useAuth();
  const { brand, refreshBrand } = useBrand();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Forms state
  const [schoolForm, setSchoolForm] = useState({
    name: '',
    code: '',
    region: 'District de Bamako',
    city: 'Bamako',
    type: 'Lycée',
  });
  const [classForm, setClassForm] = useState({ name: '', level: 'Terminale', schoolId: 0 });
  const [subjectForm, setSubjectForm] = useState({ name: '', code: '', defaultCoefficient: 2 });
  const [notifForm, setNotifForm] = useState({
    title: '',
    message: '',
    channel: 'platform',
    audience: 'all',
  });

  // Visual identity form
  const [brandForm, setBrandForm] = useState<Partial<BrandSettings>>({});
  const [savingBrand, setSavingBrand] = useState(false);
  const [brandDirty, setBrandDirty] = useState(false);

  // New administrator / account form
  const [newUserForm, setNewUserForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'admin' as 'admin' | 'teacher',
    schoolId: '',
  });
  const [creatingUser, setCreatingUser] = useState(false);
  const [selfPassword, setSelfPassword] = useState('');
  const [savingSelfPassword, setSavingSelfPassword] = useState(false);

  const loadAdminOverview = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const resp = await authFetch('/api/admin/overview');
      if (!resp.ok) {
        const d = await resp.json().catch(() => ({}));
        throw new Error(d.error || 'Accès administrateur requis.');
      }
      const payload = (await resp.json()) as AdminOverviewData;
      setData(payload);
      if (payload.schools.length > 0) {
        setClassForm((prev) => (prev.schoolId ? prev : { ...prev, schoolId: payload.schools[0].id }));
      }
      if (payload.brand) {
        setBrandForm(payload.brand);
      }
    } catch (err: any) {
      setError(err?.message || 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadAdminOverview(false);
  }, [loadAdminOverview]);

  const handleUploadBrandAsset = async (
    field: 'logoMainAssetId' | 'logoDarkAssetId' | 'logoLightAssetId' | 'faviconAssetId',
    file: File
  ) => {
    setError(null);
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const resp = await authFetch('/api/media/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: file.name,
        mimeType: file.type || 'image/png',
        dataBase64: base64,
      }),
    });
    const result = await resp.json();
    if (!resp.ok) {
      setError(result.error || 'Échec du téléversement.');
      return;
    }
    setBrandForm((prev) => ({ ...prev, [field]: result.id }));
    setBrandDirty(true);
    setFeedback(`Image importée (${file.name}). Cliquez sur « Enregistrer l’identité visuelle » ci-dessous pour appliquer sur toute la plateforme.`);
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBrand(true);
    setError(null);
    try {
      const resp = await authFetch('/api/admin/brand', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(brandForm),
      });
      const updated = await resp.json();
      if (!resp.ok) throw new Error(updated.error || 'Échec de l’enregistrement.');
      setBrandDirty(false);
      await refreshBrand();
      await loadAdminOverview(true);
      setFeedback('Identité visuelle et paramètres OEM enregistrés avec succès.');
    } catch (err: any) {
      setError(err?.message || 'Erreur de sauvegarde.');
    } finally {
      setSavingBrand(false);
    }
  };

  const handleAddSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await authFetch('/api/admin/schools', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(schoolForm),
    });
    const d = await resp.json();
    if (!resp.ok) {
      setError(d.error || 'Impossible d’ajouter l’établissement.');
      return;
    }
    setSchoolForm({ name: '', code: '', region: 'District de Bamako', city: 'Bamako', type: 'Lycée' });
    setFeedback(`Établissement "${d.name}" ajouté.`);
    loadAdminOverview(true);
  };

  const handleToggleSchool = async (id: number) => {
    const resp = await authFetch(`/api/admin/schools/${id}/toggle`, { method: 'PATCH' });
    if (resp.ok) loadAdminOverview(true);
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await authFetch('/api/admin/classes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(classForm),
    });
    if (resp.ok) {
      setClassForm((prev) => ({ ...prev, name: '' }));
      setFeedback('Classe ajoutée.');
      loadAdminOverview(true);
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await authFetch('/api/admin/subjects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(subjectForm),
    });
    const d = await resp.json();
    if (!resp.ok) {
      setError(d.error || 'Erreur matière.');
      return;
    }
    setSubjectForm({ name: '', code: '', defaultCoefficient: 2 });
    setFeedback(`Matière "${d.name}" ajoutée.`);
    loadAdminOverview(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatingUser(true);
    try {
      const resp = await authFetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: newUserForm.fullName.trim(),
          email: newUserForm.email.trim(),
          password: newUserForm.password,
          role: newUserForm.role,
          schoolId: newUserForm.schoolId ? Number(newUserForm.schoolId) : null,
        }),
      });
      const d = await resp.json();
      if (!resp.ok) {
        setError(d.error || 'Impossible de créer ce compte.');
        return;
      }
      setNewUserForm({ fullName: '', email: '', password: '', role: 'admin', schoolId: '' });
      setFeedback(
        d.role === 'admin'
          ? `Nouvel administrateur « ${d.fullName} » ajouté à la console.`
          : `Compte enseignant « ${d.fullName} » créé.`
      );
      loadAdminOverview(true);
    } finally {
      setCreatingUser(false);
    }
  };

  const handleUpdateUser = async (id: number, patch: Partial<AuthUser>) => {
    setError(null);
    const resp = await authFetch(`/api/admin/users/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const d = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      setError(d.error || 'Modification refusée.');
      return;
    }
    setFeedback('Compte utilisateur mis à jour.');
    loadAdminOverview(true);
  };

  const handleSetOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (selfPassword.length < 8) {
      setError('Le mot de passe administrateur doit contenir au moins 8 caractères.');
      return;
    }
    setSavingSelfPassword(true);
    try {
      const resp = await authFetch('/api/admin/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: selfPassword }),
      });
      const d = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setError(d.error || 'Impossible d’enregistrer le mot de passe.');
        return;
      }
      setSelfPassword('');
      setFeedback('Mot de passe administrateur enregistré. Vous pouvez désormais vous connecter aussi par email et mot de passe.');
    } finally {
      setSavingSelfPassword(false);
    }
  };

  const handleCreateNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await authFetch('/api/admin/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(notifForm),
    });
    if (resp.ok) {
      setNotifForm({ title: '', message: '', channel: 'platform', audience: 'all' });
      setFeedback('Notification envoyée.');
      loadAdminOverview(true);
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Tableau de bord', icon: Activity },
    { id: 'schools', label: 'Établissements', icon: Building2 },
    { id: 'academics', label: 'Classes & Matières', icon: BookOpen },
    { id: 'users', label: 'Comptes & Rôles', icon: Users },
    { id: 'exams', label: 'Examens & Résultats', icon: FileText },
    { id: 'branding', label: 'Identité visuelle', icon: Palette },
    { id: 'logs', label: 'Journaux & Alertes', icon: Bell },
    { id: 'settings', label: 'Paramètres & Modules', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#FAF9FC] flex flex-col">
      {/* Top Bar */}
      <header className="bg-white border-b border-[#E5E0F0] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer">
              <BrandLogo surface="light" />
            </button>
            <span className="hidden md:inline text-xs text-[#5C5470]">
              Administration Générale
            </span>
          </div>

          <div className="flex items-center gap-3">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => onNavigate('/enseignant')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E0F0] text-xs font-medium text-[#161124] hover:bg-[#F4F1FA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <GraduationCap className="w-3.5 h-3.5 text-[#3B0F70]" />
              Espace Enseignant
            </button>
            <button
              type="button"
              onClick={() => {
                logout();
                onNavigate('/');
              }}
              aria-label="Se déconnecter"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E0F0] text-xs font-medium text-[#5C5470] hover:text-red-700 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 grid lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar */}
        <aside className="lg:col-span-3 rounded-2xl bg-white border border-[#E5E0F0] p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors text-left cursor-pointer ${
                  active ? 'bg-[#3B0F70] text-white' : 'text-[#5C5470] hover:bg-[#F4F1FA] hover:text-[#130724]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Content */}
        <div className="lg:col-span-9 space-y-6">
          {feedback && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex items-center justify-between">
              <span>{feedback}</span>
              <button type="button" onClick={() => setFeedback(null)} className="text-xs underline cursor-pointer">
                Fermer
              </button>
            </div>
          )}
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="text-xs underline cursor-pointer">
                Fermer
              </button>
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl bg-white border border-[#E5E0F0] p-10 text-center text-sm text-[#5C5470]">
              Chargement du centre de contrôle OEM...
            </div>
          ) : !data ? (
            <div className="rounded-2xl bg-white border border-[#E5E0F0] p-10 text-center space-y-3">
              <p className="text-sm text-[#5C5470]">Impossible de charger la console administrative.</p>
              <button
                type="button"
                onClick={() => loadAdminOverview(false)}
                className="px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium cursor-pointer"
              >
                Réessayer
              </button>
            </div>
          ) : (
            <>
              {/* OVERVIEW */}
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="rounded-2xl bg-[#130724] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-mono text-[#D4AF37]">
                        CONSOLE CRÉATEUR &amp; ADMINISTRATEURS · RACCOURCI : CTRL + SHIFT + A
                      </p>
                      <h1 className="mt-1 font-display font-bold text-lg sm:text-xl">
                        Bienvenue, {user?.fullName}
                      </h1>
                      <p className="mt-1 text-xs text-violet-200/80">
                        Gérez le logo officiel OEM, les administrateurs de la plateforme et la configuration des établissements.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setTab('branding')}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D4AF37] text-[#130724] text-xs font-semibold hover:bg-[#E5C454] cursor-pointer"
                      >
                        <Palette className="w-4 h-4" />
                        {brand.logoMainAssetId ? 'Modifier le logo OEM' : 'Importer le logo OEM'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('users')}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/25 text-white text-xs font-medium hover:bg-white/10 cursor-pointer"
                      >
                        <Users className="w-4 h-4" />
                        Ajouter un administrateur
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl bg-white border border-[#E5E0F0] p-4">
                      <div className="text-xs text-[#5C5470]">Établissements actifs</div>
                      <div className="mt-1 font-display font-bold text-2xl tabular-nums text-[#130724]">
                        {data.schools.filter((s) => s.isActive).length}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-[#E5E0F0] p-4">
                      <div className="text-xs text-[#5C5470]">Enseignants &amp; Admins</div>
                      <div className="mt-1 font-display font-bold text-2xl tabular-nums text-[#3B0F70]">
                        {data.users.length}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-[#E5E0F0] p-4">
                      <div className="text-xs text-[#5C5470]">Examens enregistrés</div>
                      <div className="mt-1 font-display font-bold text-2xl tabular-nums text-[#130724]">
                        {data.exams.length}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-[#E5E0F0] p-4">
                      <div className="text-xs text-[#5C5470]">Copies d’élèves</div>
                      <div className="mt-1 font-display font-bold text-2xl tabular-nums text-[#D4AF37]">
                        {data.submissions.length}
                      </div>
                    </div>
                  </div>

                  {/* Chart: Copies & Examens par établissement */}
                  <div className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-4">
                    <h2 className="font-display font-semibold text-base text-[#130724]">
                      Activité par établissement
                    </h2>
                    <div className="space-y-3">
                      {data.schools.map((sch) => {
                        const subCount = data.submissions.filter((s) => s.schoolId === sch.id).length;
                        const maxSub = Math.max(
                          1,
                          ...data.schools.map((item) => data.submissions.filter((s) => s.schoolId === item.id).length)
                        );
                        const pct = Math.round((subCount / maxSub) * 100);
                        return (
                          <div key={sch.id} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium text-[#161124]">
                                {sch.name} ({sch.region})
                              </span>
                              <span className="font-mono tabular-nums text-[#5C5470]">{subCount} copie(s)</span>
                            </div>
                            <div className="h-2.5 rounded-full bg-[#F4F1FA] overflow-hidden">
                              <div className="h-full bg-[#3B0F70] rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Contact requests */}
                  <div className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-4">
                    <h2 className="font-display font-semibold text-base text-[#130724]">
                      Demandes de contact ({data.contactRequests.length})
                    </h2>
                    {data.contactRequests.length === 0 ? (
                      <p className="text-xs text-[#5C5470]">Aucune demande reçue pour le moment.</p>
                    ) : (
                      <div className="space-y-3">
                        {data.contactRequests.map((req) => (
                          <div key={req.id} className="rounded-xl border border-[#E5E0F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-[#130724]">
                                {req.fullName} · {req.organization}
                              </p>
                              <p className="text-xs text-[#5C5470]">
                                {req.email} {req.phone ? `· ${req.phone}` : ''} · {req.requestType}
                              </p>
                              <p className="mt-1 text-xs text-[#161124]">{req.message}</p>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                await authFetch(`/api/admin/contact/${req.id}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ status: req.status === 'traité' ? 'nouveau' : 'traité' }),
                                });
                                loadAdminOverview(true);
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer ${
                                req.status === 'traité'
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-[#F4F1FA] text-[#3B0F70] border border-[#3B0F70]/25'
                              }`}
                            >
                              {req.status === 'traité' ? 'Traité' : 'Marquer traité'}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SCHOOLS */}
              {tab === 'schools' && (
                <div className="space-y-6">
                  <form onSubmit={handleAddSchool} className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-4">
                    <h2 className="font-display font-semibold text-lg text-[#130724]">Ajouter un établissement</h2>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Nom de l’établissement"
                        value={schoolForm.name}
                        onChange={(e) => setSchoolForm((p) => ({ ...p, name: e.target.value }))}
                        className="lg:col-span-2 px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Code (ex. LPM-SIK)"
                        value={schoolForm.code}
                        onChange={(e) => setSchoolForm((p) => ({ ...p, code: e.target.value }))}
                        className="px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm font-mono"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Région"
                        value={schoolForm.region}
                        onChange={(e) => setSchoolForm((p) => ({ ...p, region: e.target.value }))}
                        className="px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Ville"
                        value={schoolForm.city}
                        onChange={(e) => setSchoolForm((p) => ({ ...p, city: e.target.value }))}
                        className="px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] cursor-pointer"
                    >
                      Enregistrer l’établissement
                    </button>
                  </form>

                  <div className="rounded-2xl bg-white border border-[#E5E0F0] overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#E5E0F0] bg-[#FAF9FC] text-xs font-medium text-[#5C5470]">
                          <th className="py-3 px-4">Code</th>
                          <th className="py-3 px-4">Établissement</th>
                          <th className="py-3 px-4">Région / Ville</th>
                          <th className="py-3 px-4">Statut</th>
                          <th className="py-3 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E0F0]">
                        {data.schools.map((s) => (
                          <tr key={s.id}>
                            <td className="py-3 px-4 font-mono text-xs text-[#3B0F70]">{s.code}</td>
                            <td className="py-3 px-4 font-medium text-[#130724]">{s.name}</td>
                            <td className="py-3 px-4 text-xs text-[#5C5470]">
                              {s.region} · {s.city}
                            </td>
                            <td className="py-3 px-4 text-xs">
                              {s.isActive ? (
                                <span className="text-emerald-700 font-medium">Actif</span>
                              ) : (
                                <span className="text-red-700 font-medium">Désactivé</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleToggleSchool(s.id)}
                                className="px-3 py-1 rounded-lg border border-[#E5E0F0] text-xs font-medium hover:bg-[#FAF9FC] cursor-pointer"
                              >
                                {s.isActive ? 'Désactiver' : 'Activer'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* CLASSES & SUBJECTS */}
              {tab === 'academics' && (
                <div className="grid md:grid-cols-2 gap-6">
                  {/* Classes */}
                  <div className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-4">
                    <h2 className="font-display font-semibold text-lg text-[#130724]">Classes ({data.classes.length})</h2>
                    <form onSubmit={handleAddClass} className="space-y-3">
                      <select
                        value={classForm.schoolId}
                        onChange={(e) => setClassForm((p) => ({ ...p, schoolId: Number(e.target.value) }))}
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E0F0] bg-white text-sm"
                      >
                        {data.schools.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          placeholder="Nom (ex. TSE 2)"
                          value={classForm.name}
                          onChange={(e) => setClassForm((p) => ({ ...p, name: e.target.value }))}
                          className="px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                        />
                        <input
                          type="text"
                          required
                          placeholder="Niveau (ex. Terminale)"
                          value={classForm.level}
                          onChange={(e) => setClassForm((p) => ({ ...p, level: e.target.value }))}
                          className="px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                        />
                      </div>
                      <button type="submit" className="px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium cursor-pointer">
                        Ajouter la classe
                      </button>
                    </form>
                    <div className="divide-y divide-[#E5E0F0] pt-2">
                      {data.classes.map((c) => (
                        <div key={c.id} className="py-2.5 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-medium text-[#130724]">{c.name}</p>
                            <p className="text-[#5C5470]">
                              {c.level} · {data.schools.find((s) => s.id === c.schoolId)?.name}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Supprimer ${c.name}`}
                            onClick={async () => {
                              await authFetch(`/api/admin/classes/${c.id}`, { method: 'DELETE' });
                              loadAdminOverview(true);
                            }}
                            className="p-1.5 text-[#5C5470] hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Subjects */}
                  <div className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-4">
                    <h2 className="font-display font-semibold text-lg text-[#130724]">Matières ({data.subjects.length})</h2>
                    <form onSubmit={handleAddSubject} className="space-y-3">
                      <input
                        type="text"
                        required
                        placeholder="Nom de la matière (ex. Philosophie)"
                        value={subjectForm.name}
                        onChange={(e) => setSubjectForm((p) => ({ ...p, name: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          placeholder="Code (ex. PHILO)"
                          value={subjectForm.code}
                          onChange={(e) => setSubjectForm((p) => ({ ...p, code: e.target.value }))}
                          className="px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm font-mono"
                        />
                        <input
                          type="number"
                          min={1}
                          max={10}
                          placeholder="Coef."
                          value={subjectForm.defaultCoefficient}
                          onChange={(e) => setSubjectForm((p) => ({ ...p, defaultCoefficient: Number(e.target.value) }))}
                          className="px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm tabular-nums"
                        />
                      </div>
                      <button type="submit" className="px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium cursor-pointer">
                        Ajouter la matière
                      </button>
                    </form>
                    <div className="divide-y divide-[#E5E0F0] pt-2">
                      {data.subjects.map((sub) => (
                        <div key={sub.id} className="py-2.5 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-medium text-[#130724]">{sub.name}</p>
                            <p className="text-[#5C5470] font-mono">
                              {sub.code} · Coef. par défaut : {sub.defaultCoefficient}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Supprimer ${sub.name}`}
                            onClick={async () => {
                              await authFetch(`/api/admin/subjects/${sub.id}`, { method: 'DELETE' });
                              loadAdminOverview(true);
                            }}
                            className="p-1.5 text-[#5C5470] hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* USERS & ADMINISTRATORS */}
              {tab === 'users' && (
                <div className="space-y-6">
                  <form onSubmit={handleSetOwnPassword} className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-3">
                    <div>
                      <h2 className="font-display font-semibold text-base text-[#130724]">
                        Sécurité de mon compte administrateur ({user?.email})
                      </h2>
                      <p className="text-xs text-[#5C5470]">
                        Définissez un mot de passe console (8 caractères minimum) pour pouvoir entrer avec votre email même si Google est indisponible dans un aperçu intégré.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3">
                      <input
                        type="password"
                        required
                        minLength={8}
                        placeholder="Nouveau mot de passe console (8+ car.)"
                        value={selfPassword}
                        onChange={(e) => setSelfPassword(e.target.value)}
                        className="flex-1 px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                      />
                      <button
                        type="submit"
                        disabled={savingSelfPassword}
                        className="px-4 py-2 rounded-lg bg-[#130724] text-white text-xs font-medium hover:bg-[#3B0F70] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {savingSelfPassword ? 'Enregistrement...' : 'Enregistrer mon mot de passe'}
                      </button>
                    </div>
                  </form>

                  <form onSubmit={handleCreateUser} className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-4">
                    <div>
                      <h2 className="font-display font-semibold text-lg text-[#130724]">
                        Ajouter un administrateur ou un compte
                      </h2>
                      <p className="text-xs text-[#5C5470]">
                        Seuls les comptes avec le rôle <strong>Administrateur</strong> peuvent ouvrir cette console et modifier la plateforme. Les enseignants accèdent uniquement aux examens, quiz et corrections.
                      </p>
                    </div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Nom complet *"
                        value={newUserForm.fullName}
                        onChange={(e) => setNewUserForm((p) => ({ ...p, fullName: e.target.value }))}
                        className="px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                      />
                      <input
                        type="email"
                        required
                        placeholder="Adresse email *"
                        value={newUserForm.email}
                        onChange={(e) => setNewUserForm((p) => ({ ...p, email: e.target.value }))}
                        className="px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        placeholder="Mot de passe (6+ car.) *"
                        value={newUserForm.password}
                        onChange={(e) => setNewUserForm((p) => ({ ...p, password: e.target.value }))}
                        className="px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                      />
                      <select
                        aria-label="Rôle du nouveau compte"
                        value={newUserForm.role}
                        onChange={(e) =>
                          setNewUserForm((p) => ({
                            ...p,
                            role: e.target.value === 'teacher' ? 'teacher' : 'admin',
                          }))
                        }
                        className="px-3 py-2 rounded-lg border border-[#E5E0F0] bg-white text-sm font-medium"
                      >
                        <option value="admin">Administrateur (Console)</option>
                        <option value="teacher">Enseignant (Examens)</option>
                      </select>
                      <select
                        aria-label="Établissement"
                        value={newUserForm.schoolId}
                        onChange={(e) => setNewUserForm((p) => ({ ...p, schoolId: e.target.value }))}
                        className="px-3 py-2 rounded-lg border border-[#E5E0F0] bg-white text-sm"
                      >
                        <option value="">Global (tous)</option>
                        {data.schools.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={creatingUser}
                      className="px-5 py-2 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
                    >
                      {creatingUser ? 'Création...' : 'Créer le compte'}
                    </button>
                  </form>

                  <div className="rounded-2xl bg-white border border-[#E5E0F0] overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#E5E0F0] bg-[#FAF9FC] text-xs font-medium text-[#5C5470]">
                          <th className="py-3 px-4">Nom</th>
                          <th className="py-3 px-4">Email</th>
                          <th className="py-3 px-4">Rôle</th>
                          <th className="py-3 px-4">Établissement</th>
                          <th className="py-3 px-4 text-right">Statut</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E0F0]">
                        {data.users.map((u) => (
                          <tr key={u.id}>
                            <td className="py-3 px-4 font-medium text-[#130724]">
                              {u.fullName}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#5C5470]">{u.email}</td>
                            <td className="py-3 px-4">
                              <select
                                aria-label={`Rôle de ${u.fullName}`}
                                value={u.role}
                                onChange={(e) =>
                                  handleUpdateUser(u.id, { role: e.target.value === 'admin' ? 'admin' : 'teacher' })
                                }
                                className={`px-2.5 py-1 rounded-lg border text-xs font-medium ${
                                  u.role === 'admin'
                                    ? 'border-[#3B0F70]/40 bg-[#F4F1FA] text-[#3B0F70]'
                                    : 'border-[#E5E0F0] bg-white text-[#161124]'
                                }`}
                              >
                                <option value="teacher">Enseignant</option>
                                <option value="admin">Administrateur</option>
                              </select>
                            </td>
                            <td className="py-3 px-4">
                              <select
                                aria-label={`Établissement de ${u.fullName}`}
                                value={u.schoolId || ''}
                                onChange={(e) =>
                                  handleUpdateUser(u.id, { schoolId: e.target.value ? Number(e.target.value) : null })
                                }
                                className="px-2.5 py-1 rounded-lg border border-[#E5E0F0] bg-white text-xs"
                              >
                                <option value="">Tous / Global</option>
                                {data.schools.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.name}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleUpdateUser(u.id, { isActive: !u.isActive })}
                                className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                                  u.isActive !== false
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-red-50 text-red-700 border border-red-200'
                                }`}
                              >
                                {u.isActive !== false ? 'Actif' : 'Suspendu'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* EXAMS & RESULTS */}
              {tab === 'exams' && (
                <div className="rounded-2xl bg-white border border-[#E5E0F0] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#E5E0F0] bg-[#FAF9FC] text-xs font-medium text-[#5C5470]">
                        <th className="py-3 px-4">Code</th>
                        <th className="py-3 px-4">Titre</th>
                        <th className="py-3 px-4">Établissement</th>
                        <th className="py-3 px-4">Copies</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E0F0]">
                      {data.exams.map((ex) => (
                        <tr key={ex.id}>
                          <td className="py-3 px-4 font-mono text-xs text-[#3B0F70]">{ex.shareCode}</td>
                          <td className="py-3 px-4 font-medium text-[#130724]">{ex.title}</td>
                          <td className="py-3 px-4 text-xs text-[#5C5470]">
                            {data.schools.find((s) => s.id === ex.schoolId)?.name || '—'}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums">
                            {data.submissions.filter((s) => s.examId === ex.id).length}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onNavigate('/enseignant')}
                              className="px-3 py-1 rounded-lg bg-[#F4F1FA] text-[#3B0F70] text-xs font-medium cursor-pointer"
                            >
                              Corriger / Exporter
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* VISUAL IDENTITY & LOGOS */}
              {tab === 'branding' && (
                <form onSubmit={handleSaveBrand} className="space-y-6">
                  <div className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-5">
                    <div>
                      <h2 className="font-display font-bold text-xl text-[#130724]">
                        Identité visuelle — Logos & Charte OEM
                      </h2>
                      <p className="mt-1 text-xs text-[#5C5470]">
                        Importez votre logo officiel OEM et ses déclinaisons. Chaque modification s’applique automatiquement à l’en-tête, au pied de page, aux espaces de connexion, aux épreuves, aux résultats, aux PDF générés et au favicon.
                      </p>
                    </div>

                    {/* 4 Logo slots */}
                    <div className="grid sm:grid-cols-2 gap-4">
                      {[
                        {
                          key: 'logoMainAssetId' as const,
                          label: 'Logo officiel principal OEM',
                          desc: 'Utilisé par défaut dans la plateforme et les procès-verbaux PDF.',
                          darkBg: false,
                        },
                        {
                          key: 'logoDarkAssetId' as const,
                          label: 'Version adaptée aux fonds sombres',
                          desc: 'Affichée dans le pied de page et les bannières violettes sombres.',
                          darkBg: true,
                        },
                        {
                          key: 'logoLightAssetId' as const,
                          label: 'Version adaptée aux fonds clairs',
                          desc: 'Affichée dans les barres de navigation blanches et copies élèves.',
                          darkBg: false,
                        },
                        {
                          key: 'faviconAssetId' as const,
                          label: 'Favicon du navigateur',
                          desc: 'Icône d’onglet (format carré PNG ou ICO recommandé).',
                          darkBg: false,
                        },
                      ].map((slot) => {
                        const assetId = brandForm[slot.key];
                        return (
                          <div key={slot.key} className="rounded-xl border border-[#E5E0F0] p-4 space-y-3">
                            <div>
                              <p className="text-sm font-semibold text-[#130724]">{slot.label}</p>
                              <p className="text-xs text-[#5C5470]">{slot.desc}</p>
                            </div>
                            <div
                              className={`h-24 rounded-lg border flex items-center justify-center p-3 ${
                                slot.darkBg ? 'bg-[#130724] border-white/15' : 'bg-[#FAF9FC] border-[#E5E0F0]'
                              }`}
                            >
                              {assetId ? (
                                <img
                                  src={apiUrl(`/api/media/${assetId}`)}
                                  alt={slot.label}
                                  className="max-h-16 max-w-full object-contain"
                                />
                              ) : (
                                <span
                                  className={`text-xs font-mono ${
                                    slot.darkBg ? 'text-amber-200/70' : 'text-[#5C5470]'
                                  }`}
                                >
                                  Emplacement neutre (aucun fichier importé)
                                </span>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F1FA] text-[#3B0F70] text-xs font-medium cursor-pointer hover:bg-[#EAE3F7]">
                                <Upload className="w-3.5 h-3.5" />
                                {assetId ? 'Remplacer' : 'Importer'}
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp,image/x-icon"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleUploadBrandAsset(slot.key, file);
                                  }}
                                />
                              </label>
                              {assetId && (
                                <button
                                  type="button"
                                  onClick={() => setBrandForm((p) => ({ ...p, [slot.key]: null }))}
                                  className="text-xs text-red-700 hover:underline cursor-pointer"
                                >
                                  Retirer
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Colors & Platform Name */}
                    <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-[#E5E0F0]">
                      <div>
                        <label className="block text-xs font-medium text-[#161124] mb-1">Nom de la plateforme</label>
                        <input
                          type="text"
                          value={brandForm.platformName || ''}
                          onChange={(e) => setBrandForm((p) => ({ ...p, platformName: e.target.value }))}
                          className="w-full px-3.5 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#161124] mb-1">Slogan</label>
                        <input
                          type="text"
                          value={brandForm.tagline || ''}
                          onChange={(e) => setBrandForm((p) => ({ ...p, tagline: e.target.value }))}
                          className="w-full px-3.5 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      {[
                        { key: 'primaryColor' as const, label: 'Violet profond' },
                        { key: 'secondaryColor' as const, label: 'Violet secondaire' },
                        { key: 'accentColor' as const, label: 'Or / Doré' },
                        { key: 'darkColor' as const, label: 'Violet sombre' },
                      ].map((c) => (
                        <div key={c.key}>
                          <label className="block text-xs font-medium text-[#161124] mb-1">{c.label}</label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={brandForm[c.key] || '#3B0F70'}
                              onChange={(e) => setBrandForm((p) => ({ ...p, [c.key]: e.target.value }))}
                              className="w-9 h-9 rounded border border-[#E5E0F0] cursor-pointer"
                            />
                            <input
                              type="text"
                              value={brandForm[c.key] || '#3B0F70'}
                              onChange={(e) => setBrandForm((p) => ({ ...p, [c.key]: e.target.value }))}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#E5E0F0] font-mono text-xs"
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {brandDirty && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
                        Vous avez importé ou modifié un fichier visuel. Cliquez sur <strong>« Enregistrer l’identité visuelle »</strong> ci-dessous pour publier le logo sur l’ensemble de la plateforme.
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-4">
                      <span className="text-xs text-[#5C5470]">
                        Formats acceptés : PNG, JPEG, WEBP, ICO (max 4 Mo)
                      </span>
                      <button
                        type="submit"
                        disabled={savingBrand}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        {savingBrand ? 'Enregistrement...' : 'Enregistrer l’identité visuelle'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* LOGS & NOTIFICATIONS */}
              {tab === 'logs' && (
                <div className="space-y-6">
                  <form onSubmit={handleCreateNotification} className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-4">
                    <h2 className="font-display font-semibold text-lg text-[#130724]">Publier une notification</h2>
                    <div className="grid sm:grid-cols-3 gap-3">
                      <input
                        type="text"
                        required
                        placeholder="Titre de la notification"
                        value={notifForm.title}
                        onChange={(e) => setNotifForm((p) => ({ ...p, title: e.target.value }))}
                        className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                      />
                      <select
                        value={notifForm.audience}
                        onChange={(e) => setNotifForm((p) => ({ ...p, audience: e.target.value }))}
                        className="px-3 py-2 rounded-lg border border-[#E5E0F0] bg-white text-sm"
                      >
                        <option value="all">Tous les espaces</option>
                        <option value="teachers">Enseignants</option>
                        <option value="schools">Établissements</option>
                      </select>
                    </div>
                    <textarea
                      rows={2}
                      required
                      placeholder="Contenu du message..."
                      value={notifForm.message}
                      onChange={(e) => setNotifForm((p) => ({ ...p, message: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                    />
                    <button type="submit" className="px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium cursor-pointer">
                      Diffuser la notification
                    </button>
                  </form>

                  <div className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-3">
                    <h3 className="font-display font-semibold text-base text-[#130724]">Journaux d’activité récents</h3>
                    <div className="divide-y divide-[#E5E0F0]">
                      {data.activityLogs.map((log) => (
                        <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-semibold text-[#130724]">{log.actorName}</span>{' '}
                            <span className="text-[#5C5470]">— {log.action} · </span>
                            <span className="text-[#3B0F70] font-medium">{log.targetLabel}</span>
                          </div>
                          <span className="font-mono text-[#5C5470] tabular-nums shrink-0">
                            {new Date(log.createdAt).toLocaleString('fr-FR')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* SETTINGS & FUTURE MODULES */}
              {tab === 'settings' && (
                <div className="space-y-6">
                  <form onSubmit={handleSaveBrand} className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-4">
                    <h2 className="font-display font-semibold text-lg text-[#130724]">Paramètres généraux d’examen</h2>
                    <div className="grid sm:grid-cols-2 gap-4 items-center">
                      <div>
                        <label className="block text-xs font-medium text-[#161124] mb-1">
                          Intervalle de sauvegarde automatique élève (secondes)
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={60}
                          value={brandForm.autosaveIntervalSeconds ?? 10}
                          onChange={(e) =>
                            setBrandForm((p) => ({ ...p, autosaveIntervalSeconds: Number(e.target.value) }))
                          }
                          className="w-32 px-3 py-2 rounded-lg border border-[#E5E0F0] font-mono text-sm tabular-nums"
                        />
                      </div>
                      <label className="inline-flex items-center gap-2 text-sm text-[#161124] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={brandForm.allowStudentSelfRecovery !== false}
                          onChange={(e) =>
                            setBrandForm((p) => ({ ...p, allowStudentSelfRecovery: e.target.checked }))
                          }
                          className="accent-[#3B0F70]"
                        />
                        Autoriser la reprise automatique après interruption
                      </label>
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium cursor-pointer"
                    >
                      Enregistrer les paramètres
                    </button>
                  </form>

                  <div className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-4">
                    <div className="flex items-center gap-2">
                      <Layers className="w-5 h-5 text-[#3B0F70]" />
                      <div>
                        <h2 className="font-display font-semibold text-lg text-[#130724]">
                          Architecture modulaire — Écosystème scolaire à venir
                        </h2>
                        <p className="text-xs text-[#5C5470]">
                          Modules préparés dans l’architecture relationnelle OEM pour déploiement progressif.
                        </p>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      {data.futureModules.map((mod) => (
                        <div key={mod.id} className="rounded-xl border border-[#E5E0F0] p-4 flex flex-col justify-between gap-3">
                          <div>
                            <div className="text-[11px] font-mono text-[#5B21B6]">{mod.category}</div>
                            <h3 className="mt-1 font-display font-semibold text-sm text-[#130724]">{mod.label}</h3>
                            <p className="mt-1 text-xs text-[#5C5470]">{mod.description}</p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-[#E5E0F0]">
                            <span className="text-xs text-[#5C5470]">
                              {mod.enabledInPreview ? 'Activé en aperçu' : 'Architecture prête'}
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                await authFetch(`/api/admin/future-modules/${mod.id}`, { method: 'PATCH' });
                                loadAdminOverview(true);
                              }}
                              className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                                mod.enabledInPreview
                                  ? 'bg-[#3B0F70] text-white'
                                  : 'border border-[#E5E0F0] text-[#161124] hover:bg-[#FAF9FC]'
                              }`}
                            >
                              {mod.enabledInPreview ? 'Actif' : 'Activer aperçu'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
