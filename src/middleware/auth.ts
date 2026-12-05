import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  process.env.DEMO_SESSION_SECRET ||
  crypto.randomBytes(32).toString('hex');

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

interface SessionPayload {
  uid: string;
  role: 'admin' | 'teacher';
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function signSessionToken(uid: string, role: 'admin' | 'teacher'): string {
  const payload: SessionPayload = {
    uid,
    role,
    exp: Date.now() + 12 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `oem.${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token.startsWith('oem.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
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
      isDemo: false,
    };
  }

  const allAdmins = await db.select().from(users).where(eq(users.role, 'admin'));
  const isInitialAdmin =
    email.toLowerCase() === 'dnikemc@gmail.com' ||
    allAdmins.filter((u) => !u.isDemo).length === 0;

  const inserted = await db
    .insert(users)
    .values({
      uid,
      email: email.toLowerCase(),
      fullName: fullName || email.split('@')[0],
      role: isInitialAdmin ? 'admin' : 'teacher',
      isActive: true,
      isDemo: false,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email: email.toLowerCase() },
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
    isDemo: false,
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentification requise.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();

  // 1. Check signed OEM session token (email/password accounts)
  const sessionPayload = verifySessionToken(token);
  if (sessionPayload) {
    try {
      const found = await db.select().from(users).where(eq(users.uid, sessionPayload.uid));
      if (found.length === 0 || !found[0].isActive) {
        return res.status(401).json({ error: 'Session invalide ou compte désactivé.' });
      }
      const u = found[0];
      req.authUser = {
        id: u.id,
        uid: u.uid,
        email: u.email,
        fullName: u.fullName,
        role: u.role === 'admin' ? 'admin' : 'teacher',
        schoolId: u.schoolId,
        isDemo: false,
      };
      return next();
    } catch (err) {
      console.error('Session auth lookup error:', err);
      return res.status(500).json({ error: 'Erreur de vérification de session.' });
    }
  }

  // 2. Verify Firebase ID Token (Google Sign-In)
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
