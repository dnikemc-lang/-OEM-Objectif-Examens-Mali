import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

const DEMO_SECRET = process.env.DEMO_SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: 'admin' | 'teacher';
  schoolId: number | null;
  isDemo: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

interface DemoPayload {
  uid: string;
  role: 'admin' | 'teacher';
  exp: number;
}

export function signDemoToken(uid: string, role: 'admin' | 'teacher'): string {
  const payload: DemoPayload = {
    uid,
    role,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', DEMO_SECRET).update(encoded).digest('base64url');
  return `demo.${encoded}.${sig}`;
}

export function verifyDemoToken(token: string): DemoPayload | null {
  if (!token.startsWith('demo.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', DEMO_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as DemoPayload;
    if (!payload.uid || !payload.exp || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

async function getOrCreateFirebaseUser(uid: string, email: string, fullName: string): Promise<AuthenticatedUser> {
  const existingUsers = await db.select().from(users).where(eq(users.uid, uid));
  if (existingUsers.length > 0) {
    const u = existingUsers[0];
    if (!u.isActive) {
      throw new Error('ACCOUNT_DISABLED');
    }
    return {
      id: u.id,
      uid: u.uid,
      email: u.email,
      fullName: u.fullName,
      role: u.role === 'admin' ? 'admin' : 'teacher',
      schoolId: u.schoolId,
      isDemo: u.isDemo,
    };
  }

  const allNonDemoAdmins = await db
    .select()
    .from(users)
    .where(eq(users.isDemo, false));

  const isInitialAdmin =
    email.toLowerCase() === 'dnikemc@gmail.com' ||
    allNonDemoAdmins.filter((u) => u.role === 'admin').length === 0;

  const inserted = await db
    .insert(users)
    .values({
      uid,
      email,
      fullName: fullName || email.split('@')[0],
      role: isInitialAdmin ? 'admin' : 'teacher',
      isActive: true,
      isDemo: false,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email },
    })
    .returning();

  const u = inserted[0];
  return {
    id: u.id,
    uid: u.uid,
    email: u.email,
    fullName: u.fullName,
    role: u.role === 'admin' ? 'admin' : 'teacher',
    schoolId: u.schoolId,
    isDemo: u.isDemo,
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentification requise.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();

  // 1. Check signed Demo token
  const demoPayload = verifyDemoToken(token);
  if (demoPayload) {
    try {
      const found = await db.select().from(users).where(eq(users.uid, demoPayload.uid));
      if (found.length === 0 || !found[0].isDemo || !found[0].isActive) {
        return res.status(401).json({ error: 'Session de démonstration invalide.' });
      }
      const u = found[0];
      req.authUser = {
        id: u.id,
        uid: u.uid,
        email: u.email,
        fullName: u.fullName,
        role: u.role === 'admin' ? 'admin' : 'teacher',
        schoolId: u.schoolId,
        isDemo: true,
      };
      return next();
    } catch (err) {
      console.error('Demo auth lookup error:', err);
      return res.status(500).json({ error: 'Erreur de vérification de session.' });
    }
  }

  // 2. Verify Firebase ID Token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const userRecord = await getOrCreateFirebaseUser(
      decoded.uid,
      decoded.email || `${decoded.uid}@oem.ml`,
      decoded.name || decoded.email?.split('@')[0] || 'Utilisateur OEM'
    );
    req.authUser = userRecord;
    return next();
  } catch (err: any) {
    if (err?.message === 'ACCOUNT_DISABLED') {
      return res.status(403).json({ error: 'Ce compte a été désactivé par un administrateur.' });
    }
    return res.status(401).json({ error: 'Jeton d’authentification invalide ou expiré.' });
  }
};

export const requireRole = (...roles: Array<'admin' | 'teacher'>) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }
    if (!roles.includes(req.authUser.role)) {
      return res.status(403).json({ error: 'Permissions insuffisantes pour cette action.' });
    }
    return next();
  };
};
