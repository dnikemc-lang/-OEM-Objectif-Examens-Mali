import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudCheck,
  CloudOff,
  FileSearch,
  LayoutGrid,
  List,
  RefreshCw,
  Send,
} from 'lucide-react';
import { BrandLogo, useBrand } from '../context/BrandContext';
import { apiUrl } from '../lib/api';
import { ExamQuestion, ExamSummary, School, SchoolClass, SubmissionAnswer } from '../types/oem';
import { getDraftOffline, removeDraftOffline, saveDraftOffline } from '../utils/offlineDb';

interface StudentExamPortalProps {
  initialShareCode?: string;
  initialTrackingCode?: string;
  mode: 'catalog' | 'exam' | 'results';
  onNavigate: (path: string) => void;
}

interface LoadedExamPayload {
  exam: ExamSummary;
  questions: ExamQuestion[];
  schools: School[];
  classes: SchoolClass[];
  serverNowMs: number;
}

interface ActiveSession {
  trackingCode: string;
  deviceToken: string;
  studentFirstName: string;
  studentLastName: string;
  startedAt: string;
  remainingSeconds: number;
}

interface ReceiptInfo {
  trackingCode: string;
  submittedAt: string;
  autoSubmitted: boolean;
  resultsPublished: boolean;
  hasPendingManual: boolean;
  totalScore: number | null;
  maxScore: number;
}

interface ResultDetail {
  published: boolean;
  trackingCode: string;
  studentName: string;
  schoolName: string;
  className: string;
  examTitle: string;
  subjectName: string;
  coefficient?: number;
  status: string;
  submittedAt: string | null;
  elapsedSeconds: number;
  totalScore?: number | null;
  maxScore?: number;
  teacherComment?: string | null;
  breakdown?: Array<{
    questionId: number;
    prompt: string;
    type: string;
    maxPoints: number;
    awardedPoints: number | null;
    feedback: string | null;
    textResponse: string | null;
  }>;
}

function getOrCreateDeviceToken(): string {
  try {
    const key = 'oem_student_device_token';
    const existing = window.localStorage.getItem(key);
    if (existing) return existing;
    const generated =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(key, generated);
    return generated;
  } catch {
    return `dev_${Date.now()}`;
  }
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs
      .toString()
      .padStart(2, '0')}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export const StudentExamPortal: React.FC<StudentExamPortalProps> = ({
  initialShareCode,
  initialTrackingCode,
  mode,
  onNavigate,
}) => {
  const { brand } = useBrand();
  const [catalogExams, setCatalogExams] = useState<ExamSummary[]>([]);
  const [catalogSchools, setCatalogSchools] = useState<School[]>([]);
  const [catalogClasses, setCatalogClasses] = useState<SchoolClass[]>([]);
  const [manualCode, setManualCode] = useState(initialShareCode || '');
  const [lookupCode, setLookupCode] = useState(initialTrackingCode || '');

  const [examData, setExamData] = useState<LoadedExamPayload | null>(null);
  const [loadingExam, setLoadingExam] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Lobby identity form
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [schoolId, setSchoolId] = useState<number>(0);
  const [classId, setClassId] = useState<number>(0);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [showRecoveryField, setShowRecoveryField] = useState(false);
  const [startingExam, setStartingExam] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  // Active exam runner state
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [answersMap, setAnswersMap] = useState<Record<number, SubmissionAnswer>>({});
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [syncState, setSyncState] = useState<'synced' | 'syncing' | 'offline_saved'>('synced');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingPhotoQid, setUploadingPhotoQid] = useState<number | null>(null);
  const [receipt, setReceipt] = useState<ReceiptInfo | null>(null);

  // Result lookup state
  const [resultDetail, setResultDetail] = useState<ResultDetail | null>(null);
  const [resultError, setResultError] = useState<string | null>(null);
  const [loadingResult, setLoadingResult] = useState(false);

  const answersRef = useRef(answersMap);
  answersRef.current = answersMap;
  const elapsedRef = useRef(elapsedSeconds);
  elapsedRef.current = elapsedSeconds;

  // Load catalog overview
  useEffect(() => {
    fetch(apiUrl('/api/public/overview'))
      .then(async (r) => {
        const ct = r.headers.get('content-type') || '';
        return r.ok && ct.includes('application/json') ? r.json() : null;
      })
      .then((data) => {
        if (data) {
          setCatalogExams(data.exams || []);
          setCatalogSchools(data.schools || []);
          setCatalogClasses(data.classes || []);
        }
      })
      .catch(() => {});
  }, []);

  // Load specific exam when in 'exam' mode
  useEffect(() => {
    if (mode !== 'exam' || !initialShareCode) return;
    setLoadingExam(true);
    setLoadError(null);
    setReceipt(null);
    setSession(null);

    fetch(apiUrl(`/api/public/exams/${encodeURIComponent(initialShareCode)}`))
      .then(async (r) => {
        const ct = r.headers.get('content-type') || '';
        if (!ct.includes('application/json')) {
          throw new Error('Serveur d’examen inaccessible depuis cet aperçu statique.');
        }
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || 'Examen introuvable.');
        return data as LoadedExamPayload;
      })
      .then((data) => {
        setExamData(data);
        setSchoolId(data.exam.schoolId || data.schools[0]?.id || 0);
        setClassId(data.exam.classId || data.classes[0]?.id || 0);

        // Check if browser has an active saved tracking code for this exam
        try {
          const savedCode = window.localStorage.getItem(`oem_active_${data.exam.shareCode}`);
          if (savedCode) {
            setRecoveryCode(savedCode);
          }
        } catch {
          // ignore
        }
      })
      .catch((err: any) => {
        setLoadError(err?.message || 'Erreur lors du chargement de l’épreuve.');
      })
      .finally(() => setLoadingExam(false));
  }, [mode, initialShareCode]);

  // Load result when in 'results' mode with initialTrackingCode
  const fetchResult = useCallback(async (code: string) => {
    if (!code.trim()) return;
    setLoadingResult(true);
    setResultError(null);
    setResultDetail(null);
    try {
      const resp = await fetch(
        apiUrl(`/api/public/results/${encodeURIComponent(code.trim().toUpperCase())}`)
      );
      const ct = resp.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        throw new Error('Service de consultation indisponible depuis un aperçu statique.');
      }
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Résultat introuvable.');
      setResultDetail(data);
    } catch (err: any) {
      setResultError(err?.message || 'Impossible de consulter cette copie.');
    } finally {
      setLoadingResult(false);
    }
  }, []);

  useEffect(() => {
    if (mode === 'results' && initialTrackingCode) {
      setLookupCode(initialTrackingCode);
      fetchResult(initialTrackingCode);
    }
  }, [mode, initialTrackingCode, fetchResult]);

  const filteredClasses = useMemo(() => {
    if (!examData) return [];
    const bySchool = examData.classes.filter((c) => c.schoolId === Number(schoolId));
    return bySchool.length > 0 ? bySchool : examData.classes;
  }, [examData, schoolId]);

  const buildAnswerPayload = useCallback(() => {
    return Object.values(answersRef.current).map((a) => ({
      questionId: a.questionId,
      selectedOptionsJson: a.selectedOptionsJson || [],
      textResponse: a.textResponse ?? null,
      photoAssetId: a.photoAssetId ?? null,
    }));
  }, []);

  const syncWithServer = useCallback(
    async (forceSubmit = false) => {
      if (!session || !examData || receipt) return;
      const payloadAnswers = buildAnswerPayload();

      await saveDraftOffline({
        trackingCode: session.trackingCode,
        shareCode: examData.exam.shareCode,
        deviceToken: session.deviceToken,
        answers: payloadAnswers,
        elapsedSeconds: elapsedRef.current,
        updatedAtMs: Date.now(),
        pendingSync: true,
      });

      if (!forceSubmit) setSyncState('syncing');

      try {
        const endpoint = forceSubmit
          ? apiUrl(`/api/public/submissions/${encodeURIComponent(session.trackingCode)}/submit`)
          : apiUrl(`/api/public/submissions/${encodeURIComponent(session.trackingCode)}/autosave`);

        const resp = await fetch(endpoint, {
          method: forceSubmit ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deviceToken: session.deviceToken,
            answers: payloadAnswers,
            elapsedSeconds: elapsedRef.current,
          }),
        });

        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Échec de synchronisation.');
        }

        if (data.autoSubmitted || data.confirmed) {
          await removeDraftOffline(session.trackingCode);
          try {
            window.localStorage.removeItem(`oem_active_${examData.exam.shareCode}`);
          } catch {
            // ignore
          }
          setReceipt({
            trackingCode: data.submission.trackingCode,
            submittedAt: data.submission.submittedAt || new Date().toISOString(),
            autoSubmitted: Boolean(data.autoSubmitted),
            resultsPublished: Boolean(data.resultsPublished),
            hasPendingManual: Boolean(data.hasPendingManual),
            totalScore: data.submission.totalScore,
            maxScore: data.submission.maxScore,
          });
          setConfirmSubmitOpen(false);
          return;
        }

        if (typeof data.remainingSeconds === 'number') {
          setRemainingSeconds(data.remainingSeconds);
        }
        setSyncState('synced');
        setLastSyncedAt(new Date().toLocaleTimeString('fr-FR'));
        await saveDraftOffline({
          trackingCode: session.trackingCode,
          shareCode: examData.exam.shareCode,
          deviceToken: session.deviceToken,
          answers: payloadAnswers,
          elapsedSeconds: elapsedRef.current,
          updatedAtMs: Date.now(),
          pendingSync: false,
        });
      } catch {
        setSyncState('offline_saved');
      }
    },
    [session, examData, receipt, buildAnswerPayload]
  );

  // Countdown tick + 10s autosave
  useEffect(() => {
    if (!session || receipt) return;
    const tick = window.setInterval(() => {
      setElapsedSeconds((e) => e + 1);
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const intervalMs = Math.max(5, brand.autosaveIntervalSeconds || 10) * 1000;
    const autosave = window.setInterval(() => {
      syncWithServer(false);
    }, intervalMs);

    const onOnline = () => {
      syncWithServer(false);
    };
    window.addEventListener('online', onOnline);

    return () => {
      window.clearInterval(tick);
      window.clearInterval(autosave);
      window.removeEventListener('online', onOnline);
    };
  }, [session, receipt, brand.autosaveIntervalSeconds, syncWithServer]);

  // Auto-submit on timer zero if enabled
  useEffect(() => {
    if (session && !receipt && remainingSeconds === 0 && examData?.exam.autoSubmitOnExpiry) {
      syncWithServer(true);
    }
  }, [remainingSeconds, session, receipt, examData, syncWithServer]);

  const handleStartExam = async (e: React.FormEvent, explicitRecovery?: string) => {
    e.preventDefault();
    if (!examData) return;
    setStartError(null);
    const deviceToken = getOrCreateDeviceToken();

    if (!explicitRecovery && (!lastName.trim() || !firstName.trim() || !schoolId || !classId)) {
      setStartError('Veuillez saisir votre nom, prénom, établissement et classe.');
      return;
    }

    setStartingExam(true);
    try {
      const resp = await fetch(
        apiUrl(`/api/public/exams/${encodeURIComponent(examData.exam.shareCode)}/start`),
        {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lastName: lastName.trim(),
          firstName: firstName.trim(),
          schoolId: Number(schoolId),
          classId: Number(classId),
          deviceToken,
          recoveryTrackingCode: explicitRecovery?.trim() || undefined,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Impossible de démarrer l’épreuve.');
      }

      const sub = data.submission;
      const mergedMap: Record<number, SubmissionAnswer> = {};
      for (const a of data.answers || []) {
        mergedMap[a.questionId] = {
          questionId: a.questionId,
          selectedOptionsJson: a.selectedOptionsJson || [],
          textResponse: a.textResponse || '',
          photoAssetId: a.photoAssetId || null,
        };
      }

      // Merge any newer offline IndexedDB answers if present
      const offline = await getDraftOffline(sub.trackingCode);
      if (offline && offline.pendingSync) {
        for (const a of offline.answers) {
          mergedMap[a.questionId] = {
            questionId: a.questionId,
            selectedOptionsJson: a.selectedOptionsJson || [],
            textResponse: a.textResponse || '',
            photoAssetId: a.photoAssetId || null,
          };
        }
      }

      try {
        window.localStorage.setItem(`oem_active_${examData.exam.shareCode}`, sub.trackingCode);
      } catch {
        // ignore
      }

      setAnswersMap(mergedMap);
      setRemainingSeconds(data.remainingSeconds);
      setElapsedSeconds(sub.elapsedSeconds || 0);
      setSession({
        trackingCode: sub.trackingCode,
        deviceToken: sub.deviceToken,
        studentFirstName: sub.studentFirstName,
        studentLastName: sub.studentLastName,
        startedAt: sub.startedAt,
        remainingSeconds: data.remainingSeconds,
      });
    } catch (err: any) {
      setStartError(err?.message || 'Erreur au démarrage de l’examen.');
    } finally {
      setStartingExam(false);
    }
  };

  const updateAnswer = (questionId: number, patch: Partial<SubmissionAnswer>) => {
    setAnswersMap((prev) => {
      const current = prev[questionId] || {
        questionId,
        selectedOptionsJson: [],
        textResponse: '',
        photoAssetId: null,
      };
      return {
        ...prev,
        [questionId]: { ...current, ...patch },
      };
    });
  };

  const handleStudentPhotoUpload = async (questionId: number, file: File) => {
    if (!session) return;
    setUploadingPhotoQid(questionId);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const resp = await fetch(apiUrl('/api/public/media/upload'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trackingCode: session.trackingCode,
          deviceToken: session.deviceToken,
          filename: file.name,
          mimeType: file.type,
          dataBase64: base64,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Envoi impossible.');
      updateAnswer(questionId, { photoAssetId: data.id });
    } catch (err: any) {
      setStartError(err?.message || 'Erreur lors de l’importation de la photo.');
    } finally {
      setUploadingPhotoQid(null);
    }
  };

  const answeredCount = useMemo(() => {
    if (!examData) return 0;
    return examData.questions.filter((q) => {
      const a = answersMap[q.id];
      if (!a) return false;
      return (
        (a.selectedOptionsJson && a.selectedOptionsJson.length > 0) ||
        Boolean(a.textResponse && a.textResponse.trim().length > 0) ||
        Boolean(a.photoAssetId)
      );
    }).length;
  }, [examData, answersMap]);

  const isLastTenMinutes = remainingSeconds > 0 && remainingSeconds <= 600;

  return (
    <div className="min-h-screen bg-[#FAF9FC] flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-[#E5E0F0] sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button type="button" onClick={() => onNavigate('/')} className="cursor-pointer">
            <BrandLogo surface="light" />
          </button>

          <div className="flex items-center gap-3">
            {session && !receipt && (
              <div
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg font-mono text-sm font-semibold tabular-nums border ${
                  isLastTenMinutes
                    ? 'bg-red-50 border-red-300 text-red-700'
                    : 'bg-[#F4F1FA] border-[#E5E0F0] text-[#3B0F70]'
                }`}
              >
                <Clock className="w-4 h-4 shrink-0" />
                <span>{formatClock(remainingSeconds)}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#5C5470] hover:text-[#130724] hover:bg-[#F4F1FA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Accueil
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {/* MODE: CATALOG */}
        {mode === 'catalog' && (
          <div className="space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#130724]">
                  Espace Élève — Examens & Résultats
                </h1>
                <p className="mt-1.5 text-sm text-[#5C5470]">
                  Saisissez le code fourni par votre enseignant ou sélectionnez une épreuve publiée.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/resultats')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm font-medium text-[#161124] hover:bg-[#F4F1FA] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSearch className="w-4 h-4 text-[#3B0F70]" />
                Consulter un résultat par code de suivi
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (manualCode.trim()) onNavigate(`/exam/${encodeURIComponent(manualCode.trim().toUpperCase())}`);
              }}
              className="rounded-xl bg-white border border-[#E5E0F0] p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
            >
              <div className="flex-1">
                <label htmlFor="catalog-share-code" className="block text-xs font-medium text-[#161124] mb-1.5">
                  Rejoindre un examen par son code unique
                </label>
                <input
                  id="catalog-share-code"
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Ex. OEM-A4F2B1"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Ouvrir l’épreuve
              </button>
            </form>

            <div>
              <h2 className="font-display font-semibold text-lg text-[#130724] mb-4">
                Épreuves ouvertes ({catalogExams.length})
              </h2>
              {catalogExams.length === 0 ? (
                <div className="rounded-xl bg-white border border-[#E5E0F0] p-8 text-center text-sm text-[#5C5470]">
                  Aucun examen publié n’est ouvert pour le moment. Saisissez le code communiqué par votre enseignant ci-dessus dès son ouverture.
                </div>
              ) : (
                <div className="grid md:grid-cols-2 gap-5">
                  {catalogExams.map((ex) => {
                    const school = catalogSchools.find((s) => s.id === ex.schoolId);
                    const cls = catalogClasses.find((c) => c.id === ex.classId);
                    return (
                      <div key={ex.id} className="rounded-xl bg-white border border-[#E5E0F0] p-6 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center gap-2 text-xs text-[#5C5470] font-mono">
                            <span>{ex.shareCode}</span>
                            <span aria-hidden="true">·</span>
                            <span>{ex.durationMinutes} min</span>
                            <span aria-hidden="true">·</span>
                            <span>Coef. {ex.coefficient}</span>
                          </div>
                          <h3 className="mt-2 font-display font-semibold text-lg text-[#130724]">{ex.title}</h3>
                          <p className="mt-1.5 text-sm text-[#5C5470] line-clamp-2">{ex.description}</p>
                          <div className="mt-4 text-xs text-[#5C5470]">
                            {school?.name || 'Établissement'} · {cls?.name || 'Classe'}
                          </div>
                        </div>
                        <div className="mt-5 pt-4 border-t border-[#E5E0F0] flex items-center justify-between">
                          <span className="text-xs font-mono text-[#3B0F70]">Barème : {ex.totalPoints} pts</span>
                          <button
                            type="button"
                            onClick={() => onNavigate(`/exam/${encodeURIComponent(ex.shareCode)}`)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium hover:bg-[#5B21B6] cursor-pointer"
                          >
                            Participer
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODE: RESULTS LOOKUP */}
        {mode === 'results' && (
          <div className="max-w-3xl mx-auto space-y-6">
            <div>
              <h1 className="font-display font-bold text-2xl text-[#130724]">Consultation individuelle des résultats</h1>
              <p className="mt-1 text-sm text-[#5C5470]">
                Entrez votre code de suivi unique (reçu lors de la remise de votre copie) pour vérifier votre statut ou votre note.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchResult(lookupCode);
              }}
              className="rounded-xl bg-white border border-[#E5E0F0] p-5 flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                aria-label="Code de suivi de copie"
                value={lookupCode}
                onChange={(e) => setLookupCode(e.target.value)}
                placeholder="Ex. OEM-2026-841A"
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
              />
              <button
                type="submit"
                disabled={loadingResult}
                className="px-6 py-2.5 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {loadingResult ? 'Recherche...' : 'Consulter'}
              </button>
            </form>

            {resultError && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{resultError}</div>
            )}

            {resultDetail && (
              <div className="rounded-2xl bg-white border border-[#E5E0F0] p-6 sm:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E5E0F0]">
                  <div>
                    <p className="font-mono text-xs text-[#5B21B6]">{resultDetail.trackingCode}</p>
                    <h2 className="mt-1 font-display font-bold text-xl text-[#130724]">{resultDetail.examTitle}</h2>
                    <p className="mt-1 text-xs text-[#5C5470]">
                      {resultDetail.studentName} · {resultDetail.className} · {resultDetail.schoolName}
                    </p>
                  </div>
                  {resultDetail.published && resultDetail.totalScore !== undefined && (
                    <div className="rounded-xl bg-[#F4F1FA] border border-[#3B0F70]/20 px-5 py-3 text-right">
                      <div className="text-xs text-[#5C5470]">Note finale</div>
                      <div className="font-display font-bold text-2xl tabular-nums text-[#3B0F70]">
                        {resultDetail.totalScore ?? '—'} / {resultDetail.maxScore}
                      </div>
                    </div>
                  )}
                </div>

                {!resultDetail.published ? (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
                    Votre copie a bien été enregistrée et confirmée par le serveur. Les résultats n’ont pas encore été publiés par votre enseignant.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {resultDetail.teacherComment && (
                      <div className="rounded-xl bg-[#FAF9FC] border border-[#E5E0F0] p-4">
                        <p className="text-xs font-medium text-[#5C5470]">Appréciation de l’enseignant</p>
                        <p className="mt-1 text-sm text-[#161124]">{resultDetail.teacherComment}</p>
                      </div>
                    )}
                    <div className="space-y-3">
                      {resultDetail.breakdown?.map((b, i) => (
                        <div key={b.questionId} className="rounded-xl border border-[#E5E0F0] p-4">
                          <div className="flex items-start justify-between gap-4">
                            <p className="text-sm font-medium text-[#130724]">
                              {i + 1}. {b.prompt}
                            </p>
                            <span className="font-mono text-xs font-semibold tabular-nums text-[#3B0F70] whitespace-nowrap shrink-0">
                              {b.awardedPoints !== null ? `${b.awardedPoints} / ${b.maxPoints} pts` : `En attente / ${b.maxPoints} pts`}
                            </span>
                          </div>
                          {b.feedback && <p className="mt-2 text-xs text-[#5C5470]">Remarque : {b.feedback}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* MODE: EXAM LOBBY / RUNNER / RECEIPT */}
        {mode === 'exam' && (
          <>
            {loadingExam && (
              <div className="rounded-2xl bg-white border border-[#E5E0F0] p-10 text-center text-sm text-[#5C5470]">
                Chargement de l’épreuve depuis le serveur...
              </div>
            )}

            {loadError && (
              <div className="max-w-xl mx-auto rounded-2xl bg-white border border-red-200 p-8 text-center space-y-4">
                <p className="text-sm text-red-700 font-medium">{loadError}</p>
                <button
                  type="button"
                  onClick={() => onNavigate('/examens')}
                  className="px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium cursor-pointer"
                >
                  Retour aux examens
                </button>
              </div>
            )}

            {/* RECEIPT AFTER FINAL SUBMISSION */}
            {examData && receipt && (
              <div className="max-w-2xl mx-auto rounded-2xl bg-white border border-[#E5E0F0] p-8 space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h1 className="font-display font-bold text-2xl text-[#130724]">
                      {receipt.autoSubmitted ? 'Copie remise automatiquement à l’échéance' : 'Copie reçue et confirmée par le serveur'}
                    </h1>
                    <p className="text-xs text-[#5C5470]">
                      Horodatage serveur : {new Date(receipt.submittedAt).toLocaleString('fr-FR')}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl bg-[#F4F1FA] border border-[#3B0F70]/20 p-5">
                  <p className="text-xs text-[#5C5470]">Votre code de suivi unique (à conserver précieusement)</p>
                  <p className="mt-1 font-mono text-2xl font-bold tracking-wider text-[#3B0F70]">{receipt.trackingCode}</p>
                </div>

                <div className="text-sm text-[#5C5470] space-y-1">
                  <p>
                    Épreuve : <strong className="text-[#161124]">{examData.exam.title}</strong>
                  </p>
                  {receipt.hasPendingManual && (
                    <p>
                      Les questions à choix multiples ont été pré-corrigées. Votre enseignant finalisera la note des questions de rédaction.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(`/resultats/${encodeURIComponent(receipt.trackingCode)}`)}
                    className="px-5 py-2.5 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] cursor-pointer"
                  >
                    Suivre ma copie / Voir le résultat
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/examens')}
                    className="px-5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm font-medium text-[#161124] hover:bg-[#FAF9FC] cursor-pointer"
                  >
                    Retour aux examens
                  </button>
                </div>
              </div>
            )}

            {/* IDENTITY LOBBY BEFORE START */}
            {examData && !session && !receipt && (
              <div className="max-w-2xl mx-auto rounded-2xl bg-white border border-[#E5E0F0] p-6 sm:p-8 space-y-6">
                <div className="pb-5 border-b border-[#E5E0F0]">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#5B21B6]">
                    <span>{examData.exam.shareCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{examData.exam.subjectName}</span>
                    <span aria-hidden="true">·</span>
                    <span>Durée : {examData.exam.durationMinutes} min</span>
                    <span aria-hidden="true">·</span>
                    <span>Barème : {examData.exam.totalPoints} pts</span>
                  </div>
                  <h1 className="mt-2 font-display font-bold text-2xl text-[#130724]">{examData.exam.title}</h1>
                  {examData.exam.description && (
                    <p className="mt-2 text-sm text-[#5C5470]">{examData.exam.description}</p>
                  )}
                </div>

                {recoveryCode && (
                  <div className="rounded-xl bg-[#F4F1FA] border border-[#3B0F70]/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#3B0F70]">Copie en cours détectée sur cet appareil</p>
                      <p className="text-xs font-mono text-[#5C5470] mt-0.5">Code : {recoveryCode}</p>
                    </div>
                    <button
                      type="button"
                      disabled={startingExam}
                      onClick={(e) => handleStartExam(e, recoveryCode)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#3B0F70] text-white text-xs font-medium hover:bg-[#5B21B6] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reprendre ma copie
                    </button>
                  </div>
                )}

                <form onSubmit={(e) => handleStartExam(e)} className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="student-lastname" className="block text-xs font-medium text-[#161124] mb-1.5">
                        Nom de famille *
                      </label>
                      <input
                        id="student-lastname"
                        type="text"
                        required
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="Ex. Coulibaly"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>
                    <div>
                      <label htmlFor="student-firstname" className="block text-xs font-medium text-[#161124] mb-1.5">
                        Prénom *
                      </label>
                      <input
                        id="student-firstname"
                        type="text"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="Ex. Aminata"
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="student-school" className="block text-xs font-medium text-[#161124] mb-1.5">
                        Établissement *
                      </label>
                      <select
                        id="student-school"
                        value={schoolId}
                        onChange={(e) => setSchoolId(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      >
                        {examData.schools.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.city})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="student-class" className="block text-xs font-medium text-[#161124] mb-1.5">
                        Classe *
                      </label>
                      <select
                        id="student-class"
                        value={classId}
                        onChange={(e) => setClassId(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                      >
                        {filteredClasses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowRecoveryField((v) => !v)}
                      className="text-xs font-medium text-[#5B21B6] hover:underline cursor-pointer"
                    >
                      {showRecoveryField ? 'Masquer la reprise par code' : 'Reprendre une copie interrompue avec un code de suivi'}
                    </button>
                    {showRecoveryField && (
                      <div className="mt-2 flex gap-2">
                        <input
                          type="text"
                          value={recoveryCode}
                          onChange={(e) => setRecoveryCode(e.target.value)}
                          placeholder="OEM-2026-..."
                          className="flex-1 px-3 py-2 rounded-lg border border-[#E5E0F0] font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={(e) => handleStartExam(e, recoveryCode)}
                          className="px-4 py-2 rounded-lg border border-[#3B0F70] text-[#3B0F70] text-xs font-medium cursor-pointer"
                        >
                          Restaurer
                        </button>
                      </div>
                    )}
                  </div>

                  {startError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                      {startError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={startingExam}
                    className="w-full py-3 px-6 rounded-xl bg-[#3B0F70] text-white font-semibold text-sm hover:bg-[#5B21B6] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {startingExam ? 'Ouverture de la copie...' : 'Commencer'}
                  </button>
                </form>
              </div>
            )}

            {/* ACTIVE EXAM INTERFACE */}
            {examData && session && !receipt && (
              <div className="space-y-6">
                {isLastTenMinutes && (
                  <div
                    role="alert"
                    className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 flex items-center gap-3 text-sm text-amber-900"
                  >
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                    <span>
                      <strong>Attention : il reste moins de 10 minutes</strong> avant la clôture de votre épreuve. Pensez à vérifier vos réponses.
                    </span>
                  </div>
                )}

                {/* Toolbar */}
                <div className="rounded-xl bg-white border border-[#E5E0F0] p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs text-[#5C5470] font-mono">
                      {session.studentLastName} {session.studentFirstName} · Suivi : {session.trackingCode}
                    </div>
                    <div className="text-sm font-semibold text-[#130724]">
                      {examData.exam.title}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="inline-flex items-center gap-1.5 text-xs text-[#5C5470]">
                      {syncState === 'offline_saved' ? (
                        <>
                          <CloudOff className="w-4 h-4 text-amber-600" />
                          <span className="text-amber-700 font-medium">Sauvegarde locale (hors ligne)</span>
                        </>
                      ) : syncState === 'syncing' ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#5B21B6]" />
                          <span>Synchronisation...</span>
                        </>
                      ) : (
                        <>
                          <CloudCheck className="w-4 h-4 text-emerald-600" />
                          <span>Synchronisé{lastSyncedAt ? ` · ${lastSyncedAt}` : ''}</span>
                        </>
                      )}
                    </div>

                    <div className="inline-flex rounded-lg bg-[#F4F1FA] p-1 border border-[#E5E0F0]">
                      <button
                        type="button"
                        onClick={() => setViewMode('single')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                          viewMode === 'single' ? 'bg-white text-[#3B0F70] shadow-sm' : 'text-[#5C5470]'
                        }`}
                      >
                        <LayoutGrid className="w-3.5 h-3.5" />
                        Une par une
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('all')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                          viewMode === 'all' ? 'bg-white text-[#3B0F70] shadow-sm' : 'text-[#5C5470]'
                        }`}
                      >
                        <List className="w-3.5 h-3.5" />
                        Tout afficher
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => syncWithServer(false)}
                      className="px-3 py-1.5 rounded-lg border border-[#E5E0F0] text-xs font-medium text-[#161124] hover:bg-[#FAF9FC] cursor-pointer"
                    >
                      Sauvegarder
                    </button>
                  </div>
                </div>

                <div className="grid lg:grid-cols-12 gap-6 items-start">
                  {/* Question Navigator */}
                  <aside className="lg:col-span-3 rounded-xl bg-white border border-[#E5E0F0] p-4 space-y-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#130724]">Questions</span>
                      <span className="font-mono tabular-nums text-[#5C5470]">
                        {answeredCount}/{examData.questions.length} répondues
                      </span>
                    </div>

                    <div className="grid grid-cols-5 lg:grid-cols-4 gap-2">
                      {examData.questions.map((q, idx) => {
                        const ans = answersMap[q.id];
                        const isAnswered = Boolean(
                          ans &&
                            ((ans.selectedOptionsJson && ans.selectedOptionsJson.length > 0) ||
                              (ans.textResponse && ans.textResponse.trim().length > 0) ||
                              ans.photoAssetId)
                        );
                        const isActive = viewMode === 'single' && currentIdx === idx;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => {
                              setViewMode('single');
                              setCurrentIdx(idx);
                            }}
                            className={`h-9 rounded-lg font-mono text-xs font-semibold tabular-nums border transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#3B0F70] text-white border-[#3B0F70]'
                                : isAnswered
                                ? 'bg-[#F4F1FA] text-[#3B0F70] border-[#3B0F70]/35'
                                : 'bg-white text-[#5C5470] border-[#E5E0F0] hover:bg-[#FAF9FC]'
                            }`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setConfirmSubmitOpen(true)}
                      className="w-full py-2.5 px-4 rounded-lg bg-[#D4AF37] text-[#130724] font-semibold text-sm hover:bg-[#E5C454] flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      Remettre ma copie
                    </button>
                  </aside>

                  {/* Questions Content */}
                  <div className="lg:col-span-9 space-y-5">
                    {(viewMode === 'single' ? [examData.questions[currentIdx]].filter(Boolean) : examData.questions).map(
                      (q) => {
                        const qNumber = examData.questions.findIndex((item) => item.id === q.id) + 1;
                        const currentAns = answersMap[q.id] || {
                          questionId: q.id,
                          selectedOptionsJson: [],
                          textResponse: '',
                          photoAssetId: null,
                        };
                        return (
                          <div key={q.id} className="rounded-2xl bg-white border border-[#E5E0F0] p-6 space-y-5">
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <span className="text-xs font-mono text-[#5B21B6]">
                                  Question {qNumber} sur {examData.questions.length}
                                </span>
                                <h2 className="mt-1 font-display font-semibold text-lg text-[#130724] whitespace-pre-line">
                                  {q.prompt}
                                </h2>
                              </div>
                              <span className="font-mono text-xs font-semibold tabular-nums text-[#3B0F70] whitespace-nowrap shrink-0">
                                {q.points} pt{q.points > 1 ? 's' : ''}
                              </span>
                            </div>

                            {q.imageAssetId && (
                              <div className="rounded-xl overflow-hidden border border-[#E5E0F0] bg-[#FAF9FC] max-w-xl">
                                <img
                                  src={apiUrl(`/api/media/${q.imageAssetId}`)}
                                  alt={`Illustration question ${qNumber}`}
                                  referrerPolicy="no-referrer"
                                  className="max-h-72 w-auto object-contain mx-auto"
                                />
                              </div>
                            )}

                            {/* QCM Single / True False / Image QCM */}
                            {(q.type === 'qcm_single' ||
                              q.type === 'true_false' ||
                              (q.type === 'image_question' && q.optionsJson.length > 0)) && (
                              <div className="space-y-2.5">
                                {q.optionsJson.map((opt) => {
                                  const checked = currentAns.selectedOptionsJson.includes(opt.id);
                                  return (
                                    <label
                                      key={opt.id}
                                      className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                                        checked
                                          ? 'border-[#3B0F70] bg-[#F4F1FA]'
                                          : 'border-[#E5E0F0] bg-white hover:bg-[#FAF9FC]'
                                      }`}
                                    >
                                      <input
                                        type="radio"
                                        name={`q_${q.id}`}
                                        checked={checked}
                                        onChange={() =>
                                          updateAnswer(q.id, { selectedOptionsJson: [opt.id] })
                                        }
                                        className="accent-[#3B0F70] w-4 h-4"
                                      />
                                      <span className="text-sm text-[#161124]">{opt.text}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}

                            {/* QCM Multiple */}
                            {q.type === 'qcm_multiple' && (
                              <div className="space-y-2.5">
                                <p className="text-xs text-[#5C5470]">Plusieurs réponses peuvent être exactes.</p>
                                {q.optionsJson.map((opt) => {
                                  const checked = currentAns.selectedOptionsJson.includes(opt.id);
                                  return (
                                    <label
                                      key={opt.id}
                                      className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                                        checked
                                          ? 'border-[#3B0F70] bg-[#F4F1FA]'
                                          : 'border-[#E5E0F0] bg-white hover:bg-[#FAF9FC]'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => {
                                          const prevSet = new Set(currentAns.selectedOptionsJson);
                                          if (checked) prevSet.delete(opt.id);
                                          else prevSet.add(opt.id);
                                          updateAnswer(q.id, {
                                            selectedOptionsJson: Array.from(prevSet),
                                          });
                                        }}
                                        className="accent-[#3B0F70] w-4 h-4"
                                      />
                                      <span className="text-sm text-[#161124]">{opt.text}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            )}

                            {/* Short Answer */}
                            {(q.type === 'short_answer' ||
                              (q.type === 'image_question' && q.optionsJson.length === 0)) && (
                              <div>
                                <label htmlFor={`short_${q.id}`} className="block text-xs font-medium text-[#5C5470] mb-1.5">
                                  Votre réponse courte
                                </label>
                                <input
                                  id={`short_${q.id}`}
                                  type="text"
                                  value={currentAns.textResponse || ''}
                                  onChange={(e) => updateAnswer(q.id, { textResponse: e.target.value })}
                                  placeholder="Saisissez votre réponse..."
                                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#E5E0F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                                />
                              </div>
                            )}

                            {/* Long Answer / Essay */}
                            {(q.type === 'long_answer' || q.type === 'essay') && (
                              <div>
                                <label htmlFor={`long_${q.id}`} className="block text-xs font-medium text-[#5C5470] mb-1.5">
                                  Rédigez votre développement
                                </label>
                                <textarea
                                  id={`long_${q.id}`}
                                  rows={6}
                                  value={currentAns.textResponse || ''}
                                  onChange={(e) => updateAnswer(q.id, { textResponse: e.target.value })}
                                  placeholder="Rédigez votre réponse complète et structurée..."
                                  className="w-full px-3.5 py-3 rounded-lg border border-[#E5E0F0] text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#3B0F70]/30"
                                />
                              </div>
                            )}

                            {/* Student Photo Upload */}
                            {q.type === 'student_photo' && (
                              <div className="space-y-3">
                                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#3B0F70]/30 bg-[#F4F1FA] text-[#3B0F70] text-sm font-medium cursor-pointer hover:bg-[#EAE3F7]">
                                  <Camera className="w-4 h-4" />
                                  <span>
                                    {uploadingPhotoQid === q.id
                                      ? 'Envoi de la photo...'
                                      : 'Importer ou prendre en photo votre feuille'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) handleStudentPhotoUpload(q.id, file);
                                    }}
                                  />
                                </label>
                                {currentAns.photoAssetId && (
                                  <div className="rounded-xl border border-[#E5E0F0] p-2 bg-[#FAF9FC] max-w-sm">
                                    <img
                                      src={apiUrl(`/api/media/${currentAns.photoAssetId}`)}
                                      alt="Photographie de la feuille élève"
                                      referrerPolicy="no-referrer"
                                      className="max-h-56 rounded-lg object-contain mx-auto"
                                    />
                                  </div>
                                )}
                                <textarea
                                  rows={2}
                                  value={currentAns.textResponse || ''}
                                  onChange={(e) => updateAnswer(q.id, { textResponse: e.target.value })}
                                  placeholder="Commentaire optionnel sur votre schéma..."
                                  className="w-full px-3.5 py-2 rounded-lg border border-[#E5E0F0] text-sm"
                                />
                              </div>
                            )}
                          </div>
                        );
                      }
                    )}

                    {/* Single mode navigation footer */}
                    {viewMode === 'single' && (
                      <div className="flex items-center justify-between pt-2">
                        <button
                          type="button"
                          disabled={currentIdx === 0}
                          onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E5E0F0] bg-white text-sm font-medium text-[#161124] disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                          Précédent
                        </button>

                        {currentIdx < examData.questions.length - 1 ? (
                          <button
                            type="button"
                            onClick={() => setCurrentIdx((i) => Math.min(examData.questions.length - 1, i + 1))}
                            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] cursor-pointer"
                          >
                            Suivant
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmSubmitOpen(true)}
                            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#D4AF37] text-[#130724] text-sm font-semibold hover:bg-[#E5C454] cursor-pointer"
                          >
                            <Send className="w-4 h-4" />
                            Remettre ma copie
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* Final Confirmation Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-[#E5E0F0] space-y-4">
            <h3 className="font-display font-bold text-lg text-[#130724]">Confirmer la remise définitive</h3>
            <p className="text-sm text-[#5C5470]">
              Vous avez répondu à <strong>{answeredCount}</strong> question(s) sur{' '}
              <strong>{examData?.questions.length || 0}</strong>. Une fois remise, la copie ne pourra plus être modifiée.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmSubmitOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#E5E0F0] text-sm font-medium text-[#161124] cursor-pointer"
              >
                Continuer l’épreuve
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true);
                  await syncWithServer(true);
                  setSubmitting(false);
                }}
                className="px-5 py-2 rounded-lg bg-[#3B0F70] text-white text-sm font-medium hover:bg-[#5B21B6] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Envoi...' : 'Confirmer et remettre'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
