import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  answers,
  brandSettings,
  classes,
  exams,
  futureModuleConfigs,
  notifications,
  questions,
  schools,
  subjects,
  submissions,
  users,
} from './schema.ts';
import { normalizeStudentIdentity } from '../utils/examLogic.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const existingBrand = await db.select().from(brandSettings);
  if (existingBrand.length === 0) {
    await db.insert(brandSettings).values({
      platformName: 'OEM — Objectif Examens Mali',
      tagline: "L'évaluation scolaire numérique au service du Mali",
      primaryColor: '#3B0F70',
      secondaryColor: '#5B21B6',
      accentColor: '#D4AF37',
      darkColor: '#130724',
      allowStudentSelfRecovery: true,
      autosaveIntervalSeconds: 10,
    });
  }

  const existingModules = await db.select().from(futureModuleConfigs);
  if (existingModules.length === 0) {
    await db.insert(futureModuleConfigs).values([
      {
        moduleKey: 'parent_portal',
        label: 'Espace Parent',
        category: 'Famille & Suivi',
        description: 'Portail dédié aux parents pour consulter les notes, absences et bulletins en temps réel.',
        status: 'ready_architecture',
        enabledInPreview: true,
      },
      {
        moduleKey: 'attendance_tracking',
        label: 'Suivi des présences',
        category: 'Vie Scolaire',
        description: 'Appel numérique par classe avec synchronisation vers le tableau de bord administratif.',
        status: 'ready_architecture',
        enabledInPreview: false,
      },
      {
        moduleKey: 'lateness_management',
        label: 'Gestion des retards',
        category: 'Vie Scolaire',
        description: 'Enregistrement horodaté des retards et calcul automatique des cumuls mensuels.',
        status: 'ready_architecture',
        enabledInPreview: false,
      },
      {
        moduleKey: 'parent_notifications',
        label: 'Notifications aux parents',
        category: 'Communication',
        description: 'Alertes automatiques lors de la publication des résultats ou des absences.',
        status: 'ready_architecture',
        enabledInPreview: false,
      },
      {
        moduleKey: 'school_results_view',
        label: 'Consultation des résultats scolaires',
        category: 'Académique',
        description: 'Historique complet des évaluations par trimestre et par matière.',
        status: 'ready_architecture',
        enabledInPreview: true,
      },
      {
        moduleKey: 'report_cards',
        label: 'Bulletins scolaires numériques',
        category: 'Académique',
        description: 'Génération automatisée des bulletins avec coefficients officiels du Mali et signature PDF.',
        status: 'ready_architecture',
        enabledInPreview: false,
      },
      {
        moduleKey: 'homework_management',
        label: 'Gestion des devoirs',
        category: 'Pédagogie',
        description: 'Distribution de devoirs à domicile avec date limite et dépôt de photos de copies.',
        status: 'ready_architecture',
        enabledInPreview: false,
      },
      {
        moduleKey: 'parent_teacher_comm',
        label: 'Communication parents-enseignants',
        category: 'Communication',
        description: 'Messagerie encadrée entre l’équipe pédagogique et les responsables légaux.',
        status: 'ready_architecture',
        enabledInPreview: false,
      },
      {
        moduleKey: 'multi_school_network',
        label: 'Gestion multi-établissements',
        category: 'Administration',
        description: 'Pilotage centralisé pour académies d’enseignement et réseaux d’écoles privées.',
        status: 'ready_architecture',
        enabledInPreview: true,
      },
      {
        moduleKey: 'whatsapp_sms_gateway',
        label: 'Notifications WhatsApp et SMS',
        category: 'Passerelle Externe',
        description: 'Connecteurs prêts pour WhatsApp Business API et passerelle SMS locale malienne.',
        status: 'planned',
        enabledInPreview: false,
      },
      {
        moduleKey: 'android_offline_sync',
        label: 'Application Android & Mode hors ligne avancé',
        category: 'Mobilité & Résilience',
        description: 'Stockage IndexedDB étendu et synchronisation différée pour zones à faible connectivité.',
        status: 'ready_architecture',
        enabledInPreview: true,
      },
    ]);
  }

  const existingSchools = await db.select().from(schools);
  if (existingSchools.length > 0) {
    return;
  }

  const insertedSchools = await db
    .insert(schools)
    .values([
      {
        name: 'Lycée Askia Mohamed',
        code: 'LAM-BKO',
        region: 'District de Bamako',
        city: 'Bamako',
        type: 'Lycée',
        isActive: true,
        isDemo: true,
      },
      {
        name: 'Lycée Technique de Bamako',
        code: 'LTB-BKO',
        region: 'District de Bamako',
        city: 'Bamako',
        type: 'Lycée',
        isActive: true,
        isDemo: true,
      },
      {
        name: 'Lycée Mamadou Sarr',
        code: 'LMS-SEG',
        region: 'Ségou',
        city: 'Ségou',
        type: 'Lycée',
        isActive: true,
        isDemo: true,
      },
      {
        name: 'Groupe Scolaire Badalabougou',
        code: 'GSB-BKO',
        region: 'District de Bamako',
        city: 'Bamako',
        type: 'École Fondamentale',
        isActive: true,
        isDemo: true,
      },
    ])
    .returning();

  const [lam, ltb, lms, gsb] = insertedSchools;

  const insertedClasses = await db
    .insert(classes)
    .values([
      { name: 'TSE - Terminale Sciences Exactes', level: 'Terminale', schoolId: lam.id, isDemo: true },
      { name: 'TLL - Terminale Lettres & Langues', level: 'Terminale', schoolId: lam.id, isDemo: true },
      { name: '11ème Sciences', level: '11ème Année', schoolId: ltb.id, isDemo: true },
      { name: 'TSE - Terminale Sciences Exactes', level: 'Terminale', schoolId: lms.id, isDemo: true },
      { name: '9ème Année A (DEF)', level: '9ème Année', schoolId: gsb.id, isDemo: true },
    ])
    .returning();

  const [tseLam, , , , defGsb] = insertedClasses;

  const insertedSubjects = await db
    .insert(subjects)
    .values([
      { name: 'Mathématiques', code: 'MATH', defaultCoefficient: 4, isDemo: true },
      { name: 'Physique-Chimie', code: 'PC', defaultCoefficient: 3, isDemo: true },
      { name: 'Français', code: 'FR', defaultCoefficient: 3, isDemo: true },
      { name: 'Sciences de la Vie et de la Terre', code: 'SVT', defaultCoefficient: 2, isDemo: true },
      { name: 'Histoire-Géographie', code: 'HG', defaultCoefficient: 2, isDemo: true },
    ])
    .returning();

  const [mathSub, , frSub] = insertedSubjects;

  const insertedUsers = await db
    .insert(users)
    .values([
      {
        uid: 'demo-admin-uid',
        email: 'demo.admin@oem.ml',
        fullName: 'Amadou Diallo (Démo Admin)',
        role: 'admin',
        schoolId: lam.id,
        isActive: true,
        isDemo: true,
      },
      {
        uid: 'demo-teacher-uid',
        email: 'demo.enseignant@oem.ml',
        fullName: 'Fatoumata Traoré (Démo Enseignant)',
        role: 'teacher',
        schoolId: lam.id,
        isActive: true,
        isDemo: true,
      },
    ])
    .returning();

  const [, demoTeacher] = insertedUsers;

  const now = new Date();
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const sevenDaysLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const insertedExams = await db
    .insert(exams)
    .values([
      {
        shareCode: 'MATH-TSE-2026',
        title: '[DÉMO] Composition de Mathématiques — Terminale SE',
        description:
          'Évaluation officielle de démonstration couvrant les fonctions exponentielles, les nombres complexes et le raisonnement par récurrence.',
        teacherId: demoTeacher.id,
        schoolId: lam.id,
        classId: tseLam.id,
        subjectId: mathSub.id,
        coefficient: 4,
        durationMinutes: 45,
        totalPoints: 20,
        startTime: twoHoursAgo,
        endTime: sevenDaysLater,
        autoSubmitOnExpiry: true,
        status: 'published',
        resultsPublished: true,
        isDemo: true,
      },
      {
        shareCode: 'FR-DEF-2026',
        title: '[DÉMO] Épreuve de Français & Rédaction — 9ème Année (DEF)',
        description:
          'Évaluation de grammaire, compréhension de texte et expression écrite préparatoire au Diplôme d’Études Fondamentales.',
        teacherId: demoTeacher.id,
        schoolId: gsb.id,
        classId: defGsb.id,
        subjectId: frSub.id,
        coefficient: 3,
        durationMinutes: 60,
        totalPoints: 20,
        startTime: twoHoursAgo,
        endTime: sevenDaysLater,
        autoSubmitOnExpiry: true,
        status: 'published',
        resultsPublished: true,
        isDemo: true,
      },
    ])
    .returning();

  const [mathExam, frExam] = insertedExams;

  const mathQuestions = await db
    .insert(questions)
    .values([
      {
        examId: mathExam.id,
        orderIndex: 0,
        type: 'qcm_single',
        prompt: 'Quelle est la limite de (e^x - 1) / x lorsque x tend vers 0 ?',
        optionsJson: [
          { id: 'o1', text: '0', isCorrect: false },
          { id: 'o2', text: '1', isCorrect: true },
          { id: 'o3', text: '+∞', isCorrect: false },
          { id: 'o4', text: 'e', isCorrect: false },
        ],
        points: 3,
        requiresManualGrading: false,
      },
      {
        examId: mathExam.id,
        orderIndex: 1,
        type: 'qcm_multiple',
        prompt: 'Parmi ces affirmations sur les nombres complexes, lesquelles sont exactes ?',
        optionsJson: [
          { id: 'm1', text: 'i² = -1', isCorrect: true },
          { id: 'm2', text: 'Le module de 3 + 4i est égal à 5', isCorrect: true },
          { id: 'm3', text: 'Le conjugué de 2 - 3i est -2 - 3i', isCorrect: false },
          { id: 'm4', text: '|z · z̄| = |z|²', isCorrect: true },
        ],
        points: 4,
        requiresManualGrading: false,
      },
      {
        examId: mathExam.id,
        orderIndex: 2,
        type: 'true_false',
        prompt: 'Toute fonction continue et strictement monotone sur un intervalle [a, b] réalise une bijection de [a, b] sur f([a, b]).',
        optionsJson: [
          { id: 'tf1', text: 'Vrai', isCorrect: true },
          { id: 'tf2', text: 'Faux', isCorrect: false },
        ],
        points: 2,
        requiresManualGrading: false,
      },
      {
        examId: mathExam.id,
        orderIndex: 3,
        type: 'short_answer',
        prompt: 'Calculez la valeur exacte de l’intégrale définie ∫₀² 2x dx.',
        optionsJson: [],
        correctAnswerText: '4',
        points: 3,
        requiresManualGrading: false,
      },
      {
        examId: mathExam.id,
        orderIndex: 4,
        type: 'long_answer',
        prompt: 'Démontrez par récurrence que pour tout entier naturel n ≥ 1, la somme 1 + 2 + ... + n = n(n + 1) / 2.',
        optionsJson: [],
        points: 5,
        requiresManualGrading: true,
      },
      {
        examId: mathExam.id,
        orderIndex: 5,
        type: 'student_photo',
        prompt: 'Tracez le tableau de variations de f(x) = x·e^(-x) sur votre feuille et importez une photographie nette de votre brouillon.',
        optionsJson: [],
        points: 3,
        requiresManualGrading: true,
      },
    ])
    .returning();

  const frQuestions = await db
    .insert(questions)
    .values([
      {
        examId: frExam.id,
        orderIndex: 0,
        type: 'qcm_single',
        prompt: 'Dans la phrase « Les élèves que j’ai rencontrés étaient motivés », comment s’accorde le participe passé ?',
        optionsJson: [
          { id: 'f1', text: 'Invariable', isCorrect: false },
          { id: 'f2', text: 'Accordé avec « élèves » (COD placé avant)', isCorrect: true },
          { id: 'f3', text: 'Accordé avec « j’ »', isCorrect: false },
        ],
        points: 5,
        requiresManualGrading: false,
      },
      {
        examId: frExam.id,
        orderIndex: 1,
        type: 'short_answer',
        prompt: 'Quel est le nom de l’auteur malien du célèbre roman « Sous l’orage » ?',
        optionsJson: [],
        correctAnswerText: 'Seydou Badian|Seydou Badian Kouyaté',
        points: 5,
        requiresManualGrading: false,
      },
      {
        examId: frExam.id,
        orderIndex: 2,
        type: 'essay',
        prompt: 'Rédaction : Expliquez en 15 à 20 lignes comment les outils numériques peuvent renforcer la réussite scolaire au Mali.',
        optionsJson: [],
        points: 10,
        requiresManualGrading: true,
      },
    ])
    .returning();

  // Seed 2 realistic demo student copies for teachers/admins to inspect & grade immediately
  const sub1Identity = normalizeStudentIdentity({
    examId: mathExam.id,
    schoolId: lam.id,
    classId: tseLam.id,
    lastName: 'Coulibaly',
    firstName: 'Oumar',
  });

  const sub2Identity = normalizeStudentIdentity({
    examId: mathExam.id,
    schoolId: lam.id,
    classId: tseLam.id,
    lastName: 'Keita',
    firstName: 'Aïssata',
  });

  const sub3Identity = normalizeStudentIdentity({
    examId: frExam.id,
    schoolId: gsb.id,
    classId: defGsb.id,
    lastName: 'Konaté',
    firstName: 'Moussa',
  });

  const [sub1, sub2, sub3] = await db
    .insert(submissions)
    .values([
      {
        trackingCode: 'OEM-2026-841A',
        examId: mathExam.id,
        studentFirstName: 'Oumar',
        studentLastName: 'Coulibaly',
        schoolId: lam.id,
        classId: tseLam.id,
        identityFingerprint: sub1Identity,
        deviceToken: 'demo-device-1',
        status: 'graded',
        startedAt: new Date(now.getTime() - 75 * 60 * 1000),
        submittedAt: new Date(now.getTime() - 36 * 60 * 1000),
        lastSavedAt: new Date(now.getTime() - 36 * 60 * 1000),
        elapsedSeconds: 2340,
        totalScore: 17.5,
        maxScore: 20,
        teacherComment: 'Très bon raisonnement sur les complexes et la récurrence.',
        isDemo: true,
      },
      {
        trackingCode: 'OEM-2026-912B',
        examId: mathExam.id,
        studentFirstName: 'Aïssata',
        studentLastName: 'Keita',
        schoolId: lam.id,
        classId: tseLam.id,
        identityFingerprint: sub2Identity,
        deviceToken: 'demo-device-2',
        status: 'auto_graded',
        startedAt: new Date(now.getTime() - 50 * 60 * 1000),
        submittedAt: new Date(now.getTime() - 12 * 60 * 1000),
        lastSavedAt: new Date(now.getTime() - 12 * 60 * 1000),
        elapsedSeconds: 2280,
        totalScore: 9,
        maxScore: 20,
        teacherComment: null,
        isDemo: true,
      },
      {
        trackingCode: 'OEM-2026-507C',
        examId: frExam.id,
        studentFirstName: 'Moussa',
        studentLastName: 'Konaté',
        schoolId: gsb.id,
        classId: defGsb.id,
        identityFingerprint: sub3Identity,
        deviceToken: 'demo-device-3',
        status: 'graded',
        startedAt: new Date(now.getTime() - 95 * 60 * 1000),
        submittedAt: new Date(now.getTime() - 45 * 60 * 1000),
        lastSavedAt: new Date(now.getTime() - 45 * 60 * 1000),
        elapsedSeconds: 3000,
        totalScore: 16,
        maxScore: 20,
        teacherComment: 'Rédaction structurée et orthographe maîtrisée.',
        isDemo: true,
      },
    ])
    .returning();

  await db.insert(answers).values([
    {
      submissionId: sub1.id,
      questionId: mathQuestions[0].id,
      selectedOptionsJson: ['o2'],
      awardedPoints: 3,
      isAutoGraded: true,
    },
    {
      submissionId: sub1.id,
      questionId: mathQuestions[1].id,
      selectedOptionsJson: ['m1', 'm2', 'm4'],
      awardedPoints: 4,
      isAutoGraded: true,
    },
    {
      submissionId: sub1.id,
      questionId: mathQuestions[2].id,
      selectedOptionsJson: ['tf1'],
      awardedPoints: 2,
      isAutoGraded: true,
    },
    {
      submissionId: sub1.id,
      questionId: mathQuestions[3].id,
      selectedOptionsJson: [],
      textResponse: '4',
      awardedPoints: 3,
      isAutoGraded: true,
    },
    {
      submissionId: sub1.id,
      questionId: mathQuestions[4].id,
      selectedOptionsJson: [],
      textResponse:
        'Initialisation pour n=1 : 1 = 1(2)/2 = 1. Hérédité : supposons la propriété vraie au rang k, alors S(k+1) = k(k+1)/2 + (k+1) = (k+1)(k+2)/2.',
      awardedPoints: 4.5,
      isAutoGraded: false,
      feedback: 'Démonstration rigoureuse.',
    },
    {
      submissionId: sub1.id,
      questionId: mathQuestions[5].id,
      selectedOptionsJson: [],
      textResponse: 'Schéma joint sur copie annexe.',
      awardedPoints: 1,
      isAutoGraded: false,
      feedback: 'Courbe partiellement légendée.',
    },
    {
      submissionId: sub2.id,
      questionId: mathQuestions[0].id,
      selectedOptionsJson: ['o2'],
      awardedPoints: 3,
      isAutoGraded: true,
    },
    {
      submissionId: sub2.id,
      questionId: mathQuestions[1].id,
      selectedOptionsJson: ['m1', 'm2', 'm4'],
      awardedPoints: 4,
      isAutoGraded: true,
    },
    {
      submissionId: sub2.id,
      questionId: mathQuestions[2].id,
      selectedOptionsJson: ['tf1'],
      awardedPoints: 2,
      isAutoGraded: true,
    },
    {
      submissionId: sub2.id,
      questionId: mathQuestions[3].id,
      selectedOptionsJson: [],
      textResponse: '2',
      awardedPoints: 0,
      isAutoGraded: true,
    },
    {
      submissionId: sub2.id,
      questionId: mathQuestions[4].id,
      selectedOptionsJson: [],
      textResponse:
        'Pour n = 1, 1(1+1)/2 = 1. En ajoutant n+1 à n(n+1)/2, on factorise par (n+1) pour obtenir (n+1)(n+2)/2.',
      awardedPoints: null,
      isAutoGraded: false,
    },
    {
      submissionId: sub3.id,
      questionId: frQuestions[0].id,
      selectedOptionsJson: ['f2'],
      awardedPoints: 5,
      isAutoGraded: true,
    },
    {
      submissionId: sub3.id,
      questionId: frQuestions[1].id,
      selectedOptionsJson: [],
      textResponse: 'Seydou Badian',
      awardedPoints: 5,
      isAutoGraded: true,
    },
    {
      submissionId: sub3.id,
      questionId: frQuestions[2].id,
      selectedOptionsJson: [],
      textResponse:
        'Le numérique permet aux élèves de Bamako comme des régions de Ségou ou Kayes d’accéder aux mêmes sujets d’entraînement et à une correction rapide et équitable.',
      awardedPoints: 6,
      isAutoGraded: false,
    },
  ]);

  await db.insert(activityLogs).values([
    {
      actorUid: 'demo-admin-uid',
      actorName: 'Amadou Diallo (Démo Admin)',
      action: 'Initialisation de la plateforme',
      targetType: 'Système',
      targetLabel: '4 établissements et 2 examens de démonstration créés',
      isDemo: true,
    },
    {
      actorUid: 'demo-teacher-uid',
      actorName: 'Fatoumata Traoré (Démo Enseignant)',
      action: 'Publication d’examen',
      targetType: 'Examen',
      targetLabel: 'MATH-TSE-2026',
      isDemo: true,
    },
  ]);

  await db.insert(notifications).values([
    {
      title: 'Copies en attente de correction manuelle',
      message: '1 copie de Mathématiques (TSE) attend votre barème manuel pour les questions de rédaction.',
      channel: 'platform',
      audience: 'teachers',
      isRead: false,
    },
    {
      title: 'Plateforme prête pour la session 2026',
      message: 'La sauvegarde automatique toutes les 10 secondes et la vérification serveur sont actives.',
      channel: 'platform',
      audience: 'all',
      isRead: false,
    },
  ]);
}
