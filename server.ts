import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import dotenv from 'dotenv';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  activityLogs,
  answers,
  brandSettings,
  classes,
  contactRequests,
  exams,
  futureModuleConfigs,
  mediaAssets,
  notifications,
  questions,
  schools,
  subjects,
  submissions,
  users,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  AuthRequest,
  hashPassword,
  requireAuth,
  requireRole,
  signSessionToken,
  verifyPassword,
} from './src/middleware/auth.ts';
import {
  computeRemainingSeconds,
  computeSubmissionTotals,
  gradeQuestionAnswer,
  normalizeStudentIdentity,
} from './src/utils/examLogic.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

const ALLOWED_ORIGINS = new Set(
  (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
);
if (process.env.APP_URL) {
  try {
    ALLOWED_ORIGINS.add(new URL(process.env.APP_URL).origin);
  } catch {
    // Ignore invalid APP_URL format
  }
}

app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  return next();
});

app.use(express.json({ limit: '8mb' }));

// Lazy one-time seed middleware
app.use('/api', async (_req, res, next) => {
  try {
    await ensureSeeded();
    next();
  } catch (err) {
    console.error('Database initialization error:', err);
    res.status(500).json({ error: 'Erreur d’initialisation de la base de données.' });
  }
});

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

function generateTrackingCode(): string {
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  const num = crypto.randomInt(100, 999);
  return `OEM-2026-${num}${rand}`;
}

async function logActivity(params: {
  actorUid: string;
  actorName: string;
  action: string;
  targetType: string;
  targetLabel: string;
  isDemo?: boolean;
}) {
  try {
    await db.insert(activityLogs).values({
      actorUid: params.actorUid,
      actorName: params.actorName,
      action: params.action,
      targetType: params.targetType,
      targetLabel: params.targetLabel,
      isDemo: Boolean(params.isDemo),
    });
  } catch (err) {
    console.error('Activity log error:', err);
  }
}

// ============================================================================
// HEALTH & MEDIA
// ============================================================================

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'oem-platform' });
});

app.get('/api/media/:id', async (req, res) => {
  try {
    const rows = await db.select().from(mediaAssets).where(eq(mediaAssets.id, req.params.id));
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Média introuvable.' });
    }
    const asset = rows[0];
    const buffer = Buffer.from(asset.dataBase64, 'base64');
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buffer);
  } catch (err) {
    console.error('Media read error:', err);
    res.status(500).json({ error: 'Impossible de charger le média.' });
  }
});

app.post('/api/media/upload', requireAuth, async (req: AuthRequest, res) => {
  try {
    const { filename, mimeType, dataBase64 } = req.body || {};
    if (!filename || !mimeType || !dataBase64 || typeof dataBase64 !== 'string') {
      return res.status(400).json({ error: 'Fichier invalide.' });
    }
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      return res.status(400).json({ error: 'Format non supporté (PNG, JPEG, WEBP, ICO uniquement).' });
    }
    const cleaned = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    const sizeBytes = Buffer.byteLength(cleaned, 'base64');
    if (sizeBytes > 4 * 1024 * 1024) {
      return res.status(400).json({ error: 'La taille maximale autorisée est de 4 Mo.' });
    }
    const id = crypto.randomUUID();
    await db.insert(mediaAssets).values({
      id,
      filename: String(filename).slice(0, 120),
      mimeType,
      dataBase64: cleaned,
      uploadedByUid: req.authUser?.uid || null,
    });
    res.json({ id, url: `/api/media/${id}`, filename, mimeType });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Erreur lors de l’envoi du fichier.' });
  }
});

app.post('/api/public/media/upload', async (req, res) => {
  try {
    const { trackingCode, deviceToken, filename, mimeType, dataBase64 } = req.body || {};
    if (!trackingCode || !deviceToken || !mimeType || !dataBase64) {
      return res.status(400).json({ error: 'Paramètres de copie ou fichier manquants.' });
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) {
      return res.status(400).json({ error: 'Format image requis (PNG, JPEG ou WEBP).' });
    }
    const foundSubs = await db
      .select()
      .from(submissions)
      .where(and(eq(submissions.trackingCode, trackingCode), eq(submissions.deviceToken, deviceToken)));
    if (foundSubs.length === 0) {
      return res.status(403).json({ error: 'Copie non autorisée pour ce dépôt.' });
    }
    const cleaned = String(dataBase64).includes(',') ? String(dataBase64).split(',')[1] : String(dataBase64);
    if (Buffer.byteLength(cleaned, 'base64') > 4 * 1024 * 1024) {
      return res.status(400).json({ error: 'Photo trop volumineuse (max 4 Mo).' });
    }
    const id = crypto.randomUUID();
    await db.insert(mediaAssets).values({
      id,
      filename: String(filename || 'copie-eleve.jpg').slice(0, 120),
      mimeType,
      dataBase64: cleaned,
      uploadedByUid: trackingCode,
    });
    res.json({ id, url: `/api/media/${id}` });
  } catch (err) {
    console.error('Student photo upload error:', err);
    res.status(500).json({ error: 'Erreur lors de l’envoi de la photographie.' });
  }
});

// ============================================================================
// PUBLIC BRAND, OVERVIEW & CONTACT
// ============================================================================

app.get('/api/brand', async (_req, res) => {
  try {
    const rows = await db.select().from(brandSettings).limit(1);
    res.json(rows[0] || null);
  } catch (err) {
    console.error('Brand read error:', err);
    res.status(500).json({ error: 'Impossible de charger l’identité visuelle.' });
  }
});

app.get('/api/public/overview', async (_req, res) => {
  try {
    const [schoolList, classList, subjectList, examList, subList] = await Promise.all([
      db.select().from(schools).where(eq(schools.isActive, true)).orderBy(schools.name),
      db.select().from(classes).orderBy(classes.name),
      db.select().from(subjects).orderBy(subjects.name),
      db.select().from(exams).where(eq(exams.status, 'published')).orderBy(desc(exams.createdAt)),
      db.select({ id: submissions.id, status: submissions.status }).from(submissions),
    ]);

    const publicExams = examList.map((ex) => ({
      id: ex.id,
      shareCode: ex.shareCode,
      title: ex.title,
      description: ex.description,
      schoolId: ex.schoolId,
      classId: ex.classId,
      subjectId: ex.subjectId,
      coefficient: ex.coefficient,
      durationMinutes: ex.durationMinutes,
      totalPoints: ex.totalPoints,
      startTime: ex.startTime,
      endTime: ex.endTime,
      resultsPublished: ex.resultsPublished,
      isDemo: ex.isDemo,
    }));

    res.json({
      schools: schoolList,
      classes: classList,
      subjects: subjectList,
      exams: publicExams,
      stats: {
        activeSchools: schoolList.length,
        publishedExams: publicExams.length,
        totalSubmissions: subList.length,
      },
    });
  } catch (err) {
    console.error('Public overview error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement des données publiques.' });
  }
});

app.post('/api/contact', async (req, res) => {
  try {
    const { fullName, organization, email, phone, requestType, message } = req.body || {};
    if (!fullName || !organization || !email || !message) {
      return res.status(400).json({ error: 'Veuillez renseigner tous les champs obligatoires.' });
    }
    const inserted = await db
      .insert(contactRequests)
      .values({
        fullName: String(fullName).trim(),
        organization: String(organization).trim(),
        email: String(email).trim(),
        phone: String(phone || '').trim(),
        requestType: String(requestType || 'demonstration'),
        message: String(message).trim(),
      })
      .returning();

    await db.insert(notifications).values({
      title: `Nouvelle demande : ${organization}`,
      message: `${fullName} (${email}) a envoyé une demande de ${requestType || 'démonstration'}.`,
      channel: 'platform',
      audience: 'all',
    });

    res.status(201).json(inserted[0]);
  } catch (err) {
    console.error('Contact error:', err);
    res.status(500).json({ error: 'Erreur lors de l’envoi de votre demande.' });
  }
});

// ============================================================================
// AUTHENTICATION (FIREBASE + EMAIL/PASSWORD)
// ============================================================================

function sanitizeUserRow(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    fullName: u.fullName,
    role: u.role === 'admin' ? ('admin' as const) : ('teacher' as const),
    schoolId: u.schoolId,
    isActive: u.isActive,
    isDemo: false,
    createdAt: u.createdAt,
  };
}

app.get('/api/auth/bootstrap-status', async (_req, res) => {
  try {
    const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin'));
    res.json({
      hasAdmin: admins.length > 0,
      requiresSetupKey: Boolean((process.env.ADMIN_SETUP_KEY || '').trim()),
    });
  } catch (err) {
    console.error('Bootstrap status error:', err);
    res.status(500).json({ error: 'Erreur de vérification du statut administrateur.' });
  }
});

app.post('/api/auth/session', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: req.authUser });
});

app.post('/api/auth/register', async (req, res) => {
  try {
    const { fullName, email, password, schoolId } = req.body || {};
    const cleanName = String(fullName || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Veuillez renseigner votre nom complet (au moins 2 caractères).' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Adresse email invalide.' });
    }
    if (rawPassword.length < 6) {
      return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
    }

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, cleanEmail));
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Un compte existe déjà avec cette adresse email.' });
    }

    // Public registration is strictly for teachers; console admin access is managed separately.
    const role = 'teacher' as const;
    const parsedSchoolId = schoolId ? Number(schoolId) : null;
    const uid = `oem_${crypto.randomUUID()}`;
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        fullName: cleanName,
        passwordHash: hashPassword(rawPassword),
        role,
        schoolId: parsedSchoolId && Number.isFinite(parsedSchoolId) ? parsedSchoolId : null,
        isActive: true,
        isDemo: false,
      })
      .returning();

    const token = signSessionToken(created.uid, role);
    await logActivity({
      actorUid: created.uid,
      actorName: created.fullName,
      action: 'Création de compte enseignant',
      targetType: 'Utilisateur',
      targetLabel: `${created.email} (${role})`,
      isDemo: false,
    });

    res.status(201).json({
      token,
      user: sanitizeUserRow(created),
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Impossible de créer le compte.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const rawPassword = String(req.body?.password || '');

    if (!cleanEmail || !rawPassword) {
      return res.status(400).json({ error: 'Email et mot de passe requis.' });
    }

    const found = await db.select().from(users).where(eq(users.email, cleanEmail));
    if (found.length === 0 || !found[0].passwordHash || !verifyPassword(rawPassword, found[0].passwordHash)) {
      return res.status(401).json({ error: 'Identifiants incorrects.' });
    }

    const u = found[0];
    if (!u.isActive) {
      return res.status(403).json({ error: 'Ce compte a été désactivé par un administrateur.' });
    }

    const role: 'admin' | 'teacher' = u.role === 'admin' ? 'admin' : 'teacher';
    const token = signSessionToken(u.uid, role);

    res.json({
      token,
      user: sanitizeUserRow(u),
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Erreur lors de la connexion.' });
  }
});

app.post('/api/admin/bootstrap', async (req, res) => {
  try {
    const existingAdmins = await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin'));
    if (existingAdmins.length > 0) {
      return res.status(403).json({
        error: 'La console administrative est déjà initialisée. Connectez-vous avec un compte administrateur.',
      });
    }

    const expectedKey = (process.env.ADMIN_SETUP_KEY || '').trim();
    if (expectedKey) {
      const providedKey = String(req.body?.setupKey || '').trim();
      const expectedBuf = Buffer.from(expectedKey);
      const providedBuf = Buffer.from(providedKey);
      if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
        return res.status(403).json({ error: 'Clé d’initialisation administrateur invalide.' });
      }
    }

    const cleanName = String(req.body?.fullName || '').trim();
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const rawPassword = String(req.body?.password || '');

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Veuillez saisir votre nom complet.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Adresse email administrateur invalide.' });
    }
    if (rawPassword.length < 8) {
      return res.status(400).json({ error: 'Le mot de passe administrateur doit contenir au moins 8 caractères.' });
    }

    const existingUser = await db.select({ id: users.id }).from(users).where(eq(users.email, cleanEmail));
    if (existingUser.length > 0) {
      return res.status(409).json({ error: 'Un compte utilise déjà cette adresse email.' });
    }

    const uid = `adm_${crypto.randomUUID()}`;
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        fullName: cleanName,
        passwordHash: hashPassword(rawPassword),
        role: 'admin',
        schoolId: null,
        isActive: true,
        isDemo: false,
      })
      .returning();

    const token = signSessionToken(created.uid, 'admin');
    await logActivity({
      actorUid: created.uid,
      actorName: created.fullName,
      action: 'Initialisation de la console créateur',
      targetType: 'Administrateur',
      targetLabel: created.email,
      isDemo: false,
    });

    res.status(201).json({
      token,
      user: sanitizeUserRow(created),
    });
  } catch (err) {
    console.error('Admin bootstrap error:', err);
    res.status(500).json({ error: 'Impossible d’initialiser la console administrative.' });
  }
});

app.post('/api/admin/login', async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const rawPassword = String(req.body?.password || '');

    if (!cleanEmail || !rawPassword) {
      return res.status(400).json({ error: 'Email et mot de passe requis.' });
    }

    const found = await db.select().from(users).where(eq(users.email, cleanEmail));
    if (found.length === 0 || !found[0].passwordHash || !verifyPassword(rawPassword, found[0].passwordHash)) {
      return res.status(401).json({ error: 'Identifiants administrateur incorrects.' });
    }

    const u = found[0];
    if (!u.isActive) {
      return res.status(403).json({ error: 'Ce compte administrateur est suspendu.' });
    }
    if (u.role !== 'admin') {
      return res.status(403).json({
        error: 'Accès refusé : la console administrative est réservée au créateur et aux administrateurs.',
      });
    }

    const token = signSessionToken(u.uid, 'admin');
    res.json({
      token,
      user: sanitizeUserRow(u),
    });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({ error: 'Erreur lors de la connexion à la console administrative.' });
  }
});

// ============================================================================
// STUDENT EXAM FLOW (ZERO ACCOUNT)
// ============================================================================

app.get('/api/public/exams/:shareCode', async (req, res) => {
  try {
    const shareCode = req.params.shareCode.trim().toUpperCase();
    const found = await db.select().from(exams).where(eq(exams.shareCode, shareCode));
    if (found.length === 0) {
      return res.status(404).json({ error: 'Examen introuvable pour ce code.' });
    }
    const exam = found[0];
    const [examQuestions, schoolList, classList, subjectRow] = await Promise.all([
      db.select().from(questions).where(eq(questions.examId, exam.id)).orderBy(questions.orderIndex),
      db.select().from(schools).where(eq(schools.isActive, true)).orderBy(schools.name),
      db.select().from(classes).orderBy(classes.name),
      db.select().from(subjects).where(eq(subjects.id, exam.subjectId)),
    ]);

    const sanitizedQuestions = examQuestions.map((q) => ({
      id: q.id,
      orderIndex: q.orderIndex,
      type: q.type,
      prompt: q.prompt,
      imageAssetId: q.imageAssetId,
      points: q.points,
      optionsJson: (q.optionsJson || []).map((opt) => ({ id: opt.id, text: opt.text })),
    }));

    res.json({
      exam: {
        id: exam.id,
        shareCode: exam.shareCode,
        title: exam.title,
        description: exam.description,
        schoolId: exam.schoolId,
        classId: exam.classId,
        subjectId: exam.subjectId,
        subjectName: subjectRow[0]?.name || '',
        coefficient: exam.coefficient,
        durationMinutes: exam.durationMinutes,
        totalPoints: exam.totalPoints,
        startTime: exam.startTime,
        endTime: exam.endTime,
        autoSubmitOnExpiry: exam.autoSubmitOnExpiry,
        status: exam.status,
        resultsPublished: exam.resultsPublished,
        isDemo: exam.isDemo,
      },
      questions: sanitizedQuestions,
      schools: schoolList,
      classes: classList,
      serverNowMs: Date.now(),
    });
  } catch (err) {
    console.error('Public exam fetch error:', err);
    res.status(500).json({ error: 'Impossible de charger l’épreuve.' });
  }
});

app.post('/api/public/exams/:shareCode/start', async (req, res) => {
  try {
    const shareCode = req.params.shareCode.trim().toUpperCase();
    const { firstName, lastName, schoolId, classId, deviceToken, recoveryTrackingCode } = req.body || {};

    const foundExams = await db.select().from(exams).where(eq(exams.shareCode, shareCode));
    if (foundExams.length === 0) {
      return res.status(404).json({ error: 'Examen introuvable.' });
    }
    const exam = foundExams[0];
    const nowMs = Date.now();

    if (exam.status !== 'published') {
      return res.status(403).json({ error: 'Cet examen n’est pas ouvert à la participation.' });
    }
    if (nowMs < new Date(exam.startTime).getTime()) {
      return res.status(403).json({ error: 'L’examen n’a pas encore commencé.' });
    }
    if (nowMs > new Date(exam.endTime).getTime()) {
      return res.status(403).json({ error: 'L’heure de clôture de cet examen est dépassée.' });
    }

    // Recovery by explicit tracking code
    if (recoveryTrackingCode && typeof recoveryTrackingCode === 'string') {
      const existingByCode = await db
        .select()
        .from(submissions)
        .where(and(eq(submissions.trackingCode, recoveryTrackingCode.trim()), eq(submissions.examId, exam.id)));

      if (existingByCode.length === 0) {
        return res.status(404).json({ error: 'Aucune copie active trouvée pour ce code de suivi.' });
      }
      const sub = existingByCode[0];
      if (sub.status !== 'in_progress') {
        return res.status(409).json({
          error: 'Cette copie a déjà été remise définitivement.',
          trackingCode: sub.trackingCode,
        });
      }
      const nextDeviceToken = String(deviceToken || sub.deviceToken);
      await db
        .update(submissions)
        .set({ deviceToken: nextDeviceToken })
        .where(eq(submissions.id, sub.id));

      const existingAnswers = await db.select().from(answers).where(eq(answers.submissionId, sub.id));
      const remainingSeconds = computeRemainingSeconds({
        startedAtMs: new Date(sub.startedAt).getTime(),
        durationMinutes: exam.durationMinutes,
        examEndTimeMs: new Date(exam.endTime).getTime(),
        nowMs,
      });
      return res.json({
        restored: true,
        submission: { ...sub, deviceToken: nextDeviceToken },
        answers: existingAnswers,
        remainingSeconds,
        serverNowMs: nowMs,
      });
    }

    if (!firstName || !lastName || !schoolId || !classId || !deviceToken) {
      return res.status(400).json({ error: 'Veuillez renseigner votre nom, prénom, classe et établissement.' });
    }

    const parsedSchoolId = Number(schoolId);
    const parsedClassId = Number(classId);
    const identityFingerprint = normalizeStudentIdentity({
      examId: exam.id,
      schoolId: parsedSchoolId,
      classId: parsedClassId,
      lastName: String(lastName),
      firstName: String(firstName),
    });

    const existingSubs = await db
      .select()
      .from(submissions)
      .where(and(eq(submissions.examId, exam.id), eq(submissions.identityFingerprint, identityFingerprint)));

    if (existingSubs.length > 0) {
      const existing = existingSubs[0];
      if (existing.status !== 'in_progress') {
        return res.status(409).json({
          error: `Une copie a déjà été remise pour ${existing.studentFirstName} ${existing.studentLastName} (suivi : ${existing.trackingCode}).`,
        });
      }
      // Resume active copy
      await db
        .update(submissions)
        .set({ deviceToken: String(deviceToken) })
        .where(eq(submissions.id, existing.id));

      const existingAnswers = await db.select().from(answers).where(eq(answers.submissionId, existing.id));
      const remainingSeconds = computeRemainingSeconds({
        startedAtMs: new Date(existing.startedAt).getTime(),
        durationMinutes: exam.durationMinutes,
        examEndTimeMs: new Date(exam.endTime).getTime(),
        nowMs,
      });
      return res.json({
        restored: true,
        submission: { ...existing, deviceToken: String(deviceToken) },
        answers: existingAnswers,
        remainingSeconds,
        serverNowMs: nowMs,
      });
    }

    const trackingCode = generateTrackingCode();
    const inserted = await db
      .insert(submissions)
      .values({
        trackingCode,
        examId: exam.id,
        studentFirstName: String(firstName).trim(),
        studentLastName: String(lastName).trim(),
        schoolId: parsedSchoolId,
        classId: parsedClassId,
        identityFingerprint,
        deviceToken: String(deviceToken),
        status: 'in_progress',
        startedAt: new Date(nowMs),
        lastSavedAt: new Date(nowMs),
        maxScore: exam.totalPoints,
        isDemo: exam.isDemo,
      })
      .returning();

    const remainingSeconds = computeRemainingSeconds({
      startedAtMs: nowMs,
      durationMinutes: exam.durationMinutes,
      examEndTimeMs: new Date(exam.endTime).getTime(),
      nowMs,
    });

    res.status(201).json({
      restored: false,
      submission: inserted[0],
      answers: [],
      remainingSeconds,
      serverNowMs: nowMs,
    });
  } catch (err) {
    console.error('Start exam error:', err);
    res.status(500).json({ error: 'Impossible de démarrer l’examen.' });
  }
});

async function persistAnswersAndOptionallySubmit(params: {
  trackingCode: string;
  deviceToken: string;
  incomingAnswers: Array<{
    questionId: number;
    selectedOptionsJson?: string[];
    textResponse?: string | null;
    photoAssetId?: string | null;
  }>;
  elapsedSeconds?: number;
  forceSubmit?: boolean;
}) {
  const subs = await db.select().from(submissions).where(eq(submissions.trackingCode, params.trackingCode));
  if (subs.length === 0) {
    return { status: 404, error: 'Copie introuvable.' };
  }
  const sub = subs[0];
  if (sub.deviceToken !== params.deviceToken) {
    return { status: 403, error: 'Session de copie invalide pour cet appareil.' };
  }
  if (sub.status !== 'in_progress') {
    return { status: 409, error: 'Cette copie a déjà été remise.' };
  }

  const foundExams = await db.select().from(exams).where(eq(exams.id, sub.examId));
  if (foundExams.length === 0) {
    return { status: 404, error: 'Examen associé introuvable.' };
  }
  const exam = foundExams[0];
  const nowMs = Date.now();
  const remainingSeconds = computeRemainingSeconds({
    startedAtMs: new Date(sub.startedAt).getTime(),
    durationMinutes: exam.durationMinutes,
    examEndTimeMs: new Date(exam.endTime).getTime(),
    nowMs,
  });

  const examQuestions = await db.select().from(questions).where(eq(questions.examId, exam.id));
  const validQuestionIds = new Set(examQuestions.map((q) => q.id));

  // Upsert answers
  if (Array.isArray(params.incomingAnswers)) {
    const existingAnswers = await db.select().from(answers).where(eq(answers.submissionId, sub.id));
    const existingByQid = new Map(existingAnswers.map((a) => [a.questionId, a]));

    for (const item of params.incomingAnswers) {
      if (!validQuestionIds.has(item.questionId)) continue;
      const existing = existingByQid.get(item.questionId);
      const selected = Array.isArray(item.selectedOptionsJson) ? item.selectedOptionsJson : [];
      const textResp = item.textResponse ?? null;
      const photoId = item.photoAssetId ?? null;

      if (existing) {
        await db
          .update(answers)
          .set({
            selectedOptionsJson: selected,
            textResponse: textResp,
            photoAssetId: photoId,
            updatedAt: new Date(nowMs),
          })
          .where(eq(answers.id, existing.id));
      } else {
        await db.insert(answers).values({
          submissionId: sub.id,
          questionId: item.questionId,
          selectedOptionsJson: selected,
          textResponse: textResp,
          photoAssetId: photoId,
          updatedAt: new Date(nowMs),
        });
      }
    }
  }

  const shouldFinalize = Boolean(params.forceSubmit) || (remainingSeconds === 0 && exam.autoSubmitOnExpiry);

  if (!shouldFinalize) {
    await db
      .update(submissions)
      .set({
        lastSavedAt: new Date(nowMs),
        elapsedSeconds: Number(params.elapsedSeconds || sub.elapsedSeconds || 0),
      })
      .where(eq(submissions.id, sub.id));

    return {
      status: 200,
      payload: {
        autoSubmitted: false,
        savedAt: new Date(nowMs).toISOString(),
        remainingSeconds,
        serverNowMs: nowMs,
      },
    };
  }

  // Finalize & Auto-grade on server
  const allSavedAnswers = await db.select().from(answers).where(eq(answers.submissionId, sub.id));
  const answerByQid = new Map(allSavedAnswers.map((a) => [a.questionId, a]));

  const gradeResults = examQuestions.map((q) => {
    const ans = answerByQid.get(q.id);
    return gradeQuestionAnswer(
      q,
      ans
        ? {
            questionId: q.id,
            selectedOptionsJson: ans.selectedOptionsJson || [],
            textResponse: ans.textResponse,
            photoAssetId: ans.photoAssetId,
          }
        : undefined
    );
  });

  for (const resItem of gradeResults) {
    const ans = answerByQid.get(resItem.questionId);
    if (ans) {
      await db
        .update(answers)
        .set({
          awardedPoints: resItem.awardedPoints,
          isAutoGraded: resItem.isAutoGraded,
        })
        .where(eq(answers.id, ans.id));
    }
  }

  const totals = computeSubmissionTotals(examQuestions, gradeResults);
  const nextStatus = totals.hasPendingManual ? 'auto_graded' : 'graded';
  const elapsed = Math.max(
    Number(params.elapsedSeconds || 0),
    Math.floor((nowMs - new Date(sub.startedAt).getTime()) / 1000)
  );

  const updatedSub = await db
    .update(submissions)
    .set({
      status: nextStatus,
      submittedAt: new Date(nowMs),
      lastSavedAt: new Date(nowMs),
      elapsedSeconds: elapsed,
      totalScore: totals.autoScore,
      maxScore: totals.maxScore,
    })
    .where(eq(submissions.id, sub.id))
    .returning();

  return {
    status: 200,
    payload: {
      autoSubmitted: !params.forceSubmit,
      confirmed: true,
      submission: updatedSub[0],
      resultsPublished: exam.resultsPublished,
      hasPendingManual: totals.hasPendingManual,
      serverNowMs: nowMs,
    },
  };
}

app.put('/api/public/submissions/:trackingCode/autosave', async (req, res) => {
  try {
    const { deviceToken, answers: incomingAnswers, elapsedSeconds } = req.body || {};
    const result = await persistAnswersAndOptionallySubmit({
      trackingCode: req.params.trackingCode,
      deviceToken: String(deviceToken || ''),
      incomingAnswers: incomingAnswers || [],
      elapsedSeconds,
      forceSubmit: false,
    });
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result.payload);
  } catch (err) {
    console.error('Autosave error:', err);
    res.status(500).json({ error: 'Erreur lors de la sauvegarde automatique.' });
  }
});

app.post('/api/public/submissions/:trackingCode/submit', async (req, res) => {
  try {
    const { deviceToken, answers: incomingAnswers, elapsedSeconds } = req.body || {};
    const result = await persistAnswersAndOptionallySubmit({
      trackingCode: req.params.trackingCode,
      deviceToken: String(deviceToken || ''),
      incomingAnswers: incomingAnswers || [],
      elapsedSeconds,
      forceSubmit: true,
    });
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    res.json(result.payload);
  } catch (err) {
    console.error('Submit error:', err);
    res.status(500).json({ error: 'Erreur lors de la remise définitive de la copie.' });
  }
});

app.get('/api/public/results/:trackingCode', async (req, res) => {
  try {
    const trackingCode = req.params.trackingCode.trim().toUpperCase();
    const foundSubs = await db.select().from(submissions).where(eq(submissions.trackingCode, trackingCode));
    if (foundSubs.length === 0) {
      return res.status(404).json({ error: 'Aucune copie trouvée pour ce code de suivi.' });
    }
    const sub = foundSubs[0];
    const [examRow, schoolRow, classRow] = await Promise.all([
      db.select().from(exams).where(eq(exams.id, sub.examId)),
      db.select().from(schools).where(eq(schools.id, sub.schoolId)),
      db.select().from(classes).where(eq(classes.id, sub.classId)),
    ]);

    const exam = examRow[0];
    if (!exam) {
      return res.status(404).json({ error: 'Examen introuvable.' });
    }

    const subjectRow = await db.select().from(subjects).where(eq(subjects.id, exam.subjectId));

    if (!exam.resultsPublished) {
      return res.json({
        published: false,
        trackingCode: sub.trackingCode,
        studentName: `${sub.studentFirstName} ${sub.studentLastName}`,
        schoolName: schoolRow[0]?.name || '',
        className: classRow[0]?.name || '',
        examTitle: exam.title,
        subjectName: subjectRow[0]?.name || '',
        status: sub.status,
        submittedAt: sub.submittedAt,
        elapsedSeconds: sub.elapsedSeconds,
      });
    }

    const [examQuestions, subAnswers] = await Promise.all([
      db.select().from(questions).where(eq(questions.examId, exam.id)).orderBy(questions.orderIndex),
      db.select().from(answers).where(eq(answers.submissionId, sub.id)),
    ]);

    const ansByQid = new Map(subAnswers.map((a) => [a.questionId, a]));
    const breakdown = examQuestions.map((q) => {
      const a = ansByQid.get(q.id);
      return {
        questionId: q.id,
        prompt: q.prompt,
        type: q.type,
        maxPoints: q.points,
        awardedPoints: a?.awardedPoints ?? null,
        feedback: a?.feedback ?? null,
        textResponse: a?.textResponse ?? null,
      };
    });

    res.json({
      published: true,
      trackingCode: sub.trackingCode,
      studentName: `${sub.studentFirstName} ${sub.studentLastName}`,
      schoolName: schoolRow[0]?.name || '',
      className: classRow[0]?.name || '',
      examTitle: exam.title,
      subjectName: subjectRow[0]?.name || '',
      coefficient: exam.coefficient,
      status: sub.status,
      startedAt: sub.startedAt,
      submittedAt: sub.submittedAt,
      elapsedSeconds: sub.elapsedSeconds,
      totalScore: sub.totalScore,
      maxScore: sub.maxScore,
      teacherComment: sub.teacherComment,
      breakdown,
    });
  } catch (err) {
    console.error('Result lookup error:', err);
    res.status(500).json({ error: 'Erreur lors de la consultation des résultats.' });
  }
});

// ============================================================================
// TEACHER ENDPOINTS
// ============================================================================

app.get('/api/teacher/reference', requireAuth, async (_req, res) => {
  try {
    const [schoolList, classList, subjectList] = await Promise.all([
      db.select().from(schools).where(eq(schools.isActive, true)).orderBy(schools.name),
      db.select().from(classes).orderBy(classes.name),
      db.select().from(subjects).orderBy(subjects.name),
    ]);
    res.json({ schools: schoolList, classes: classList, subjects: subjectList });
  } catch (err) {
    console.error('Teacher reference error:', err);
    res.status(500).json({ error: 'Impossible de charger les référentiels.' });
  }
});

app.get('/api/teacher/exams', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const examList =
      user.role === 'admin'
        ? await db.select().from(exams).orderBy(desc(exams.createdAt))
        : await db.select().from(exams).where(eq(exams.teacherId, user.id)).orderBy(desc(exams.createdAt));

    const [allSchools, allClasses, allSubjects, allSubs, allQuestions] = await Promise.all([
      db.select().from(schools),
      db.select().from(classes),
      db.select().from(subjects),
      db.select().from(submissions),
      db.select().from(questions),
    ]);

    const schoolMap = new Map(allSchools.map((s) => [s.id, s.name]));
    const classMap = new Map(allClasses.map((c) => [c.id, c.name]));
    const subjectMap = new Map(allSubjects.map((s) => [s.id, s.name]));

    const enriched = examList.map((ex) => {
      const exSubs = allSubs.filter((s) => s.examId === ex.id);
      const exQuestions = allQuestions.filter((q) => q.examId === ex.id);
      const finished = exSubs.filter((s) => s.status !== 'in_progress');
      const graded = exSubs.filter((s) => s.status === 'graded' && s.totalScore !== null);
      const avg =
        graded.length > 0
          ? Math.round((graded.reduce((acc, s) => acc + Number(s.totalScore || 0), 0) / graded.length) * 100) / 100
          : null;
      return {
        ...ex,
        schoolName: schoolMap.get(ex.schoolId) || '',
        className: classMap.get(ex.classId) || '',
        subjectName: subjectMap.get(ex.subjectId) || '',
        questionCount: exQuestions.length,
        submissionCount: exSubs.length,
        pendingManualCount: exSubs.filter((s) => s.status === 'auto_graded').length,
        finishedCount: finished.length,
        averageScore: avg,
      };
    });

    res.json(enriched);
  } catch (err) {
    console.error('Teacher exams list error:', err);
    res.status(500).json({ error: 'Erreur lors de la récupération des examens.' });
  }
});

app.get('/api/teacher/exams/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const found = await db.select().from(exams).where(eq(exams.id, id));
    if (found.length === 0) return res.status(404).json({ error: 'Examen introuvable.' });
    const exam = found[0];
    if (req.authUser!.role !== 'admin' && exam.teacherId !== req.authUser!.id) {
      return res.status(403).json({ error: 'Accès refusé à cet examen.' });
    }
    const qs = await db.select().from(questions).where(eq(questions.examId, exam.id)).orderBy(questions.orderIndex);
    res.json({ exam, questions: qs });
  } catch (err) {
    console.error('Teacher exam detail error:', err);
    res.status(500).json({ error: 'Impossible de charger cet examen.' });
  }
});

app.post('/api/teacher/exams', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const {
      title,
      description,
      schoolId,
      classId,
      subjectId,
      coefficient,
      durationMinutes,
      startTime,
      endTime,
      autoSubmitOnExpiry,
      status,
      questions: incomingQuestions,
    } = req.body || {};

    if (!title || !schoolId || !classId || !subjectId || !startTime || !endTime) {
      return res.status(400).json({ error: 'Champs obligatoires manquants pour créer l’examen.' });
    }

    const qList = Array.isArray(incomingQuestions) ? incomingQuestions : [];
    if (qList.length === 0) {
      return res.status(400).json({ error: 'Ajoutez au moins une question à l’examen.' });
    }

    const totalPoints = qList.reduce((sum, q) => sum + Number(q.points || 0), 0);
    const shareCode = `OEM-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const [created] = await db
      .insert(exams)
      .values({
        shareCode,
        title: String(title).trim(),
        description: String(description || '').trim(),
        teacherId: user.id,
        schoolId: Number(schoolId),
        classId: Number(classId),
        subjectId: Number(subjectId),
        coefficient: Number(coefficient || 2),
        durationMinutes: Number(durationMinutes || 60),
        totalPoints: Math.round(totalPoints * 100) / 100,
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        autoSubmitOnExpiry: autoSubmitOnExpiry !== false,
        status: status === 'draft' ? 'draft' : 'published',
        resultsPublished: false,
        isDemo: user.isDemo,
      })
      .returning();

    const toInsert = qList.map((q, idx) => ({
      examId: created.id,
      orderIndex: idx,
      type: String(q.type || 'qcm_single'),
      prompt: String(q.prompt || '').trim(),
      imageAssetId: q.imageAssetId || null,
      optionsJson: Array.isArray(q.optionsJson) ? q.optionsJson : [],
      correctAnswerText: q.correctAnswerText ? String(q.correctAnswerText) : null,
      points: Number(q.points || 2),
      requiresManualGrading:
        Boolean(q.requiresManualGrading) ||
        ['long_answer', 'essay', 'student_photo'].includes(String(q.type)),
    }));

    await db.insert(questions).values(toInsert);

    await logActivity({
      actorUid: user.uid,
      actorName: user.fullName,
      action: 'Création d’examen',
      targetType: 'Examen',
      targetLabel: `${created.title} (${created.shareCode})`,
      isDemo: user.isDemo,
    });

    res.status(201).json(created);
  } catch (err) {
    console.error('Create exam error:', err);
    res.status(500).json({ error: 'Erreur lors de la création de l’examen.' });
  }
});

app.put('/api/teacher/exams/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const found = await db.select().from(exams).where(eq(exams.id, id));
    if (found.length === 0) return res.status(404).json({ error: 'Examen introuvable.' });
    const existing = found[0];
    if (req.authUser!.role !== 'admin' && existing.teacherId !== req.authUser!.id) {
      return res.status(403).json({ error: 'Accès refusé.' });
    }

    const {
      title,
      description,
      schoolId,
      classId,
      subjectId,
      coefficient,
      durationMinutes,
      startTime,
      endTime,
      autoSubmitOnExpiry,
      status,
      questions: incomingQuestions,
    } = req.body || {};

    const qList = Array.isArray(incomingQuestions) ? incomingQuestions : [];
    const totalPoints =
      qList.length > 0
        ? qList.reduce((sum, q) => sum + Number(q.points || 0), 0)
        : existing.totalPoints;

    const [updated] = await db
      .update(exams)
      .set({
        title: title ? String(title).trim() : existing.title,
        description: description !== undefined ? String(description).trim() : existing.description,
        schoolId: schoolId ? Number(schoolId) : existing.schoolId,
        classId: classId ? Number(classId) : existing.classId,
        subjectId: subjectId ? Number(subjectId) : existing.subjectId,
        coefficient: coefficient ? Number(coefficient) : existing.coefficient,
        durationMinutes: durationMinutes ? Number(durationMinutes) : existing.durationMinutes,
        totalPoints: Math.round(totalPoints * 100) / 100,
        startTime: startTime ? new Date(startTime) : existing.startTime,
        endTime: endTime ? new Date(endTime) : existing.endTime,
        autoSubmitOnExpiry: autoSubmitOnExpiry !== undefined ? Boolean(autoSubmitOnExpiry) : existing.autoSubmitOnExpiry,
        status: status || existing.status,
      })
      .where(eq(exams.id, id))
      .returning();

    if (qList.length > 0) {
      await db.delete(questions).where(eq(questions.examId, id));
      await db.insert(questions).values(
        qList.map((q, idx) => ({
          examId: id,
          orderIndex: idx,
          type: String(q.type || 'qcm_single'),
          prompt: String(q.prompt || '').trim(),
          imageAssetId: q.imageAssetId || null,
          optionsJson: Array.isArray(q.optionsJson) ? q.optionsJson : [],
          correctAnswerText: q.correctAnswerText ? String(q.correctAnswerText) : null,
          points: Number(q.points || 2),
          requiresManualGrading:
            Boolean(q.requiresManualGrading) ||
            ['long_answer', 'essay', 'student_photo'].includes(String(q.type)),
        }))
      );
    }

    await logActivity({
      actorUid: req.authUser!.uid,
      actorName: req.authUser!.fullName,
      action: 'Modification d’examen',
      targetType: 'Examen',
      targetLabel: updated.title,
      isDemo: req.authUser!.isDemo,
    });

    res.json(updated);
  } catch (err) {
    console.error('Update exam error:', err);
    res.status(500).json({ error: 'Erreur lors de la modification.' });
  }
});

app.delete('/api/teacher/exams/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const found = await db.select().from(exams).where(eq(exams.id, id));
    if (found.length === 0) return res.status(404).json({ error: 'Examen introuvable.' });
    if (req.authUser!.role !== 'admin' && found[0].teacherId !== req.authUser!.id) {
      return res.status(403).json({ error: 'Accès refusé.' });
    }
    await db.delete(exams).where(eq(exams.id, id));
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete exam error:', err);
    res.status(500).json({ error: 'Erreur lors de la suppression.' });
  }
});

app.post('/api/teacher/exams/:id/toggle-results', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const found = await db.select().from(exams).where(eq(exams.id, id));
    if (found.length === 0) return res.status(404).json({ error: 'Examen introuvable.' });
    const exam = found[0];
    if (req.authUser!.role !== 'admin' && exam.teacherId !== req.authUser!.id) {
      return res.status(403).json({ error: 'Accès refusé.' });
    }
    const nextVal = !exam.resultsPublished;
    const [updated] = await db
      .update(exams)
      .set({ resultsPublished: nextVal })
      .where(eq(exams.id, id))
      .returning();

    await logActivity({
      actorUid: req.authUser!.uid,
      actorName: req.authUser!.fullName,
      action: nextVal ? 'Publication des résultats' : 'Masquage des résultats',
      targetType: 'Examen',
      targetLabel: exam.title,
      isDemo: req.authUser!.isDemo,
    });

    res.json(updated);
  } catch (err) {
    console.error('Toggle results error:', err);
    res.status(500).json({ error: 'Impossible de modifier la publication.' });
  }
});

app.get('/api/teacher/exams/:id/submissions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const found = await db.select().from(exams).where(eq(exams.id, id));
    if (found.length === 0) return res.status(404).json({ error: 'Examen introuvable.' });
    const exam = found[0];
    if (req.authUser!.role !== 'admin' && exam.teacherId !== req.authUser!.id) {
      return res.status(403).json({ error: 'Accès refusé.' });
    }

    const [examQuestions, subList, allSchools, allClasses, subjectRow] = await Promise.all([
      db.select().from(questions).where(eq(questions.examId, id)).orderBy(questions.orderIndex),
      db.select().from(submissions).where(eq(submissions.examId, id)).orderBy(desc(submissions.startedAt)),
      db.select().from(schools),
      db.select().from(classes),
      db.select().from(subjects).where(eq(subjects.id, exam.subjectId)),
    ]);

    const subIds = subList.map((s) => s.id);
    const allAnswers =
      subIds.length > 0 ? await db.select().from(answers).where(inArray(answers.submissionId, subIds)) : [];

    const schoolMap = new Map(allSchools.map((s) => [s.id, s.name]));
    const classMap = new Map(allClasses.map((c) => [c.id, c.name]));

    const enrichedSubmissions = subList.map((sub) => ({
      ...sub,
      schoolName: schoolMap.get(sub.schoolId) || '',
      className: classMap.get(sub.classId) || '',
      answers: allAnswers.filter((a) => a.submissionId === sub.id),
    }));

    // Analytics: average & hardest questions
    const gradedSubs = subList.filter((s) => s.status !== 'in_progress' && s.totalScore !== null);
    const scores = gradedSubs.map((s) => Number(s.totalScore || 0));
    const averageScore =
      scores.length > 0 ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) / 100 : null;
    const passCount = gradedSubs.filter((s) => Number(s.totalScore || 0) >= Number(s.maxScore || 20) / 2).length;

    const questionStats = examQuestions.map((q) => {
      const qAnswers = allAnswers.filter((a) => a.questionId === q.id && a.awardedPoints !== null);
      const avgPts =
        qAnswers.length > 0
          ? qAnswers.reduce((acc, a) => acc + Number(a.awardedPoints || 0), 0) / qAnswers.length
          : null;
      const successRate = avgPts !== null && q.points > 0 ? Math.round((avgPts / q.points) * 100) : null;
      return {
        questionId: q.id,
        prompt: q.prompt,
        points: q.points,
        averagePoints: avgPts !== null ? Math.round(avgPts * 100) / 100 : null,
        successRate,
      };
    });

    res.json({
      exam: {
        ...exam,
        schoolName: schoolMap.get(exam.schoolId) || '',
        className: classMap.get(exam.classId) || '',
        subjectName: subjectRow[0]?.name || '',
      },
      questions: examQuestions,
      submissions: enrichedSubmissions,
      analytics: {
        totalSubmissions: subList.length,
        gradedCount: gradedSubs.length,
        averageScore,
        highestScore: scores.length > 0 ? Math.max(...scores) : null,
        lowestScore: scores.length > 0 ? Math.min(...scores) : null,
        passRate: gradedSubs.length > 0 ? Math.round((passCount / gradedSubs.length) * 100) : null,
        questionStats,
      },
    });
  } catch (err) {
    console.error('Submissions fetch error:', err);
    res.status(500).json({ error: 'Erreur lors de la récupération des copies.' });
  }
});

app.post('/api/teacher/submissions/:id/grade', requireAuth, async (req: AuthRequest, res) => {
  try {
    const submissionId = Number(req.params.id);
    const foundSubs = await db.select().from(submissions).where(eq(submissions.id, submissionId));
    if (foundSubs.length === 0) return res.status(404).json({ error: 'Copie introuvable.' });
    const sub = foundSubs[0];

    const foundExams = await db.select().from(exams).where(eq(exams.id, sub.examId));
    if (foundExams.length === 0) return res.status(404).json({ error: 'Examen introuvable.' });
    const exam = foundExams[0];

    if (req.authUser!.role !== 'admin' && exam.teacherId !== req.authUser!.id) {
      return res.status(403).json({ error: 'Accès refusé.' });
    }

    const { grades, teacherComment } = req.body || {};
    const gradeList: Array<{ questionId: number; awardedPoints: number; feedback?: string }> = Array.isArray(grades)
      ? grades
      : [];

    const examQuestions = await db.select().from(questions).where(eq(questions.examId, exam.id));
    const qMaxMap = new Map(examQuestions.map((q) => [q.id, q.points]));
    const existingAnswers = await db.select().from(answers).where(eq(answers.submissionId, submissionId));
    const ansMap = new Map(existingAnswers.map((a) => [a.questionId, a]));

    for (const g of gradeList) {
      const maxPts = qMaxMap.get(g.questionId);
      if (maxPts === undefined) continue;
      const clampedPts = Math.max(0, Math.min(maxPts, Number(g.awardedPoints || 0)));
      const existingAns = ansMap.get(g.questionId);
      if (existingAns) {
        await db
          .update(answers)
          .set({
            awardedPoints: clampedPts,
            feedback: g.feedback ?? existingAns.feedback,
            updatedAt: new Date(),
          })
          .where(eq(answers.id, existingAns.id));
      } else {
        await db.insert(answers).values({
          submissionId,
          questionId: g.questionId,
          selectedOptionsJson: [],
          awardedPoints: clampedPts,
          isAutoGraded: false,
          feedback: g.feedback ?? null,
        });
      }
    }

    const updatedAnswers = await db.select().from(answers).where(eq(answers.submissionId, submissionId));
    const totalScore =
      Math.round(updatedAnswers.reduce((acc, a) => acc + Number(a.awardedPoints || 0), 0) * 100) / 100;

    const [updatedSub] = await db
      .update(submissions)
      .set({
        totalScore,
        teacherComment: teacherComment !== undefined ? String(teacherComment) : sub.teacherComment,
        status: 'graded',
      })
      .where(eq(submissions.id, submissionId))
      .returning();

    await logActivity({
      actorUid: req.authUser!.uid,
      actorName: req.authUser!.fullName,
      action: 'Correction manuelle de copie',
      targetType: 'Copie',
      targetLabel: `${sub.studentFirstName} ${sub.studentLastName} (${sub.trackingCode}) · ${totalScore}/${sub.maxScore}`,
      isDemo: req.authUser!.isDemo,
    });

    res.json({ submission: updatedSub, answers: updatedAnswers });
  } catch (err) {
    console.error('Manual grade error:', err);
    res.status(500).json({ error: 'Erreur lors de l’enregistrement de la correction.' });
  }
});

// ============================================================================
// ADMIN GENERAL ENDPOINTS
// ============================================================================

app.get('/api/admin/overview', requireAuth, requireRole('admin'), async (_req, res) => {
  try {
    const [
      schoolList,
      classList,
      subjectList,
      userList,
      examList,
      subList,
      logList,
      notifList,
      contactList,
      moduleList,
      brandRows,
    ] = await Promise.all([
      db.select().from(schools).orderBy(schools.name),
      db.select().from(classes).orderBy(classes.name),
      db.select().from(subjects).orderBy(subjects.name),
      db.select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        schoolId: users.schoolId,
        isActive: users.isActive,
        isDemo: users.isDemo,
        createdAt: users.createdAt,
      }).from(users).orderBy(desc(users.createdAt)),
      db.select().from(exams).orderBy(desc(exams.createdAt)),
      db.select().from(submissions).orderBy(desc(submissions.startedAt)),
      db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(40),
      db.select().from(notifications).orderBy(desc(notifications.createdAt)),
      db.select().from(contactRequests).orderBy(desc(contactRequests.createdAt)),
      db.select().from(futureModuleConfigs).orderBy(futureModuleConfigs.id),
      db.select().from(brandSettings).limit(1),
    ]);

    res.json({
      schools: schoolList,
      classes: classList,
      subjects: subjectList,
      users: userList,
      exams: examList,
      submissions: subList,
      activityLogs: logList,
      notifications: notifList,
      contactRequests: contactList,
      futureModules: moduleList,
      brand: brandRows[0] || null,
    });
  } catch (err) {
    console.error('Admin overview error:', err);
    res.status(500).json({ error: 'Erreur lors du chargement du tableau de bord administrateur.' });
  }
});

app.put('/api/admin/brand', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const current = await db.select().from(brandSettings).limit(1);
    const {
      platformName,
      tagline,
      primaryColor,
      secondaryColor,
      accentColor,
      darkColor,
      logoMainAssetId,
      logoDarkAssetId,
      logoLightAssetId,
      faviconAssetId,
      allowStudentSelfRecovery,
      autosaveIntervalSeconds,
    } = req.body || {};

    if (current.length === 0) {
      const [inserted] = await db
        .insert(brandSettings)
        .values({
          platformName: platformName || 'OEM — Objectif Examens Mali',
          tagline: tagline || "L'évaluation scolaire numérique au service du Mali",
          primaryColor: primaryColor || '#3B0F70',
          secondaryColor: secondaryColor || '#5B21B6',
          accentColor: accentColor || '#D4AF37',
          darkColor: darkColor || '#130724',
          logoMainAssetId: logoMainAssetId ?? null,
          logoDarkAssetId: logoDarkAssetId ?? null,
          logoLightAssetId: logoLightAssetId ?? null,
          faviconAssetId: faviconAssetId ?? null,
          allowStudentSelfRecovery: allowStudentSelfRecovery !== false,
          autosaveIntervalSeconds: Number(autosaveIntervalSeconds || 10),
        })
        .returning();
      return res.json(inserted);
    }

    const row = current[0];
    const [updated] = await db
      .update(brandSettings)
      .set({
        platformName: platformName !== undefined ? String(platformName).trim() : row.platformName,
        tagline: tagline !== undefined ? String(tagline).trim() : row.tagline,
        primaryColor: primaryColor || row.primaryColor,
        secondaryColor: secondaryColor || row.secondaryColor,
        accentColor: accentColor || row.accentColor,
        darkColor: darkColor || row.darkColor,
        logoMainAssetId: logoMainAssetId !== undefined ? logoMainAssetId : row.logoMainAssetId,
        logoDarkAssetId: logoDarkAssetId !== undefined ? logoDarkAssetId : row.logoDarkAssetId,
        logoLightAssetId: logoLightAssetId !== undefined ? logoLightAssetId : row.logoLightAssetId,
        faviconAssetId: faviconAssetId !== undefined ? faviconAssetId : row.faviconAssetId,
        allowStudentSelfRecovery:
          allowStudentSelfRecovery !== undefined ? Boolean(allowStudentSelfRecovery) : row.allowStudentSelfRecovery,
        autosaveIntervalSeconds:
          autosaveIntervalSeconds !== undefined ? Number(autosaveIntervalSeconds) : row.autosaveIntervalSeconds,
        updatedAt: new Date(),
      })
      .where(eq(brandSettings.id, row.id))
      .returning();

    await logActivity({
      actorUid: req.authUser!.uid,
      actorName: req.authUser!.fullName,
      action: 'Mise à jour de l’identité visuelle',
      targetType: 'Charte OEM',
      targetLabel: updated.platformName,
      isDemo: req.authUser!.isDemo,
    });

    res.json(updated);
  } catch (err) {
    console.error('Brand update error:', err);
    res.status(500).json({ error: 'Impossible d’enregistrer l’identité visuelle.' });
  }
});

app.post('/api/admin/schools', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const { name, code, region, city, type } = req.body || {};
    if (!name || !code || !region || !city) {
      return res.status(400).json({ error: 'Nom, code, région et ville requis.' });
    }
    const [created] = await db
      .insert(schools)
      .values({
        name: String(name).trim(),
        code: String(code).trim().toUpperCase(),
        region: String(region).trim(),
        city: String(city).trim(),
        type: String(type || 'Lycée'),
        isActive: true,
        isDemo: req.authUser!.isDemo,
      })
      .returning();

    await logActivity({
      actorUid: req.authUser!.uid,
      actorName: req.authUser!.fullName,
      action: 'Ajout d’établissement',
      targetType: 'Établissement',
      targetLabel: created.name,
      isDemo: req.authUser!.isDemo,
    });

    res.status(201).json(created);
  } catch (err: any) {
    if (err?.code === '23505') {
      return res.status(409).json({ error: 'Un établissement avec ce code existe déjà.' });
    }
    console.error('Create school error:', err);
    res.status(500).json({ error: 'Erreur lors de l’ajout de l’établissement.' });
  }
});

app.patch('/api/admin/schools/:id/toggle', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const found = await db.select().from(schools).where(eq(schools.id, id));
    if (found.length === 0) return res.status(404).json({ error: 'Établissement introuvable.' });
    const [updated] = await db
      .update(schools)
      .set({ isActive: !found[0].isActive })
      .where(eq(schools.id, id))
      .returning();

    await logActivity({
      actorUid: req.authUser!.uid,
      actorName: req.authUser!.fullName,
      action: updated.isActive ? 'Activation d’établissement' : 'Désactivation d’établissement',
      targetType: 'Établissement',
      targetLabel: updated.name,
      isDemo: req.authUser!.isDemo,
    });

    res.json(updated);
  } catch (err) {
    console.error('Toggle school error:', err);
    res.status(500).json({ error: 'Erreur lors de la mise à jour.' });
  }
});

app.post('/api/admin/classes', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const { name, level, schoolId } = req.body || {};
    if (!name || !level || !schoolId) {
      return res.status(400).json({ error: 'Nom, niveau et établissement requis.' });
    }
    const [created] = await db
      .insert(classes)
      .values({
        name: String(name).trim(),
        level: String(level).trim(),
        schoolId: Number(schoolId),
        isDemo: req.authUser!.isDemo,
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    console.error('Create class error:', err);
    res.status(500).json({ error: 'Erreur lors de l’ajout de la classe.' });
  }
});

app.delete('/api/admin/classes/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    await db.delete(classes).where(eq(classes.id, Number(req.params.id)));
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete class error:', err);
    res.status(500).json({ error: 'Erreur lors de la suppression de la classe.' });
  }
});

app.post('/api/admin/subjects', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const { name, code, defaultCoefficient } = req.body || {};
    if (!name || !code) {
      return res.status(400).json({ error: 'Nom et code matière requis.' });
    }
    const [created] = await db
      .insert(subjects)
      .values({
        name: String(name).trim(),
        code: String(code).trim().toUpperCase(),
        defaultCoefficient: Number(defaultCoefficient || 2),
        isDemo: req.authUser!.isDemo,
      })
      .returning();
    res.status(201).json(created);
  } catch (err: any) {
    if (err?.code === '23505') {
      return res.status(409).json({ error: 'Code matière déjà utilisé.' });
    }
    console.error('Create subject error:', err);
    res.status(500).json({ error: 'Erreur lors de l’ajout de la matière.' });
  }
});

app.delete('/api/admin/subjects/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    await db.delete(subjects).where(eq(subjects.id, Number(req.params.id)));
    res.json({ deleted: true });
  } catch (err) {
    console.error('Delete subject error:', err);
    res.status(500).json({ error: 'Erreur lors de la suppression de la matière.' });
  }
});

app.post('/api/admin/users', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const cleanName = String(req.body?.fullName || '').trim();
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const rawPassword = String(req.body?.password || '');
    const role: 'admin' | 'teacher' = req.body?.role === 'teacher' ? 'teacher' : 'admin';
    const parsedSchoolId = req.body?.schoolId ? Number(req.body.schoolId) : null;

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Veuillez renseigner le nom complet.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Adresse email invalide.' });
    }
    if (rawPassword.length < 6) {
      return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
    }

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, cleanEmail));
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Un compte existe déjà avec cette adresse email.' });
    }

    const uid = `${role === 'admin' ? 'adm' : 'oem'}_${crypto.randomUUID()}`;
    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        fullName: cleanName,
        passwordHash: hashPassword(rawPassword),
        role,
        schoolId: parsedSchoolId && Number.isFinite(parsedSchoolId) ? parsedSchoolId : null,
        isActive: true,
        isDemo: false,
      })
      .returning();

    await logActivity({
      actorUid: req.authUser!.uid,
      actorName: req.authUser!.fullName,
      action: role === 'admin' ? 'Ajout d’un administrateur' : 'Ajout d’un enseignant',
      targetType: 'Compte',
      targetLabel: `${created.fullName} (${created.email})`,
      isDemo: false,
    });

    res.status(201).json(sanitizeUserRow(created));
  } catch (err) {
    console.error('Admin create user error:', err);
    res.status(500).json({ error: 'Impossible de créer ce compte.' });
  }
});

app.post('/api/admin/set-password', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const rawPassword = String(req.body?.password || '');
    if (rawPassword.length < 8) {
      return res.status(400).json({ error: 'Le mot de passe administrateur doit contenir au moins 8 caractères.' });
    }
    await db
      .update(users)
      .set({ passwordHash: hashPassword(rawPassword) })
      .where(eq(users.id, req.authUser!.id));

    await logActivity({
      actorUid: req.authUser!.uid,
      actorName: req.authUser!.fullName,
      action: 'Mise à jour du mot de passe administrateur',
      targetType: 'Compte',
      targetLabel: req.authUser!.email,
      isDemo: false,
    });

    res.json({ updated: true });
  } catch (err) {
    console.error('Admin set password error:', err);
    res.status(500).json({ error: 'Impossible de définir le mot de passe.' });
  }
});

app.patch('/api/admin/users/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const { role, isActive, schoolId } = req.body || {};
    const found = await db.select().from(users).where(eq(users.id, id));
    if (found.length === 0) return res.status(404).json({ error: 'Utilisateur introuvable.' });

    const target = found[0];
    const nextRole = role === 'admin' || role === 'teacher' ? role : target.role;
    const nextActive = isActive !== undefined ? Boolean(isActive) : target.isActive;

    // Prevent removing the last active administrator
    if (target.role === 'admin' && (nextRole !== 'admin' || !nextActive)) {
      const allAdmins = await db.select().from(users).where(eq(users.role, 'admin'));
      const remainingActiveAdmins = allAdmins.filter((a) => a.id !== target.id && a.isActive);
      if (remainingActiveAdmins.length === 0) {
        return res.status(400).json({
          error: 'Impossible de suspendre ou rétrograder le dernier administrateur actif.',
        });
      }
    }

    const [updated] = await db
      .update(users)
      .set({
        role: nextRole,
        isActive: nextActive,
        schoolId: schoolId !== undefined ? (schoolId ? Number(schoolId) : null) : target.schoolId,
      })
      .where(eq(users.id, id))
      .returning();

    await logActivity({
      actorUid: req.authUser!.uid,
      actorName: req.authUser!.fullName,
      action: 'Mise à jour utilisateur',
      targetType: 'Compte',
      targetLabel: `${updated.fullName} (${updated.role})`,
      isDemo: req.authUser!.isDemo,
    });

    res.json(sanitizeUserRow(updated));
  } catch (err) {
    console.error('Update user error:', err);
    res.status(500).json({ error: 'Erreur lors de la modification du compte.' });
  }
});

app.post('/api/admin/notifications', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const { title, message, channel, audience } = req.body || {};
    if (!title || !message) {
      return res.status(400).json({ error: 'Titre et message requis.' });
    }
    const [created] = await db
      .insert(notifications)
      .values({
        title: String(title).trim(),
        message: String(message).trim(),
        channel: String(channel || 'platform'),
        audience: String(audience || 'all'),
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    console.error('Create notification error:', err);
    res.status(500).json({ error: 'Impossible de créer la notification.' });
  }
});

app.patch('/api/admin/notifications/:id/read', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const [updated] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.id, Number(req.params.id)))
      .returning();
    res.json(updated);
  } catch (err) {
    console.error('Read notification error:', err);
    res.status(500).json({ error: 'Erreur notification.' });
  }
});

app.patch('/api/admin/contact/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const [updated] = await db
      .update(contactRequests)
      .set({ status: String(req.body?.status || 'traité') })
      .where(eq(contactRequests.id, Number(req.params.id)))
      .returning();
    res.json(updated);
  } catch (err) {
    console.error('Contact status error:', err);
    res.status(500).json({ error: 'Erreur lors de la mise à jour.' });
  }
});

app.patch('/api/admin/future-modules/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const found = await db.select().from(futureModuleConfigs).where(eq(futureModuleConfigs.id, id));
    if (found.length === 0) return res.status(404).json({ error: 'Module introuvable.' });
    const [updated] = await db
      .update(futureModuleConfigs)
      .set({
        enabledInPreview: !found[0].enabledInPreview,
        updatedAt: new Date(),
      })
      .where(eq(futureModuleConfigs.id, id))
      .returning();
    res.json(updated);
  } catch (err) {
    console.error('Future module toggle error:', err);
    res.status(500).json({ error: 'Erreur lors de la mise à jour du module.' });
  }
});

// ============================================================================
// SERVER STARTUP (VITE MIDDLEWARE IN DEV / STATIC DIST IN PROD)
// ============================================================================

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ...(disableHmr ? { hmr: false, ws: false } : { ws: { server: httpServer } }),
      },
      plugins: disableHmr
        ? [
            {
              name: 'disable-vite-client-ws',
              transform(code, id) {
                if (id.replace(/\\/g, '/').endsWith('/vite/dist/client/client.mjs')) {
                  return code.replace(
                    'const createWebSocketModuleRunnerTransport = (options) => {',
                    `const createWebSocketModuleRunnerTransport = (_options) => ({
\tasync connect({ onMessage }) {
\t\tonMessage({ type: "custom", event: "vite:ws:connect", data: {} });
\t\tonMessage({ type: "connected" });
\t},
\tdisconnect() {},
\tsend() {}
});
const _unusedCreateWebSocketModuleRunnerTransport = (options) => {`,
                  );
                }
                return null;
              },
            },
          ]
        : [],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`OEM Platform listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
