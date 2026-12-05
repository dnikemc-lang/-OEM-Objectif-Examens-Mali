import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  LogOut,
  Plus,
  Share2,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { BrandLogo, useBrand } from '../context/BrandContext';
import { useAuth } from '../context/AuthContext';
import { apiUrl } from '../lib/api';
import { ExamQuestion, ExamSummary, School, SchoolClass, Subject, SubmissionRecord } from '../types/oem';
import { parseQuestionsFromWordPaste, QuestionType } from '../utils/examLogic';
import {
  exportExamResultsToExcel,
  exportExamResultsToPdf,
  formatDurationFrench,
  translateStatusFrench,
} from '../utils/exportUtils';
import { PWAInstallButton } from './pwa/PWAInstallButton';

interface TeacherDashboardProps {
  onNavigate: (path: string) => void;
}

interface SubmissionsPayload {
  exam: ExamSummary;
  questions: ExamQuestion[];
  submissions: SubmissionRecord[];
  analytics: {
    totalSubmissions: number;
    gradedCount: number;
    averageScore: number | null;
    highestScore: number | null;
    lowestScore: number | null;
    passRate: number | null;
    questionStats: Array<{
      questionId: number;
      prompt: string;
      points: number;
      averagePoints: number | null;
      successRate: number | null;
    }>;
  };
}

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  qcm_single: 'QCM (réponse unique)',
  qcm_multiple: 'QCM (réponses multiples)',
  true_false: 'Vrai / Faux',
  short_answer: 'Réponse courte (auto-corrigée)',
  long_answer: 'Réponse longue (correction manuelle)',
  essay: 'Rédaction / Dissertation',
  image_question: 'Question avec image / document',
  student_photo: 'Photo de feuille / schéma par l’élève',
};

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({ onNavigate }) => {
  const { user, authFetch, logout } = useAuth();
  const { brand, getLogoUrl } = useBrand();

  const [tab, setTab] = useState<'exams' | 'builder' | 'grading'>('exams');
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [schools, setSchools] = useState<School[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Builder state
  const [editingExamId, setEditingExamId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [schoolId, setSchoolId] = useState<number>(0);
  const [classId, setClassId] = useState<number>(0);
  const [subjectId, setSubjectId] = useState<number>(0);
  const [coefficient, setCoefficient] = useState<number>(3);
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [startTime, setStartTime] = useState(() => toDatetimeLocalValue(new Date()));
  const [endTime, setEndTime] = useState(() =>
    toDatetimeLocalValue(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000))
  );
  const [autoSubmitOnExpiry, setAutoSubmitOnExpiry] = useState(true);
  const [examStatus, setExamStatus] = useState<'published' | 'draft'>('published');
  const [builderQuestions, setBuilderQuestions] = useState<ExamQuestion[]>([]);
  const [wordPasteOpen, setWordPasteOpen] = useState(false);
  const [wordRawText, setWordRawText] = useState('');
  const [savingExam, setSavingExam] = useState(false);

  // Grading state
  const [selectedExamId, setSelectedExamId] = useState<number | null>(null);
  const [gradingData, setGradingData] = useState<SubmissionsPayload | null>(null);
  const [loadingGrading, setLoadingGrading] = useState(false);
  const [activeSubmission, setActiveSubmission] = useState<SubmissionRecord | null>(null);
  const [manualScores, setManualScores] = useState<Record<number, { points: number; feedback: string }>>({});
  const [teacherComment, setTeacherComment] = useState('');
  const [savingGrades, setSavingGrades] = useState(false);

  const loadTeacherData = useCallback(async () => {
    setLoading(true);
    try {
      const [examsResp, refResp] = await Promise.all([
        authFetch('/api/teacher/exams'),
        authFetch('/api/teacher/reference'),
      ]);
      if (examsResp.ok) {
        const list = (await examsResp.json()) as ExamSummary[];
        setExams(list);
        if (list.length > 0 && !selectedExamId) {
          setSelectedExamId(list[0].id);
        }
      }
      if (refResp.ok) {
        const ref = await refResp.json();
        setSchools(ref.schools || []);
        setClasses(ref.classes || []);
        setSubjects(ref.subjects || []);
        if (ref.schools?.length > 0 && !schoolId) setSchoolId(ref.schools[0].id);
        if (ref.classes?.length > 0 && !classId) setClassId(ref.classes[0].id);
        if (ref.subjects?.length > 0 && !subjectId) setSubjectId(ref.subjects[0].id);
      }
    } catch {
      setErrorMessage('Impossible de charger les données enseignant.');
    } finally {
      setLoading(false);
    }
  }, [authFetch, selectedExamId, schoolId, classId, subjectId]);

  useEffect(() => {
    loadTeacherData();
  }, [loadTeacherData]);

  const loadSubmissionsForExam = useCallback(
    async (examId: number) => {
      setLoadingGrading(true);
      try {
        const resp = await authFetch(`/api/teacher/exams/${examId}/submissions`);
        if (resp.ok) {
          const payload = (await resp.json()) as SubmissionsPayload;
          setGradingData(payload);
        }
      } finally {
        setLoadingGrading(false);
      }
    },
    [authFetch]
  );

  useEffect(() => {
    if (tab === 'grading' && selectedExamId) {
      loadSubmissionsForExam(selectedExamId);
    }
  }, [tab, selectedExamId, loadSubmissionsForExam]);

  const builderTotalPoints = useMemo(() => {
    return Math.round(builderQuestions.reduce((acc, q) => acc + Number(q.points || 0), 0) * 100) / 100;
  }, [builderQuestions]);

  const resetBuilder = () => {
    setEditingExamId(null);
    setTitle('');
    setDescription('');
    setCoefficient(3);
    setDurationMinutes(45);
    setStartTime(toDatetimeLocalValue(new Date()));
    setEndTime(toDatetimeLocalValue(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)));
    setAutoSubmitOnExpiry(true);
    setExamStatus('published');
    setBuilderQuestions([
      {
        id: Date.now(),
        orderIndex: 0,
        type: 'qcm_single',
        prompt: '',
        optionsJson: [
          { id: 'opt_1', text: '', isCorrect: true },
          { id: 'opt_2', text: '', isCorrect: false },
        ],
        points: 2,
        requiresManualGrading: false,
      },
    ]);
  };

  const openEditExam = async (examId: number) => {
    const resp = await authFetch(`/api/teacher/exams/${examId}`);
    if (!resp.ok) return;
    const data = await resp.json();
    const ex = data.exam;
    setEditingExamId(ex.id);
    setTitle(ex.title);
    setDescription(ex.description || '');
    setSchoolId(ex.schoolId);
    setClassId(ex.classId);
    setSubjectId(ex.subjectId);
    setCoefficient(ex.coefficient);
    setDurationMinutes(ex.durationMinutes);
    setStartTime(toDatetimeLocalValue(new Date(ex.startTime)));
    setEndTime(toDatetimeLocalValue(new Date(ex.endTime)));
    setAutoSubmitOnExpiry(Boolean(ex.autoSubmitOnExpiry));
    setExamStatus(ex.status === 'draft' ? 'draft' : 'published');
    setBuilderQuestions(data.questions || []);
    setTab('builder');
  };

  const addQuestion = (type: QuestionType = 'qcm_single') => {
    const defaultOptions =
      type === 'true_false'
        ? [
            { id: 'tf_1', text: 'Vrai', isCorrect: true },
            { id: 'tf_2', text: 'Faux', isCorrect: false },
          ]
        : type === 'qcm_single' || type === 'qcm_multiple' || type === 'image_question'
        ? [
            { id: `opt_${Date.now()}_1`, text: '', isCorrect: true },
            { id: `opt_${Date.now()}_2`, text: '', isCorrect: false },
          ]
        : [];

    setBuilderQuestions((prev) => [
      ...prev,
      {
        id: Date.now() + prev.length,
        orderIndex: prev.length,
        type,
        prompt: '',
        optionsJson: defaultOptions,
        correctAnswerText: '',
        points: 2,
        requiresManualGrading: ['long_answer', 'essay', 'student_photo'].includes(type),
      },
    ]);
  };

  const handleImportWord = () => {
    const parsed = parseQuestionsFromWordPaste(wordRawText);
    if (parsed.length === 0) {
      setErrorMessage('Aucune question détectée dans le texte collé.');
      return;
    }
    setBuilderQuestions((prev) => [
      ...prev,
      ...parsed.map((p, idx) => ({
        id: Date.now() + idx,
        orderIndex: prev.length + idx,
        type: p.type,
        prompt: p.prompt,
        optionsJson: p.optionsJson,
        correctAnswerText: p.correctAnswerText || '',
        points: p.points,
        requiresManualGrading: p.requiresManualGrading,
      })),
    ]);
    setWordRawText('');
    setWordPasteOpen(false);
    setBannerMessage(`${parsed.length} question(s) importée(s) depuis votre texte Word.`);
  };

  const handleUploadQuestionImage = async (qIndex: number, file: File) => {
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
        mimeType: file.type,
        dataBase64: base64,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      setErrorMessage(data.error || 'Échec d’envoi de l’image.');
      return;
    }
    setBuilderQuestions((prev) =>
      prev.map((q, idx) => (idx === qIndex ? { ...q, imageAssetId: data.id } : q))
    );
  };

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setBannerMessage(null);
    if (!title.trim() || builderQuestions.length === 0) {
      setErrorMessage('Le titre et au moins une question sont obligatoires.');
      return;
    }
    setSavingExam(true);
    try {
      const endpoint = editingExamId ? `/api/teacher/exams/${editingExamId}` : '/api/teacher/exams';
      const method = editingExamId ? 'PUT' : 'POST';
      const resp = await authFetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          schoolId,
          classId,
          subjectId,
          coefficient,
          durationMinutes,
          startTime: new Date(startTime).toISOString(),
          endTime: new Date(endTime).toISOString(),
          autoSubmitOnExpiry,
          status: examStatus,
          questions: builderQuestions,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Enregistrement impossible.');
      setBannerMessage(
        editingExamId
          ? 'Examen mis à jour avec succès.'
          : `Examen créé et publié ! Code de participation : ${data.shareCode}`
      );
      await loadTeacherData();
      setTab('exams');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erreur lors de la sauvegarde.');
    } finally {
      setSavingExam(false);
    }
  };

  const handleCopyShareLink = (shareCode: string) => {
    const url = `${window.location.origin}/exam/${shareCode}`;
    navigator.clipboard?.writeText(url);
    setBannerMessage(`Lien copié : ${url}`);
  };

  const handleWhatsAppShare = (ex: ExamSummary) => {
    const url = `${window.location.origin}/exam/${ex.shareCode}`;
    const text = `Bonjour, voici le lien pour participer à l'examen "${ex.title}" (${ex.subjectName}) sur OEM — Objectif Examens Mali : ${url} (Code : ${ex.shareCode})`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleToggleResults = async (ex: ExamSummary) => {
    const resp = await authFetch(`/api/teacher/exams/${ex.id}/toggle-results`, { method: 'POST' });
    if (resp.ok) {
      await loadTeacherData();
      setBannerMessage(
        ex.resultsPublished
          ? `Résultats masqués pour ${ex.title}.`
          : `Résultats publiés ! Les élèves peuvent désormais consulter leur note.`
      );
    }
  };

  const handleDeleteExam = async (ex: ExamSummary) => {
    const resp = await authFetch(`/api/teacher/exams/${ex.id}`, { method: 'DELETE' });
    if (resp.ok) {
      await loadTeacherData();
      setBannerMessage(`Examen "${ex.title}" supprimé.`);
    }
  };

  const openGradeModal = (sub: SubmissionRecord) => {
    if (!gradingData) return;
    const scoreState: Record<number, { points: number; feedback: string }> = {};
    for (const q of gradingData.questions) {
      const ans = sub.answers?.find((a) => a.questionId === q.id);
      scoreState[q.id] = {
        points: ans?.awardedPoints ?? 0,
        feedback: ans?.feedback || '',
      };
    }
    setManualScores(scoreState);
    setTeacherComment(sub.teacherComment || '');
    setActiveSubmission(sub);
  };

  const handleSaveManualGrades = async () => {
    if (!activeSubmission) return;
    setSavingGrades(true);
    try {
      const grades = Object.entries(manualScores).map(([qId, val]) => ({
        questionId: Number(qId),
        awardedPoints: Number(val.points || 0),
        feedback: val.feedback,
      }));
      const resp = await authFetch(`/api/teacher/submissions/${activeSubmission.id}/grade`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ grades, teacherComment }),
      });
      if (resp.ok && selectedExamId) {
        await loadSubmissionsForExam(selectedExamId);
        await loadTeacherData();
        setActiveSubmission(null);
        setBannerMessage(`Correction enregistrée pour ${activeSubmission.studentFirstName} ${activeSubmission.studentLastName}.`);
      }
    } finally {
      setSavingGrades(false);
    }
  };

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
              Espace Enseignant
            </span>
          </div>

          <div className="flex items-center gap-3">
            <PWAInstallButton />
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('/admin')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E0F0] text-xs font-medium text-[#161124] hover:bg-[#F4F1FA] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-[#3B0F70]" />
                Administration
              </button>
            )}
            <span className="hidden sm:inline text-xs font-medium text-[#161124]">{user?.fullName}</span>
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

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 space-y-6">
        {/* Segmented Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex rounded-xl bg-white border border-[#E5E0F0] p-1 gap-1">
            <button
              type="button"
              onClick={() => setTab('exams')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'exams' ? 'bg-[#3B0F70] text-white' : 'text-[#5C5470] hover:text-[#130724]'
              }`}
            >
              <FileText className="w-4 h-4" />
              Mes examens ({exams.length})
            </button>
            <button
              type="button"
              onClick={() => {
                resetBuilder();
                setTab('builder');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'builder' ? 'bg-[#3B0F70] text-white' : 'text-[#5C5470] hover:text-[#130724]'
              }`}
            >
              <Plus className="w-4 h-4" />
              {editingExamId ? 'Modifier l’examen' : 'Créer un examen'}
            </button>
            <button
              type="button"
              onClick={() => setTab('grading')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'grading' ? 'bg-[#3B0F70] text-white' : 'text-[#5C5470] hover:text-[#130724]'
              }`}
            >
              <ClipboardCheck className="w-4 h-4" />
              Copies & Correction
            </button>
          </div>
        </div>

        {bannerMessage && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex items-center justify-between">
            <span>{bannerMessage}</span>
            <button type="button" onClick={() => setBannerMessage(null)} className="text-xs underline cursor-pointer">
              Fermer
            </button>
          </div>
        )}
        {errorMessage && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center justify-between">
            <span>{errorMessage}</span>
            <button type="button" onClick={() => setErrorMessage(null)} className="text-xs underline cursor-pointer">
              Fermer
            </button>
          </div>
        )}

        {/* TAB 1: EXAMS LIST */}
        {tab === 'exams' && (
          <div className="space-y-4">
            {loading ? (
              <div className="rounded-xl bg-white border border-[#E5E0F0] p-8 text-center text-sm text-[#5C5470]">
                Chargement de vos examens...
              </div>
            ) : exams.length === 0 ? (
              <div className="rounded-xl bg-white border border-[#E5E0F0] p-10 text-center space-y-3">
                <p className="text-sm text-[#5C5470]">Vous n’avez pas encore créé d’examen.</p>
                <button
                  type="button"
                  onClick={() => {
                    resetBuilder();
                    setTab('builder');
                  }}
                  className="px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-sm font-medium cursor-pointer"
                >
                  Créer votre premier examen
                </button>
              </div>
            ) : (
              <div className="grid gap-4">
                {exams.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-xl bg-white border border-[#E5E0F0] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#5C5470]">
                        <span className="font-semibold text-[#3B0F70]">{ex.shareCode}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ex.subjectName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ex.className}</span>
                        <span aria-hidden="true">·</span>
                        <span>Coef. {ex.coefficient}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ex.durationMinutes} min</span>
                        <span aria-hidden="true">·</span>
                        <span>{ex.status === 'draft' ? 'Brouillon' : 'Publié'}</span>
                      </div>
                      <h2 className="font-display font-semibold text-lg text-[#130724]">{ex.title}</h2>
                      <div className="flex flex-wrap items-center gap-4 text-xs text-[#5C5470] tabular-nums">
                        <span>{ex.questionCount || 0} question(s)</span>
                        <span>{ex.submissionCount || 0} copie(s) reçue(s)</span>
                        <span>{ex.pendingManualCount || 0} à corriger manuellement</span>
                        <span>
                          Moyenne : {ex.averageScore !== null && ex.averageScore !== undefined ? `${ex.averageScore}/${ex.totalPoints}` : '—'}
                        </span>
                        <span>
                          Résultats élèves : {ex.resultsPublished ? 'Publiés' : 'Masqués'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyShareLink(ex.shareCode)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E0F0] text-xs font-medium text-[#161124] hover:bg-[#FAF9FC] cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Lien
                      </button>
                      <button
                        type="button"
                        onClick={() => handleWhatsAppShare(ex)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/exam/${encodeURIComponent(ex.shareCode)}`)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E0F0] text-xs font-medium text-[#161124] hover:bg-[#FAF9FC] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Aperçu élève
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedExamId(ex.id);
                          setTab('grading');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium hover:bg-[#5B21B6] cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        Copies
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleResults(ex)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E0F0] text-xs font-medium text-[#161124] hover:bg-[#FAF9FC] cursor-pointer"
                      >
                        {ex.resultsPublished ? 'Masquer notes' : 'Publier notes'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Modifier ${ex.title}`}
                        onClick={() => openEditExam(ex.id)}
                        className="p-2 rounded-lg border border-[#E5E0F0] text-[#5C5470] hover:text-[#3B0F70] cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Supprimer ${ex.title}`}
                        onClick={() => handleDeleteExam(ex)}
                        className="p-2 rounded-lg border border-[#E5E0F0] text-[#5C5470] hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: EXAM BUILDER */}
        {tab === 'builder' && (
          <form onSubmit={handleSaveExam} className="space-y-6">
            <div className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E0F0] pb-4">
                <div>
                  <h2 className="font-display font-bold text-xl text-[#130724]">
                    {editingExamId ? 'Modifier l’examen' : 'Créer un nouvel examen'}
                  </h2>
                  <p className="text-xs text-[#5C5470]">
                    Barème calculé automatiquement : <strong className="font-mono text-[#3B0F70]">{builderTotalPoints} points</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWordPasteOpen((v) => !v)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#3B0F70]/30 bg-[#F4F1FA] text-[#3B0F70] text-xs font-semibold hover:bg-[#EAE3F7] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importer depuis Word (copier-coller)
                </button>
              </div>

              {wordPasteOpen && (
                <div className="rounded-xl bg-[#FAF9FC] border border-[#3B0F70]/25 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#130724]">
                      Collez vos questions depuis Microsoft Word (séparées par une ligne vide, marquez la bonne réponse par *)
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setWordRawText(
                          `1. Quelle est la capitale du Mali ? (2 pts)\nA) Ségou\nB) Bamako *\nC) Sikasso\n\n2. La somme des angles d'un triangle vaut 180°. (1 pt)\nA) Vrai *\nB) Faux\n\n3. Expliquez le rôle de la photosynthèse. (5 pts)`
                        )
                      }
                      className="text-xs text-[#3B0F70] underline cursor-pointer"
                    >
                      Charger un exemple
                    </button>
                  </div>
                  <textarea
                    rows={6}
                    value={wordRawText}
                    onChange={(e) => setWordRawText(e.target.value)}
                    placeholder="1. Question... (2 pts)&#10;A) Option 1&#10;B) Option 2 *"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] bg-white font-mono text-xs"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setWordPasteOpen(false)}
                      className="px-3 py-1.5 rounded-lg border border-[#E5E0F0] bg-white text-xs cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={handleImportWord}
                      className="px-4 py-1.5 rounded-lg bg-[#3B0F70] text-white text-xs font-medium cursor-pointer"
                    >
                      Analyser et ajouter
                    </button>
                  </div>
                </div>
              )}

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="exam-title" className="block text-xs font-medium text-[#161124] mb-1">
                    Titre de l’examen *
                  </label>
                  <input
                    id="exam-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex. Devoir Surveillé n°2 — Physique-Chimie"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="exam-desc" className="block text-xs font-medium text-[#161124] mb-1">
                    Consignes / Description
                  </label>
                  <input
                    id="exam-desc"
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Calculatrice autorisée, rédiger clairement les étapes..."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label htmlFor="exam-school" className="block text-xs font-medium text-[#161124] mb-1">
                    Établissement
                  </label>
                  <select
                    id="exam-school"
                    value={schoolId}
                    onChange={(e) => setSchoolId(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm"
                  >
                    {schools.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="exam-class" className="block text-xs font-medium text-[#161124] mb-1">
                    Classe
                  </label>
                  <select
                    id="exam-class"
                    value={classId}
                    onChange={(e) => setClassId(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="exam-subject" className="block text-xs font-medium text-[#161124] mb-1">
                    Matière
                  </label>
                  <select
                    id="exam-subject"
                    value={subjectId}
                    onChange={(e) => setSubjectId(Number(e.target.value))}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm"
                  >
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="exam-coef" className="block text-xs font-medium text-[#161124] mb-1">
                      Coef.
                    </label>
                    <input
                      id="exam-coef"
                      type="number"
                      min={1}
                      max={10}
                      value={coefficient}
                      onChange={(e) => setCoefficient(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E5E0F0] text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="exam-dur" className="block text-xs font-medium text-[#161124] mb-1">
                      Durée (min)
                    </label>
                    <input
                      id="exam-dur"
                      type="number"
                      min={5}
                      max={300}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-lg border border-[#E5E0F0] text-sm tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4 items-end">
                <div>
                  <label htmlFor="exam-start" className="block text-xs font-medium text-[#161124] mb-1">
                    Ouverture (date et heure)
                  </label>
                  <input
                    id="exam-start"
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E5E0F0] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="exam-end" className="block text-xs font-medium text-[#161124] mb-1">
                    Clôture serveur (date et heure)
                  </label>
                  <input
                    id="exam-end"
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-[#E5E0F0] text-sm"
                  />
                </div>
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs text-[#161124] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSubmitOnExpiry}
                      onChange={(e) => setAutoSubmitOnExpiry(e.target.checked)}
                      className="accent-[#3B0F70]"
                    />
                    Remise auto à expiration
                  </label>
                  <select
                    aria-label="Statut de publication"
                    value={examStatus}
                    onChange={(e) => setExamStatus(e.target.value === 'draft' ? 'draft' : 'published')}
                    className="px-3 py-2 rounded-lg border border-[#E5E0F0] bg-white text-xs"
                  >
                    <option value="published">Publié</option>
                    <option value="draft">Brouillon</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Questions List */}
            <div className="space-y-4">
              {builderQuestions.map((q, qIdx) => (
                <div key={q.id} className="rounded-2xl bg-white border border-[#E5E0F0] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-semibold text-[#3B0F70]">Question {qIdx + 1}</span>
                      <select
                        aria-label={`Type de question ${qIdx + 1}`}
                        value={q.type}
                        onChange={(e) => {
                          const nextType = e.target.value as QuestionType;
                          setBuilderQuestions((prev) =>
                            prev.map((item, idx) => {
                              if (idx !== qIdx) return item;
                              const nextOpts =
                                nextType === 'true_false'
                                  ? [
                                      { id: 'tf_1', text: 'Vrai', isCorrect: true },
                                      { id: 'tf_2', text: 'Faux', isCorrect: false },
                                    ]
                                  : nextType === 'qcm_single' || nextType === 'qcm_multiple' || nextType === 'image_question'
                                  ? item.optionsJson.length > 0
                                    ? item.optionsJson
                                    : [
                                        { id: `opt_${Date.now()}_1`, text: '', isCorrect: true },
                                        { id: `opt_${Date.now()}_2`, text: '', isCorrect: false },
                                      ]
                                  : [];
                              return {
                                ...item,
                                type: nextType,
                                optionsJson: nextOpts,
                                requiresManualGrading: ['long_answer', 'essay', 'student_photo'].includes(nextType),
                              };
                            })
                          );
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#E5E0F0] bg-white text-xs font-medium"
                      >
                        {Object.entries(QUESTION_TYPE_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-xs text-[#5C5470]">
                        Barème (pts)
                        <input
                          type="number"
                          step="0.5"
                          min="0.5"
                          value={q.points}
                          onChange={(e) =>
                            setBuilderQuestions((prev) =>
                              prev.map((item, idx) =>
                                idx === qIdx ? { ...item, points: Number(e.target.value) } : item
                              )
                            )
                          }
                          className="w-16 px-2 py-1 rounded-lg border border-[#E5E0F0] text-xs font-mono tabular-nums"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setBuilderQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                        }
                        className="p-1.5 rounded-lg border border-[#E5E0F0] text-[#5C5470] hover:text-red-700 cursor-pointer"
                        aria-label={`Retirer question ${qIdx + 1}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    required
                    value={q.prompt}
                    onChange={(e) =>
                      setBuilderQuestions((prev) =>
                        prev.map((item, idx) => (idx === qIdx ? { ...item, prompt: e.target.value } : item))
                      )
                    }
                    placeholder="Énoncé de la question..."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm"
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5E0F0] bg-[#FAF9FC] text-xs font-medium text-[#161124] cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5 text-[#3B0F70]" />
                      {q.imageAssetId ? 'Remplacer l’image' : 'Joindre une image / figure'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadQuestionImage(qIdx, file);
                        }}
                      />
                    </label>
                    {q.imageAssetId && (
                      <img
                        src={apiUrl(`/api/media/${q.imageAssetId}`)}
                        alt="Aperçu question"
                        className="h-14 rounded border border-[#E5E0F0] object-contain"
                      />
                    )}
                  </div>

                  {(q.type === 'qcm_single' ||
                    q.type === 'qcm_multiple' ||
                    q.type === 'true_false' ||
                    q.type === 'image_question') && (
                    <div className="space-y-2">
                      {q.optionsJson.map((opt, oIdx) => (
                        <div key={opt.id} className="flex items-center gap-2">
                          <input
                            type={q.type === 'qcm_multiple' ? 'checkbox' : 'radio'}
                            name={`correct_${q.id}`}
                            checked={Boolean(opt.isCorrect)}
                            onChange={() => {
                              setBuilderQuestions((prev) =>
                                prev.map((item, idx) => {
                                  if (idx !== qIdx) return item;
                                  const nextOpts = item.optionsJson.map((o, oi) => {
                                    if (item.type === 'qcm_multiple') {
                                      return oi === oIdx ? { ...o, isCorrect: !o.isCorrect } : o;
                                    }
                                    return { ...o, isCorrect: oi === oIdx };
                                  });
                                  return { ...item, optionsJson: nextOpts };
                                })
                              );
                            }}
                            className="accent-[#3B0F70] w-4 h-4"
                            aria-label={`Marquer option ${oIdx + 1} comme correcte`}
                          />
                          <input
                            type="text"
                            value={opt.text}
                            onChange={(e) =>
                              setBuilderQuestions((prev) =>
                                prev.map((item, idx) => {
                                  if (idx !== qIdx) return item;
                                  return {
                                    ...item,
                                    optionsJson: item.optionsJson.map((o, oi) =>
                                      oi === oIdx ? { ...o, text: e.target.value } : o
                                    ),
                                  };
                                })
                              )
                            }
                            placeholder={`Choix ${oIdx + 1}`}
                            className="flex-1 px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                          />
                          {q.optionsJson.length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                setBuilderQuestions((prev) =>
                                  prev.map((item, idx) =>
                                    idx === qIdx
                                      ? {
                                          ...item,
                                          optionsJson: item.optionsJson.filter((_, oi) => oi !== oIdx),
                                        }
                                      : item
                                  )
                                )
                              }
                              className="text-xs text-[#5C5470] hover:text-red-700 px-2"
                            >
                              Retirer
                            </button>
                          )}
                        </div>
                      ))}
                      {q.type !== 'true_false' && (
                        <button
                          type="button"
                          onClick={() =>
                            setBuilderQuestions((prev) =>
                              prev.map((item, idx) =>
                                idx === qIdx
                                  ? {
                                      ...item,
                                      optionsJson: [
                                        ...item.optionsJson,
                                        { id: `opt_${Date.now()}_${item.optionsJson.length}`, text: '', isCorrect: false },
                                      ],
                                    }
                                  : item
                              )
                            )
                          }
                          className="text-xs font-medium text-[#3B0F70] hover:underline cursor-pointer"
                        >
                          + Ajouter un choix
                        </button>
                      )}
                    </div>
                  )}

                  {q.type === 'short_answer' && (
                    <div>
                      <label className="block text-xs font-medium text-[#5C5470] mb-1">
                        Réponse(s) exacte(s) attendue(s) (séparez les variantes par |)
                      </label>
                      <input
                        type="text"
                        value={q.correctAnswerText || ''}
                        onChange={(e) =>
                          setBuilderQuestions((prev) =>
                            prev.map((item, idx) =>
                              idx === qIdx ? { ...item, correctAnswerText: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Ex. Bamako|District de Bamako"
                        className="w-full px-3 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => addQuestion('qcm_single')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E5E0F0] bg-white text-xs font-medium text-[#161124] hover:bg-[#FAF9FC] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  QCM
                </button>
                <button
                  type="button"
                  onClick={() => addQuestion('short_answer')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E5E0F0] bg-white text-xs font-medium text-[#161124] hover:bg-[#FAF9FC] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Réponse courte
                </button>
                <button
                  type="button"
                  onClick={() => addQuestion('long_answer')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E5E0F0] bg-white text-xs font-medium text-[#161124] hover:bg-[#FAF9FC] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Rédaction
                </button>
                <button
                  type="button"
                  onClick={() => addQuestion('student_photo')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E5E0F0] bg-white text-xs font-medium text-[#161124] hover:bg-[#FAF9FC] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Photo élève
                </button>
              </div>

              <button
                type="submit"
                disabled={savingExam}
                className="px-6 py-2.5 rounded-xl bg-[#3B0F70] text-white text-sm font-semibold hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
              >
                {savingExam ? 'Enregistrement...' : editingExamId ? 'Mettre à jour l’examen' : 'Publier l’examen'}
              </button>
            </div>
          </form>
        )}

        {/* TAB 3: COPIES, GRADING & EXPORTS */}
        {tab === 'grading' && (
          <div className="space-y-6">
            <div className="rounded-xl bg-white border border-[#E5E0F0] p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <label htmlFor="grading-exam-select" className="text-xs font-medium text-[#5C5470]">
                  Examen :
                </label>
                <select
                  id="grading-exam-select"
                  value={selectedExamId || ''}
                  onChange={(e) => setSelectedExamId(Number(e.target.value))}
                  className="px-3.5 py-2 rounded-lg border border-[#E5E0F0] bg-white text-sm font-medium"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.shareCode})
                    </option>
                  ))}
                </select>
              </div>

              {gradingData && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportExamResultsToExcel(
                        gradingData.exam.title,
                        gradingData.exam.shareCode,
                        gradingData.submissions.map((s) => ({
                          trackingCode: s.trackingCode,
                          studentLastName: s.studentLastName,
                          studentFirstName: s.studentFirstName,
                          className: s.className || '',
                          schoolName: s.schoolName || '',
                          totalScore: s.totalScore,
                          maxScore: s.maxScore,
                          startedAt: s.startedAt,
                          submittedAt: s.submittedAt,
                          elapsedSeconds: s.elapsedSeconds,
                          status: s.status,
                        }))
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5E0F0] bg-white text-xs font-medium text-[#161124] hover:bg-[#FAF9FC] cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                    Exporter Excel
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportExamResultsToPdf({
                        platformName: brand.platformName,
                        examTitle: gradingData.exam.title,
                        shareCode: gradingData.exam.shareCode,
                        subjectName: gradingData.exam.subjectName || '',
                        className: gradingData.exam.className || '',
                        schoolName: gradingData.exam.schoolName || '',
                        logoUrl: getLogoUrl('main'),
                        rows: gradingData.submissions.map((s) => ({
                          trackingCode: s.trackingCode,
                          studentLastName: s.studentLastName,
                          studentFirstName: s.studentFirstName,
                          className: s.className || '',
                          schoolName: s.schoolName || '',
                          totalScore: s.totalScore,
                          maxScore: s.maxScore,
                          startedAt: s.startedAt,
                          submittedAt: s.submittedAt,
                          elapsedSeconds: s.elapsedSeconds,
                          status: s.status,
                        })),
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium hover:bg-[#5B21B6] cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    Exporter PDF
                  </button>
                </div>
              )}
            </div>

            {loadingGrading ? (
              <div className="rounded-xl bg-white border border-[#E5E0F0] p-8 text-center text-sm text-[#5C5470]">
                Chargement des copies et statistiques...
              </div>
            ) : gradingData ? (
              <>
                {/* KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-xl bg-white border border-[#E5E0F0] p-4">
                    <div className="text-xs text-[#5C5470]">Copies reçues</div>
                    <div className="mt-1 font-display font-bold text-2xl tabular-nums text-[#130724]">
                      {gradingData.analytics.totalSubmissions}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E5E0F0] p-4">
                    <div className="text-xs text-[#5C5470]">Moyenne de la classe</div>
                    <div className="mt-1 font-display font-bold text-2xl tabular-nums text-[#3B0F70]">
                      {gradingData.analytics.averageScore !== null
                        ? `${gradingData.analytics.averageScore} / ${gradingData.exam.totalPoints}`
                        : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E5E0F0] p-4">
                    <div className="text-xs text-[#5C5470]">Taux de réussite (≥ 50%)</div>
                    <div className="mt-1 font-display font-bold text-2xl tabular-nums text-emerald-700">
                      {gradingData.analytics.passRate !== null ? `${gradingData.analytics.passRate}%` : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-[#E5E0F0] p-4">
                    <div className="text-xs text-[#5C5470]">Écart (Min / Max)</div>
                    <div className="mt-1 font-display font-bold text-2xl tabular-nums text-[#130724]">
                      {gradingData.analytics.lowestScore !== null
                        ? `${gradingData.analytics.lowestScore} – ${gradingData.analytics.highestScore}`
                        : '—'}
                    </div>
                  </div>
                </div>

                {/* Question Difficulty Analysis */}
                {gradingData.analytics.questionStats.length > 0 && (
                  <div className="rounded-xl bg-white border border-[#E5E0F0] p-5 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#130724]">
                      <BarChart3 className="w-4 h-4 text-[#3B0F70]" />
                      Taux de réussite par question (identification des notions difficiles)
                    </div>
                    <div className="space-y-2.5">
                      {gradingData.analytics.questionStats.map((qs, i) => (
                        <div key={qs.questionId} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="truncate max-w-2xl text-[#161124]">
                              Q{i + 1}. {qs.prompt}
                            </span>
                            <span className="font-mono tabular-nums text-[#5C5470] shrink-0">
                              {qs.successRate !== null ? `${qs.successRate}% (${qs.averagePoints}/${qs.points} pts)` : 'Non notée'}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#F4F1FA] overflow-hidden">
                            <div
                              className="h-full bg-[#3B0F70] rounded-full transition-all"
                              style={{ width: `${qs.successRate ?? 0}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Results Table */}
                <div className="rounded-xl bg-white border border-[#E5E0F0] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#E5E0F0] bg-[#FAF9FC] text-xs font-medium text-[#5C5470]">
                        <th className="py-3 px-4">Suivi</th>
                        <th className="py-3 px-4">Nom et Prénom</th>
                        <th className="py-3 px-4">Classe</th>
                        <th className="py-3 px-4">Établissement</th>
                        <th className="py-3 px-4">Note</th>
                        <th className="py-3 px-4">Participation</th>
                        <th className="py-3 px-4">Remise</th>
                        <th className="py-3 px-4">Temps passé</th>
                        <th className="py-3 px-4">Statut</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E0F0]">
                      {gradingData.submissions.map((sub) => (
                        <tr key={sub.id} className="hover:bg-[#FAF9FC]">
                          <td className="py-3 px-4 font-mono text-xs text-[#3B0F70] whitespace-nowrap">{sub.trackingCode}</td>
                          <td className="py-3 px-4 font-medium text-[#130724] whitespace-nowrap">
                            {sub.studentLastName} {sub.studentFirstName}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#5C5470]">{sub.className}</td>
                          <td className="py-3 px-4 text-xs text-[#5C5470]">{sub.schoolName}</td>
                          <td className="py-3 px-4 font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                            {sub.totalScore !== null ? `${sub.totalScore} / ${sub.maxScore}` : `— / ${sub.maxScore}`}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#5C5470] tabular-nums whitespace-nowrap">
                            {new Date(sub.startedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#5C5470] tabular-nums whitespace-nowrap">
                            {sub.submittedAt
                              ? new Date(sub.submittedAt).toLocaleTimeString('fr-FR', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : '—'}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#5C5470] tabular-nums whitespace-nowrap">
                            {formatDurationFrench(sub.elapsedSeconds)}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#161124] whitespace-nowrap">
                            {translateStatusFrench(sub.status)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openGradeModal(sub)}
                              className="px-3 py-1.5 rounded-lg bg-[#F4F1FA] text-[#3B0F70] text-xs font-medium hover:bg-[#EAE3F7] cursor-pointer"
                            >
                              Corriger
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}
          </div>
        )}
      </div>

      {/* MANUAL GRADING MODAL */}
      {activeSubmission && gradingData && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-2xl bg-white border border-[#E5E0F0] shadow-2xl max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-[#E5E0F0] flex items-center justify-between">
              <div>
                <p className="font-mono text-xs text-[#3B0F70]">{activeSubmission.trackingCode}</p>
                <h3 className="font-display font-bold text-lg text-[#130724]">
                  Correction · {activeSubmission.studentLastName} {activeSubmission.studentFirstName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveSubmission(null)}
                className="text-xs font-medium text-[#5C5470] hover:text-[#130724] cursor-pointer"
              >
                Fermer
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {gradingData.questions.map((q, idx) => {
                const ans = activeSubmission.answers?.find((a) => a.questionId === q.id);
                const state = manualScores[q.id] || { points: 0, feedback: '' };
                const selectedLabels = (ans?.selectedOptionsJson || [])
                  .map((oid) => q.optionsJson.find((o) => o.id === oid)?.text || oid)
                  .join(', ');

                return (
                  <div key={q.id} className="rounded-xl border border-[#E5E0F0] p-4 space-y-3">
                    <div className="flex items-start justify-between gap-4">
                      <p className="text-sm font-semibold text-[#130724]">
                        {idx + 1}. {q.prompt}
                      </p>
                      <span className="font-mono text-xs text-[#5C5470] shrink-0">Max : {q.points} pts</span>
                    </div>

                    <div className="rounded-lg bg-[#FAF9FC] p-3 text-xs text-[#161124] space-y-2">
                      {selectedLabels && (
                        <div>
                          <span className="text-[#5C5470]">Choix sélectionné(s) : </span>
                          <strong>{selectedLabels}</strong>
                        </div>
                      )}
                      {ans?.textResponse && (
                        <div className="whitespace-pre-line">
                          <span className="text-[#5C5470]">Réponse rédigée : </span>
                          {ans.textResponse}
                        </div>
                      )}
                      {ans?.photoAssetId && (
                        <div>
                          <p className="text-[#5C5470] mb-1">Photographie remise par l’élève :</p>
                          <img
                            src={apiUrl(`/api/media/${ans.photoAssetId}`)}
                            alt="Feuille de l'élève"
                            className="max-h-64 rounded border border-[#E5E0F0] object-contain"
                          />
                        </div>
                      )}
                      {!selectedLabels && !ans?.textResponse && !ans?.photoAssetId && (
                        <span className="text-[#5C5470] italic">Aucune réponse saisie.</span>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3 items-center">
                      <div>
                        <label className="block text-[11px] font-medium text-[#5C5470] mb-1">
                          Points attribués (/{q.points})
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max={q.points}
                          value={state.points}
                          onChange={(e) =>
                            setManualScores((prev) => ({
                              ...prev,
                              [q.id]: { ...state, points: Number(e.target.value) },
                            }))
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-[#E5E0F0] font-mono text-sm tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-[#5C5470] mb-1">
                          Annotation / Commentaire
                        </label>
                        <input
                          type="text"
                          value={state.feedback}
                          onChange={(e) =>
                            setManualScores((prev) => ({
                              ...prev,
                              [q.id]: { ...state, feedback: e.target.value },
                            }))
                          }
                          placeholder="Observation pédagogique..."
                          className="w-full px-3 py-1.5 rounded-lg border border-[#E5E0F0] text-sm"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              <div>
                <label className="block text-xs font-medium text-[#161124] mb-1.5">
                  Appréciation générale sur la copie
                </label>
                <textarea
                  rows={2}
                  value={teacherComment}
                  onChange={(e) => setTeacherComment(e.target.value)}
                  placeholder="Appréciation globale pour l'élève..."
                  className="w-full px-3.5 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#E5E0F0] flex items-center justify-between">
              <div className="text-sm font-mono font-semibold text-[#3B0F70]">
                Total calculé :{' '}
                {Math.round(
                  Object.values(manualScores).reduce((sum, item) => sum + Number(item.points || 0), 0) * 100
                ) / 100}{' '}
                / {gradingData.exam.totalPoints}
              </div>
              <button
                type="button"
                disabled={savingGrades}
                onClick={handleSaveManualGrades}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {savingGrades ? 'Enregistrement...' : 'Valider la correction'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
