import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { getApps, getApp, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { z } from 'zod';
import nodemailer from 'nodemailer';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Load Firebase projectId from firebase-applet-config.json (public config)
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseProjectId = '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const raw = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));
    if (typeof raw.projectId === 'string' && raw.projectId !== 'remixed-project-id') {
      firebaseProjectId = raw.projectId;
    }
  } catch {
    firebaseProjectId = '';
  }
}

const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeAdminApp({ projectId: firebaseProjectId })
  : null;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Server-side owner PIN storage (stores only salted scrypt hash — never plaintext)
const securityDir = path.resolve(__dirname, 'data');
const securityFile = path.resolve(securityDir, 'owner-pin.json');

interface StoredPinRecord {
  salt: string;
  hash: string;
  createdByUid: string;
  createdByEmail: string;
  updatedAt: string;
}

function readStoredPin(): StoredPinRecord | null {
  try {
    if (!fs.existsSync(securityFile)) return null;
    const raw = JSON.parse(fs.readFileSync(securityFile, 'utf-8'));
    if (raw && typeof raw.salt === 'string' && typeof raw.hash === 'string') {
      return raw as StoredPinRecord;
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredPin(record: StoredPinRecord): void {
  fs.mkdirSync(securityDir, { recursive: true });
  fs.writeFileSync(securityFile, JSON.stringify(record, null, 2), { encoding: 'utf-8', mode: 0o600 });
}

function hashPin(pin: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyEnvPin(submitted: string, envPin: string): boolean {
  const a = crypto.createHash('sha256').update(submitted).digest();
  const b = crypto.createHash('sha256').update(envPin).digest();
  return crypto.timingSafeEqual(a, b);
}

function verifyStoredPin(submitted: string, record: StoredPinRecord): boolean {
  const candidate = crypto.scryptSync(submitted, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

// In-memory owner sessions (bound to verified Google UID)
interface OwnerSession {
  tokenHash: string;
  uid: string;
  email: string;
  expiresAt: number;
}
const ownerSessions = new Map<string, OwnerSession>();
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createOwnerSession(uid: string, email: string): { token: string; expiresAt: number } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  ownerSessions.set(tokenHash, { tokenHash, uid, email, expiresAt });
  return { token, expiresAt };
}

function getValidOwnerSession(token: string | undefined, expectedUid: string): OwnerSession | null {
  if (!token) return null;
  const h = hashToken(token);
  const sess = ownerSessions.get(h);
  if (!sess) return null;
  if (Date.now() > sess.expiresAt) {
    ownerSessions.delete(h);
    return null;
  }
  if (sess.uid !== expectedUid) return null;
  return sess;
}

// Rate limiter for PIN attempts (max 5 failed attempts per 5 minutes)
const pinAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 5 * 60 * 1000;

function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = pinAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const entry = pinAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    pinAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function clearAttempts(key: string): void {
  pinAttempts.delete(key);
}

// Express setup
const app = express();
app.set('trust proxy', 1);
app.use((_req: Request, res: Response, next: NextFunction) => {
  // Ensures Google Sign-In popup window.opener / postMessage works reliably in Chrome & Microsoft Edge
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});
app.use(express.json({ limit: '1mb' }));

// Public non-secret auth diagnostics (never exposes any secret or API key)
app.get('/api/auth/health', (req: Request, res: Response) => {
  res.json({
    ok: true,
    firebaseProjectConfigured: Boolean(firebaseProjectId),
    host: req.get('host') || null,
    coop: 'same-origin-allow-popups',
  });
});

// Guard middleware for verifying Firebase ID Token (needs no IAM)
interface AuthedRequest extends Request {
  firebaseUser?: {
    uid: string;
    email: string;
    emailVerified: boolean;
    name?: string;
  };
}

async function requireGoogleUser(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!adminApp) {
    res.status(503).json({ error: 'Firebase-autentisering är inte konfigurerad på servern.' });
    return;
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Du måste logga in med Google först.' });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Saknar giltig inloggningstoken.' });
    return;
  }
  try {
    const decoded = await getAdminAuth(adminApp).verifyIdToken(idToken);
    if (!decoded.email || decoded.email_verified !== true) {
      res.status(403).json({ error: 'Ditt Google-konto måste ha en verifierad e-postadress.' });
      return;
    }
    req.firebaseUser = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: true,
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Sessionen har löpt ut eller är ogiltig. Logga in med Google igen.' });
  }
}

// Validation schemas
const storedHexRecordSchema = z.object({
  salt: z.string().regex(/^[0-9a-f]{32}$/),
  hash: z.string().regex(/^[0-9a-f]{128}$/),
  updatedAt: z.string().max(40).optional(),
});

const pinSchema = z.object({
  pin: z.string().trim().min(4, 'PIN-koden måste vara minst 4 tecken.').max(12, 'PIN-koden får vara högst 12 tecken.'),
  storedPinRecord: storedHexRecordSchema.optional(),
});

const changePinSchema = z.object({
  currentPin: z.string().trim().min(1),
  newPin: z.string().trim().min(4).max(12),
});

const chatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(1200),
      })
    )
    .min(1)
    .max(14),
});

// 1. Check owner PIN configuration status (never returns the PIN)
app.get('/api/owner/status', (_req: Request, res: Response) => {
  const envPin = (process.env.OWNER_PIN || '').trim();
  const stored = readStoredPin();
  const configured = envPin.length > 0 || stored !== null;
  res.json({
    configured,
    envOverride: envPin.length > 0,
    setupRequired: !configured,
  });
});

// 2. One-time owner PIN setup (requires verified Google login; locks permanently once claimed)
app.post('/api/owner/setup-pin', requireGoogleUser, (req: AuthedRequest, res: Response) => {
  const envPin = (process.env.OWNER_PIN || '').trim();
  if (envPin.length > 0) {
    res.status(403).json({ error: 'Ägarens PIN-kod är redan konfigurerad via miljövariabel på servern.' });
    return;
  }
  const existing = readStoredPin();
  if (existing !== null) {
    res.status(403).json({ error: 'Ägarens PIN-kod är redan skapad. Ange den befintliga koden för att låsa upp panelen.' });
    return;
  }
  const parsed = pinSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ogiltig PIN-kod.' });
    return;
  }
  const user = req.firebaseUser!;
  const nowIso = new Date().toISOString();
  const { salt, hash } = hashPin(parsed.data.pin);
  writeStoredPin({
    salt,
    hash,
    createdByUid: user.uid,
    createdByEmail: user.email,
    updatedAt: nowIso,
  });
  const session = createOwnerSession(user.uid, user.email);
  res.status(201).json({
    ok: true,
    ownerSessionToken: session.token,
    expiresAt: session.expiresAt,
    pinRecord: { salt, hash, updatedAt: nowIso },
    message: 'PIN-koden är skapad och sparad säkert.',
  });
});

// 3. Verify owner PIN strictly on server (requires verified Google login)
app.post('/api/owner/verify-pin', requireGoogleUser, (req: AuthedRequest, res: Response) => {
  const user = req.firebaseUser!;
  const limitKey = `${req.ip || 'unknown'}:${user.uid}`;
  const rate = checkRateLimit(limitKey);
  if (!rate.allowed) {
    res.status(429).json({
      error: `För många felaktiga försök. Vänta ${rate.retryAfterSec} sekunder innan du försöker igen.`,
    });
    return;
  }

  const parsed = pinSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Ange en giltig PIN-kod.' });
    return;
  }

  const envPin = (process.env.OWNER_PIN || '').trim();
  let stored = readStoredPin();
  let hydratedFromCloud = false;

  if (!envPin && !stored && parsed.data.storedPinRecord && user.email.toLowerCase() === 'yt.alan@outlook.com') {
    stored = {
      salt: parsed.data.storedPinRecord.salt,
      hash: parsed.data.storedPinRecord.hash,
      createdByUid: user.uid,
      createdByEmail: user.email,
      updatedAt: parsed.data.storedPinRecord.updatedAt || new Date().toISOString(),
    };
    hydratedFromCloud = true;
  }

  if (!envPin && !stored) {
    res.status(409).json({ error: 'Ingen PIN-kod är skapad ännu. Skapa en PIN-kod först.', setupRequired: true });
    return;
  }

  const valid = envPin
    ? verifyEnvPin(parsed.data.pin, envPin)
    : verifyStoredPin(parsed.data.pin, stored!);

  if (!valid) {
    recordFailedAttempt(limitKey);
    res.status(401).json({ error: 'Fel PIN-kod. Kontrollera koden och försök igen.' });
    return;
  }

  clearAttempts(limitKey);
  if (hydratedFromCloud && stored) {
    writeStoredPin(stored);
  }
  const session = createOwnerSession(user.uid, user.email);
  res.json({
    ok: true,
    ownerSessionToken: session.token,
    expiresAt: session.expiresAt,
    ...(!envPin && stored ? { pinRecord: { salt: stored.salt, hash: stored.hash, updatedAt: stored.updatedAt } } : {}),
  });
});

// 4. Validate active owner session
app.post('/api/owner/check-session', requireGoogleUser, (req: AuthedRequest, res: Response) => {
  const token = typeof req.headers['x-owner-session'] === 'string' ? req.headers['x-owner-session'] : undefined;
  const sess = getValidOwnerSession(token, req.firebaseUser!.uid);
  if (!sess) {
    res.status(401).json({ valid: false });
    return;
  }
  res.json({ valid: true, expiresAt: sess.expiresAt, email: sess.email });
});

// 5. Change owner PIN (only when not overridden by OWNER_PIN env var)
app.post('/api/owner/change-pin', requireGoogleUser, (req: AuthedRequest, res: Response) => {
  const envPin = (process.env.OWNER_PIN || '').trim();
  if (envPin.length > 0) {
    res.status(403).json({ error: 'PIN-koden styrs av serverns miljövariabel OWNER_PIN och ändras i inställningarna.' });
    return;
  }
  const user = req.firebaseUser!;
  const token = typeof req.headers['x-owner-session'] === 'string' ? req.headers['x-owner-session'] : undefined;
  if (!getValidOwnerSession(token, user.uid)) {
    res.status(401).json({ error: 'Lås upp ägarpanelen först för att ändra PIN-koden.' });
    return;
  }
  const parsed = changePinSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Kontrollera att den nya PIN-koden är 4–12 tecken.' });
    return;
  }
  const stored = readStoredPin();
  if (!stored || !verifyStoredPin(parsed.data.currentPin, stored)) {
    res.status(401).json({ error: 'Nuvarande PIN-kod stämmer inte.' });
    return;
  }
  const { salt, hash } = hashPin(parsed.data.newPin);
  writeStoredPin({
    salt,
    hash,
    createdByUid: user.uid,
    createdByEmail: user.email,
    updatedAt: new Date().toISOString(),
  });
  res.json({ ok: true, message: 'PIN-koden har uppdaterats.' });
});

// 6. Logout owner PIN session
app.post('/api/owner/logout', (req: Request, res: Response) => {
  const token = typeof req.headers['x-owner-session'] === 'string' ? req.headers['x-owner-session'] : undefined;
  if (token) {
    ownerSessions.delete(hashToken(token));
  }
  res.json({ ok: true });
});

// Server-side per-account login code storage (salted scrypt hashes only — never plaintext)
const accountCodesFile = path.resolve(securityDir, 'account-codes.json');

interface StoredAccountCode {
  uid: string;
  email: string;
  name: string;
  salt: string;
  hash: string;
  createdAt: string;
  updatedAt: string;
}

function readAccountCodes(): Record<string, StoredAccountCode> {
  try {
    if (!fs.existsSync(accountCodesFile)) return {};
    const raw = JSON.parse(fs.readFileSync(accountCodesFile, 'utf-8'));
    if (raw && typeof raw === 'object') return raw as Record<string, StoredAccountCode>;
    return {};
  } catch {
    return {};
  }
}

function writeAccountCodes(records: Record<string, StoredAccountCode>): void {
  fs.mkdirSync(securityDir, { recursive: true });
  fs.writeFileSync(accountCodesFile, JSON.stringify(records, null, 2), { encoding: 'utf-8', mode: 0o600 });
}

function verifyScryptHash(submitted: string, salt: string, hashHex: string): boolean {
  const candidate = crypto.scryptSync(submitted, salt, 64);
  const stored = Buffer.from(hashHex, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

interface AccountSession {
  tokenHash: string;
  uid: string;
  email: string;
  name: string;
  expiresAt: number;
}
const accountSessions = new Map<string, AccountSession>();

function createAccountSession(uid: string, email: string, name: string): { token: string; expiresAt: number } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  accountSessions.set(tokenHash, { tokenHash, uid, email, name, expiresAt });
  return { token, expiresAt };
}

const storedCodeRecordSchema = z.object({
  salt: z.string().regex(/^[0-9a-f]{32}$/),
  hash: z.string().regex(/^[0-9a-f]{128}$/),
  updatedAt: z.string().max(40).optional(),
});

const accountCodeSetupSchema = z.object({
  code: z.string().trim().min(4, 'Koden måste vara minst 4 tecken.').max(12, 'Koden får vara högst 12 tecken.'),
});

const accountCodeVerifySchema = z.object({
  email: z.string().trim().email('Ange en giltig e-postadress.').optional(),
  code: z.string().trim().min(4, 'Ange din kod (minst 4 tecken).').max(12, 'Ogiltig kod.'),
  storedRecord: storedCodeRecordSchema.optional(),
});

const accountCodeChangeSchema = z.object({
  currentCode: z.string().trim().min(1),
  newCode: z.string().trim().min(4, 'Nya koden måste vara minst 4 tecken.').max(12, 'Nya koden får vara högst 12 tecken.'),
  storedRecord: storedCodeRecordSchema.optional(),
});

// Check whether the signed-in Google user has already created a personal account code
app.get('/api/account/code-status', requireGoogleUser, (req: AuthedRequest, res: Response) => {
  const user = req.firebaseUser!;
  const all = readAccountCodes();
  const rec = all[user.uid];
  res.json({
    hasCode: Boolean(rec),
    email: user.email,
  });
});

// Create personal account code after creating account with Google
app.post('/api/account/setup-code', requireGoogleUser, (req: AuthedRequest, res: Response) => {
  const user = req.firebaseUser!;
  const parsed = accountCodeSetupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ogiltig kod.' });
    return;
  }
  const all = readAccountCodes();
  if (all[user.uid]) {
    res.status(409).json({ error: 'Ditt konto har redan en kod. Logga in med din befintliga kod eller byt den i kontoinställningar.' });
    return;
  }
  const nowIso = new Date().toISOString();
  const { salt, hash } = hashPin(parsed.data.code);
  const name = user.name || user.email.split('@')[0] || 'POSTPOSTEN-användare';
  all[user.uid] = {
    uid: user.uid,
    email: user.email.toLowerCase(),
    name,
    salt,
    hash,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  writeAccountCodes(all);
  const sess = createAccountSession(user.uid, user.email.toLowerCase(), name);
  res.status(201).json({
    ok: true,
    accountSessionToken: sess.token,
    expiresAt: sess.expiresAt,
    uid: user.uid,
    email: user.email.toLowerCase(),
    name,
    codeRecord: { salt, hash, updatedAt: nowIso },
    message: 'Din personliga kod har sparats säkert.',
  });
});

// Verify personal account code (works with email+code OR signed-in Google token+code)
app.post('/api/account/verify-code', async (req: AuthedRequest, res: Response) => {
  const parsed = accountCodeVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ange en giltig kod.' });
    return;
  }

  let targetUid: string | null = null;
  let targetEmail: string | null = parsed.data.email ? parsed.data.email.toLowerCase() : null;
  let targetName: string | undefined;
  let verifiedByGoogle = false;

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ') && adminApp) {
    try {
      const decoded = await getAdminAuth(adminApp).verifyIdToken(authHeader.slice(7).trim());
      if (decoded.uid && decoded.email && decoded.email_verified === true) {
        targetUid = decoded.uid;
        targetEmail = decoded.email.toLowerCase();
        targetName = typeof decoded.name === 'string' ? decoded.name : undefined;
        verifiedByGoogle = true;
      }
    } catch {
      // Ignore invalid optional token if email provided
    }
  }

  if (!targetUid && !targetEmail) {
    res.status(400).json({ error: 'Ange e-postadress och din personliga kod.' });
    return;
  }

  const limitKey = `acct:${req.ip || 'unknown'}:${targetUid || targetEmail}`;
  const rate = checkRateLimit(limitKey);
  if (!rate.allowed) {
    res.status(429).json({
      error: `För många felaktiga försök. Vänta ${rate.retryAfterSec} sekunder innan du försöker igen.`,
    });
    return;
  }

  const all = readAccountCodes();
  let record: StoredAccountCode | undefined = targetUid
    ? all[targetUid]
    : Object.values(all).find((r) => r.email.toLowerCase() === targetEmail);

  // If server disk was wiped (e.g., Render restart), re-hydrate strictly from verified Google user's Firestore hash
  let hydratedFromCloud = false;
  if (!record && verifiedByGoogle && targetUid && targetEmail && parsed.data.storedRecord) {
    const nowIso = new Date().toISOString();
    record = {
      uid: targetUid,
      email: targetEmail,
      name: targetName || targetEmail.split('@')[0] || 'POSTPOSTEN-användare',
      salt: parsed.data.storedRecord.salt,
      hash: parsed.data.storedRecord.hash,
      createdAt: parsed.data.storedRecord.updatedAt || nowIso,
      updatedAt: parsed.data.storedRecord.updatedAt || nowIso,
    };
    hydratedFromCloud = true;
  } else if (
    record &&
    verifiedByGoogle &&
    targetUid &&
    parsed.data.storedRecord &&
    parsed.data.storedRecord.updatedAt &&
    parsed.data.storedRecord.updatedAt > record.updatedAt
  ) {
    record = {
      ...record,
      salt: parsed.data.storedRecord.salt,
      hash: parsed.data.storedRecord.hash,
      updatedAt: parsed.data.storedRecord.updatedAt,
    };
    hydratedFromCloud = true;
  }

  if (!record) {
    recordFailedAttempt(limitKey);
    res.status(401).json({
      error: targetUid
        ? 'Ingen kod hittades för det kontot. Skapa konto med Google och välj din kod först.'
        : 'Kunde inte hitta koden just nu. Bekräfta gärna med Google en gång för att hämta ditt konto från molnet.',
      needsSetup: Boolean(targetUid),
    });
    return;
  }

  const valid = verifyScryptHash(parsed.data.code, record.salt, record.hash);
  if (!valid) {
    recordFailedAttempt(limitKey);
    res.status(401).json({ error: 'Fel kod. Kontrollera koden och försök igen.' });
    return;
  }

  clearAttempts(limitKey);
  if (hydratedFromCloud) {
    all[record.uid] = record;
    writeAccountCodes(all);
  }

  const sess = createAccountSession(record.uid, record.email, record.name);
  res.json({
    ok: true,
    accountSessionToken: sess.token,
    expiresAt: sess.expiresAt,
    uid: record.uid,
    email: record.email,
    name: record.name,
    ...(verifiedByGoogle && targetUid === record.uid
      ? { codeRecord: { salt: record.salt, hash: record.hash, updatedAt: record.updatedAt } }
      : {}),
  });
});

// Change personal account code (requires Google login + current code)
app.post('/api/account/change-code', requireGoogleUser, (req: AuthedRequest, res: Response) => {
  const user = req.firebaseUser!;
  const parsed = accountCodeChangeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Kontrollera den nya koden.' });
    return;
  }
  const all = readAccountCodes();
  const nowIso = new Date().toISOString();
  let rec = all[user.uid];
  if (!rec && parsed.data.storedRecord) {
    rec = {
      uid: user.uid,
      email: user.email.toLowerCase(),
      name: user.name || user.email.split('@')[0] || 'POSTPOSTEN-användare',
      salt: parsed.data.storedRecord.salt,
      hash: parsed.data.storedRecord.hash,
      createdAt: parsed.data.storedRecord.updatedAt || nowIso,
      updatedAt: parsed.data.storedRecord.updatedAt || nowIso,
    };
  }
  if (!rec || !verifyScryptHash(parsed.data.currentCode, rec.salt, rec.hash)) {
    res.status(401).json({ error: 'Nuvarande kod stämmer inte.' });
    return;
  }
  const { salt, hash } = hashPin(parsed.data.newCode);
  all[user.uid] = {
    ...rec,
    salt,
    hash,
    updatedAt: nowIso,
  };
  writeAccountCodes(all);
  res.json({
    ok: true,
    codeRecord: { salt, hash, updatedAt: nowIso },
    message: 'Din personliga kod har uppdaterats.',
  });
});

app.post('/api/account/logout', (req: Request, res: Response) => {
  const token = typeof req.headers['x-account-session'] === 'string' ? req.headers['x-account-session'] : undefined;
  if (token) {
    accountSessions.delete(hashToken(token));
  }
  res.json({ ok: true });
});

const notifyRecipientSchema = z.object({
  trackingNumber: z
    .string()
    .trim()
    .regex(/^PP-SE-\d{4}-\d{4,6}$/, 'Ogiltigt spårningsnummer.'),
  recipientEmail: z.string().trim().email('Ogiltig mottagar-e-post.').max(180),
  recipientName: z.string().trim().min(1).max(120),
  senderName: z.string().trim().min(1).max(120),
  originCity: z.string().trim().min(1).max(100),
  destinationCity: z.string().trim().min(1).max(100),
  serviceType: z.enum(['Standard', 'Express', 'Ombudspaket', 'Hemleverans']).optional(),
  website: z.string().max(120).optional(),
});

const emailRateLimits = new Map<string, { count: number; resetAt: number }>();
const ipEmailRateLimits = new Map<string, { count: number; resetAt: number }>();
const EMAIL_MAX_PER_WINDOW = 15;
const IP_EMAIL_MAX_PER_WINDOW = 25;
const EMAIL_WINDOW_MS = 10 * 60 * 1000;

function checkEmailRateLimit(uid: string): boolean {
  const now = Date.now();
  const entry = emailRateLimits.get(uid);
  if (!entry || now > entry.resetAt) {
    emailRateLimits.set(uid, { count: 1, resetAt: now + EMAIL_WINDOW_MS });
    return true;
  }
  if (entry.count >= EMAIL_MAX_PER_WINDOW) {
    return false;
  }
  entry.count += 1;
  return true;
}

function checkIpEmailRateLimit(ip: string): boolean {
  const key = ip || 'unknown';
  const now = Date.now();
  const entry = ipEmailRateLimits.get(key);
  if (!entry || now > entry.resetAt) {
    ipEmailRateLimits.set(key, { count: 1, resetAt: now + EMAIL_WINDOW_MS });
    return true;
  }
  if (entry.count >= IP_EMAIL_MAX_PER_WINDOW) {
    return false;
  }
  entry.count += 1;
  return true;
}

function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveAppBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL?.trim();
  if (envUrl && envUrl !== 'MY_APP_URL') {
    try {
      const u = new URL(envUrl);
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        return `${u.protocol}//${u.host}`;
      }
    } catch {
      // fallback below
    }
  }
  const host = req.get('host');
  if (host && /^[a-zA-Z0-9.:-]+$/.test(host)) {
    const proto = req.protocol === 'https' ? 'https' : 'http';
    return `${proto}://${host}`;
  }
  return `http://localhost:${PORT}`;
}

function inspectFromAddress(fromRaw: string | undefined): {
  hasFrom: boolean;
  isSandbox: boolean;
  isConsumerDomain: boolean;
  domain: string | null;
} {
  const trimmed = (fromRaw || '').trim();
  if (!trimmed) {
    return { hasFrom: false, isSandbox: true, isConsumerDomain: false, domain: 'resend.dev' };
  }
  const match = trimmed.match(/<([^>]+)>/) || trimmed.match(/([^\s<>]+@[^\s<>]+)/);
  const addr = (match ? match[1] : trimmed).trim().toLowerCase();
  const atIdx = addr.lastIndexOf('@');
  if (atIdx === -1) {
    return { hasFrom: true, isSandbox: false, isConsumerDomain: false, domain: null };
  }
  const domain = addr.slice(atIdx + 1);
  const consumerDomains = new Set([
    'gmail.com',
    'googlemail.com',
    'outlook.com',
    'hotmail.com',
    'live.com',
    'live.se',
    'hotmail.se',
    'icloud.com',
    'yahoo.com',
    'telia.com',
  ]);
  return {
    hasFrom: true,
    isSandbox: domain === 'resend.dev',
    isConsumerDomain: consumerDomains.has(domain),
    domain,
  };
}

function extractEmailParts(raw: string | undefined, fallbackName = 'POSTPOSTEN'): { name: string; email: string } | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const angleMatch = trimmed.match(/^(.*?)<([^>]+)>$/);
  if (angleMatch) {
    const email = angleMatch[2].trim();
    const name = angleMatch[1].trim().replace(/^["']|["']$/g, '') || fallbackName;
    return email.includes('@') ? { name, email } : null;
  }
  return trimmed.includes('@') ? { name: fallbackName, email: trimmed } : null;
}

function getActiveEmailProvider(): 'brevo' | 'smtp' | 'resend' | null {
  if (process.env.BREVO_API_KEY?.trim()) return 'brevo';
  if (process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()) return 'smtp';
  if (process.env.RESEND_API_KEY?.trim()) return 'resend';
  return null;
}

app.get('/api/email/status', (_req: Request, res: Response) => {
  const provider = getActiveEmailProvider();
  const fromSource = provider === 'smtp' ? process.env.EMAIL_FROM || process.env.SMTP_USER : process.env.EMAIL_FROM;
  const fromInfo = inspectFromAddress(fromSource);
  res.json({
    configured: Boolean(provider),
    provider,
    ...fromInfo,
  });
});

app.post('/api/parcels/notify-recipient', requireGoogleUser, async (req: AuthedRequest, res: Response) => {
  const user = req.firebaseUser!;
  const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').toString();
  if (!checkEmailRateLimit(user.uid) || !checkIpEmailRateLimit(clientIp)) {
    res.status(429).json({
      error: 'För många e-postutskick på kort tid. Vänta en stund och försök igen.',
    });
    return;
  }

  const parsed = notifyRecipientSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ogiltiga paketuppgifter.' });
    return;
  }

  const data = parsed.data;
  if (data.website && data.website.trim().length > 0) {
    res.status(400).json({ error: 'Begäran blockerades av anti-bot-skyddet.' });
    return;
  }
  const baseUrl = resolveAppBaseUrl(req);
  const trackingUrl = `${baseUrl}/?spara=${encodeURIComponent(data.trackingNumber)}`;
  const subject = `Ditt paket från ${data.senderName} är på väg (${data.trackingNumber})`;
  const serviceLabel = data.serviceType || 'Standard';

  const textBody = [
    `Hej ${data.recipientName}!`,
    '',
    `${data.senderName} har registrerat ett paket till dig via POSTPOSTEN.`,
    '',
    `Spårningsnummer: ${data.trackingNumber}`,
    `Rutt: ${data.originCity} → ${data.destinationCity}`,
    `Leveranssätt: ${serviceLabel}`,
    '',
    `Följ ditt paket här:`,
    trackingUrl,
    '',
    'Av integritetsskäl visas inga gatuadresser eller telefonnummer på den publika spårningssidan.',
    '',
    'Vänliga hälsningar,',
    'POSTPOSTEN',
  ].join('\n');

  const mailtoUrl = `mailto:${encodeURIComponent(data.recipientEmail)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(textBody)}`;

  const provider = getActiveEmailProvider();
  if (!provider) {
    res.json({
      ok: true,
      sent: false,
      configured: false,
      trackingUrl,
      subject,
      mailtoUrl,
      message:
        'Automatiskt mejlutskick saknar BREVO_API_KEY, SMTP_USER/SMTP_PASS eller RESEND_API_KEY i serverinställningarna. Du kan skicka eller kopiera spårningslänken direkt nedan.',
    });
    return;
  }

  const rawFrom = process.env.EMAIL_FROM?.trim();
  const fromInfo = inspectFromAddress(rawFrom);
  const fromAddress =
    !rawFrom || fromInfo.isConsumerDomain
      ? 'POSTPOSTEN <onboarding@resend.dev>'
      : rawFrom;
  const replyToMatch = rawFrom?.match(/<([^>]+)>/) || rawFrom?.match(/([^\s<>]+@[^\s<>]+)/);
  const replyToAddress =
    fromInfo.isConsumerDomain && replyToMatch ? replyToMatch[1].trim() : undefined;

  const htmlBody = `<!doctype html>
<html lang="sv">
  <body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0b1220;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background:#0b1220;padding:24px 28px;color:#ffffff;">
                <span style="font-size:18px;font-weight:800;letter-spacing:0.02em;">POST<span style="color:#3b82f6;">POSTEN</span></span>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#0b1220;">Hej ${escapeEmailHtml(data.recipientName)}!</h1>
                <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#334155;">
                  <strong>${escapeEmailHtml(data.senderName)}</strong> har registrerat ett paket till dig via POSTPOSTEN.
                </p>
                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 18px;margin-bottom:24px;">
                  <div style="font-size:12px;color:#64748b;margin-bottom:4px;">Spårningsnummer</div>
                  <div style="font-family:monospace;font-size:20px;font-weight:700;color:#0052cc;">${escapeEmailHtml(data.trackingNumber)}</div>
                  <div style="font-size:13px;color:#475569;margin-top:8px;">
                    ${escapeEmailHtml(data.originCity)} &rarr; ${escapeEmailHtml(data.destinationCity)} &middot; ${escapeEmailHtml(serviceLabel)}
                  </div>
                </div>
                <a href="${escapeEmailHtml(trackingUrl)}" style="display:inline-block;background:#0052cc;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:13px 24px;border-radius:10px;">
                  Spåra ditt paket
                </a>
                <p style="margin:20px 0 0;font-size:12px;line-height:1.5;color:#64748b;word-break:break-all;">
                  Fungerar inte knappen? Kopiera länken: <a href="${escapeEmailHtml(trackingUrl)}" style="color:#0052cc;">${escapeEmailHtml(trackingUrl)}</a>
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
                Av integritetsskäl visas inga gatuadresser eller telefonnummer på den publika spårningssidan.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  // Provider 1: Brevo HTTPS REST API (works on Render Free Tier port 443, sends to ANY Gmail/Outlook with single verified sender!)
  if (provider === 'brevo') {
    const brevoKey = process.env.BREVO_API_KEY!.trim().replace(/^["']|["']$/g, '');
    if (brevoKey.startsWith('xsmtpsib-')) {
      res.json({
        ok: true,
        sent: false,
        configured: true,
        provider: 'brevo',
        trackingUrl,
        subject,
        mailtoUrl,
        message:
          'Du råkade lägga in en Brevo SMTP-nyckel (xsmtpsib-...). Skapa en API-nyckel som börjar med xkeysib- under fliken API Keys i Brevo och klistra in den i BREVO_API_KEY.',
      });
      return;
    }
    const sender = extractEmailParts(process.env.EMAIL_FROM || process.env.SMTP_USER, 'POSTPOSTEN');
    if (!sender) {
      res.json({
        ok: true,
        sent: false,
        configured: true,
        provider: 'brevo',
        trackingUrl,
        subject,
        mailtoUrl,
        message: 'EMAIL_FROM saknas. Lägg in din verifierade Brevo-avsändaradress i EMAIL_FROM.',
      });
      return;
    }
    try {
      const brevoResp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'api-key': brevoKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: sender.name, email: sender.email },
          replyTo: { name: sender.name, email: sender.email },
          to: [{ email: data.recipientEmail, name: data.recipientName }],
          subject,
          htmlContent: htmlBody,
          textContent: textBody,
        }),
      });
      if (!brevoResp.ok) {
        const errBody = await brevoResp.text().catch(() => '');
        console.error('Brevo API error:', brevoResp.status, errBody.slice(0, 300));
        let brevoMsg = '';
        try {
          const parsedErr = JSON.parse(errBody) as { message?: string };
          brevoMsg = typeof parsedErr.message === 'string' ? parsedErr.message : '';
        } catch {
          brevoMsg = errBody.slice(0, 160);
        }
        const lowerBrevo = brevoMsg.toLowerCase();
        let friendlyMessage = `Brevo nekade utskicket (${brevoResp.status}). Kontrollera BREVO_API_KEY och att EMAIL_FROM är verifierad i Brevo.`;
        if (lowerBrevo.includes('ip')) {
          friendlyMessage =
            'Brevo blockerade serverns IP-adress. Öppna Brevo → Settings → Security → Authorised IPs och slå av IP-blockeringen (eller lägg till IP-adressen).';
        } else if (brevoResp.status === 401) {
          friendlyMessage = brevoMsg
            ? `BREVO_API_KEY nekades (${brevoMsg}). Kontrollera att nyckeln börjar med xkeysib- under fliken API Keys i Brevo.`
            : 'BREVO_API_KEY verkar vara ogiltig. Kontrollera att nyckeln börjar med xkeysib- under fliken API Keys i Brevo.';
        } else if (lowerBrevo.includes('sender')) {
          friendlyMessage = 'Avsändaradressen i EMAIL_FROM är inte verifierad i Brevo. Verifiera den under Settings → Senders i Brevo.';
        } else if (brevoMsg) {
          friendlyMessage = `Brevo nekade utskicket (${brevoResp.status}): ${brevoMsg}`;
        }
        res.json({
          ok: true,
          sent: false,
          configured: true,
          provider: 'brevo',
          statusCode: brevoResp.status,
          trackingUrl,
          subject,
          mailtoUrl,
          message: friendlyMessage,
        });
        return;
      }
      const brevoJson = (await brevoResp.json().catch(() => ({}))) as { messageId?: string };
      const brevoFromInfo = inspectFromAddress(sender.email);
      const deliveryWarning = brevoFromInfo.isConsumerDomain;
      const honestMessage = deliveryWarning
        ? `Brevo tog emot mejlet till ${data.recipientEmail}, men eftersom avsändaren använder ${brevoFromInfo.domain} (inte en egen verifierad domän) hamnar det ofta i Skräppost / Uppdateringar eller stoppas av mottagaren. Be mottagaren titta i skräppost och kontrollera Brevo → Transactional → Logs för exakt status.`
        : `Brevo tog emot mejlet till ${data.recipientEmail}. Det garanterar inte inkorgsleverans — kontrollera Brevo → Transactional → Logs eller be mottagaren titta i Skräppost / Uppdateringar om det saknas.`;
      res.json({
        ok: true,
        sent: true,
        configured: true,
        provider: 'brevo',
        deliveryWarning,
        trackingUrl,
        subject,
        mailtoUrl,
        providerId: brevoJson.messageId,
        message: honestMessage,
      });
      return;
    } catch (err) {
      console.error('Brevo send error:', err instanceof Error ? err.message : err);
      res.json({
        ok: true,
        sent: false,
        configured: true,
        provider: 'brevo',
        trackingUrl,
        subject,
        mailtoUrl,
        message: 'Kunde inte nå Brevo just nu. Du kan skicka spårningslänken manuellt nedan.',
      });
      return;
    }
  }

  // Provider 2: SMTP / Gmail (requires outbound port 465/587 — note: blocked on Render Free Tier)
  if (provider === 'smtp') {
    const smtpUser = process.env.SMTP_USER!.trim();
    const smtpPass = process.env.SMTP_PASS!.trim().replace(/\s+/g, '');
    const smtpHost = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const smtpPort = Number(process.env.SMTP_PORT) || 465;
    const smtpSecure = smtpPort === 465;
    const fromHeader = process.env.EMAIL_FROM?.trim() || `POSTPOSTEN <${smtpUser}>`;

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpSecure,
        auth: { user: smtpUser, pass: smtpPass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      });
      const info = await transporter.sendMail({
        from: fromHeader,
        to: data.recipientEmail,
        subject,
        text: textBody,
        html: htmlBody,
      });
      res.json({
        ok: true,
        sent: true,
        configured: true,
        provider: 'smtp',
        trackingUrl,
        subject,
        mailtoUrl,
        providerId: info.messageId,
        message: `Spårningslänken har skickats till ${data.recipientEmail}.`,
      });
      return;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error('SMTP send error:', errMsg);
      const isTimeout = /timeout|etimedout|econnrefused/i.test(errMsg);
      const isAuth = /invalid login|535|auth/i.test(errMsg);
      const friendlyMessage = isTimeout
        ? 'SMTP-anslutningen blockerades (timeout). Renders gratispaket blockerar port 465/587 — använd BREVO_API_KEY (gratis via HTTPS) eller en betald Render-plan.'
        : isAuth
          ? 'SMTP-inloggningen misslyckades. Kontrollera SMTP_USER och att SMTP_PASS är ett 16-teckens Gmail App-lösenord.'
          : `SMTP kunde inte skicka mejlet: ${errMsg.slice(0, 140)}`;
      res.json({
        ok: true,
        sent: false,
        configured: true,
        provider: 'smtp',
        trackingUrl,
        subject,
        mailtoUrl,
        message: friendlyMessage,
      });
      return;
    }
  }

  // Provider 3: Resend HTTPS REST API
  const resendApiKey = process.env.RESEND_API_KEY!.trim();
  try {
    const emailResp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        ...(replyToAddress ? { reply_to: replyToAddress } : {}),
        to: [data.recipientEmail],
        subject,
        html: htmlBody,
        text: textBody,
      }),
    });

    if (!emailResp.ok) {
      const errBody = await emailResp.text().catch(() => '');
      console.error('Resend API error:', emailResp.status, errBody.slice(0, 300));
      let resendMessage = '';
      try {
        const parsedErr = JSON.parse(errBody) as { message?: string };
        resendMessage = typeof parsedErr.message === 'string' ? parsedErr.message : '';
      } catch {
        resendMessage = errBody.slice(0, 160);
      }

      let friendlyMessage = `Mejlservern svarade med fel ${emailResp.status}. Kontrollera RESEND_API_KEY och EMAIL_FROM.`;
      const lower = resendMessage.toLowerCase();
      if (emailResp.status === 401 || lower.includes('api key is invalid')) {
        friendlyMessage =
          'RESEND_API_KEY verkar vara ogiltig. Skapa en ny nyckel i Resend och uppdatera den i serverns miljövariabler (Secrets / Render Environment).';
      } else if (lower.includes('only send testing emails to your own email')) {
        friendlyMessage =
          'Resend tillåter bara testmejl till din egen Resend-registrerade e-post när du använder onboarding@resend.dev. Lägg in BREVO_API_KEY (gratis till alla Gmail/kunder utan egen domän) eller verifiera en egen domän i Resend.';
      } else if (lower.includes('domain is not verified') || lower.includes('not verified')) {
        friendlyMessage =
          'Avsändardomänen i EMAIL_FROM är inte verifierad i Resend. Lägg in BREVO_API_KEY eller verifiera en egen domän i Resend.';
      } else if (resendMessage) {
        friendlyMessage = `Resend nekade utskicket (${emailResp.status}): ${resendMessage}`;
      }

      res.json({
        ok: true,
        sent: false,
        configured: true,
        provider: 'resend',
        statusCode: emailResp.status,
        trackingUrl,
        subject,
        mailtoUrl,
        message: friendlyMessage,
      });
      return;
    }

    const emailJson = (await emailResp.json().catch(() => ({}))) as { id?: string };
    res.json({
      ok: true,
      sent: true,
      configured: true,
      provider: 'resend',
      trackingUrl,
      subject,
      mailtoUrl,
      providerId: emailJson.id,
      message: `Spårningslänken har skickats till ${data.recipientEmail}.`,
    });
  } catch (err) {
    console.error('Email send error:', err instanceof Error ? err.message : err);
    res.json({
      ok: true,
      sent: false,
      configured: true,
      trackingUrl,
      subject,
      mailtoUrl,
      message: 'Kunde inte nå mejltjänsten just nu. Du kan skicka spårningslänken manuellt nedan.',
    });
  }
});

// 6b. Owner-only Brevo diagnostics (reads account credits, verified senders, and real delivery events — never returns secrets)
app.get('/api/owner/email-diagnostics', requireGoogleUser, async (req: AuthedRequest, res: Response) => {
  const user = req.firebaseUser!;
  const token = typeof req.headers['x-owner-session'] === 'string' ? req.headers['x-owner-session'] : undefined;
  if (!getValidOwnerSession(token, user.uid)) {
    res.status(401).json({ error: 'Lås upp ägarpanelen först för att se mejldiagnos.' });
    return;
  }

  const provider = getActiveEmailProvider();
  const fromSource =
    provider === 'smtp' ? process.env.EMAIL_FROM || process.env.SMTP_USER : process.env.EMAIL_FROM;
  const senderParts = extractEmailParts(fromSource, 'POSTPOSTEN');
  const fromInfo = inspectFromAddress(fromSource);

  const basePayload = {
    configured: Boolean(provider),
    provider,
    fromEmail: senderParts?.email || null,
    fromDomain: fromInfo.domain,
    isConsumerDomain: fromInfo.isConsumerDomain,
    isSandbox: fromInfo.isSandbox,
  };

  if (provider !== 'brevo') {
    res.json(basePayload);
    return;
  }

  const brevoKey = process.env.BREVO_API_KEY!.trim().replace(/^["']|["']$/g, '');
  if (brevoKey.startsWith('xsmtpsib-')) {
    res.json({
      ...basePayload,
      brevo: {
        keyValid: false,
        keyError:
          'Du använder en SMTP-nyckel (xsmtpsib-...). Skapa en API-nyckel som börjar med xkeysib- under API Keys i Brevo.',
        credits: null,
        sendersLoaded: false,
        senderMatched: false,
        senderActive: false,
        senders: [],
        eventsLoaded: false,
        events: [],
      },
    });
    return;
  }

  const headers = {
    accept: 'application/json',
    'api-key': brevoKey,
  };

  let keyValid = false;
  let keyError: string | undefined;
  let accountEmail: string | undefined;
  let planType: string | undefined;
  let credits: number | null = null;

  let sendersLoaded = false;
  let sendersError: string | undefined;
  let senders: { email: string; name: string; active: boolean }[] = [];
  let senderMatched = false;
  let senderActive = false;

  let eventsLoaded = false;
  let eventsError: string | undefined;
  let events: { date: string; email: string; event: string; subject: string; reason?: string }[] = [];

  try {
    const [accRes, sndRes, evtRes] = await Promise.all([
      fetch('https://api.brevo.com/v3/account', { headers }),
      fetch('https://api.brevo.com/v3/senders', { headers }),
      fetch('https://api.brevo.com/v3/smtp/statistics/events?limit=20&sort=desc', { headers }),
    ]);

    if (accRes.ok) {
      keyValid = true;
      const accData = (await accRes.json().catch(() => ({}))) as {
        email?: string;
        plan?: { type?: string; credits?: number; creditsType?: string }[];
      };
      accountEmail = typeof accData.email === 'string' ? accData.email : undefined;
      if (Array.isArray(accData.plan) && accData.plan.length > 0) {
        const emailPlan =
          accData.plan.find((p) => p.creditsType === 'sendLimit') || accData.plan[0];
        planType = emailPlan?.type;
        credits = typeof emailPlan?.credits === 'number' ? emailPlan.credits : null;
      }
    } else {
      const errText = await accRes.text().catch(() => '');
      keyValid = false;
      try {
        const parsed = JSON.parse(errText) as { message?: string };
        keyError = parsed.message || `Brevo svarade med HTTP ${accRes.status}.`;
      } catch {
        keyError = `Brevo svarade med HTTP ${accRes.status}.`;
      }
    }

    if (sndRes.ok) {
      sendersLoaded = true;
      const sndData = (await sndRes.json().catch(() => ({}))) as {
        senders?: { email?: string; name?: string; active?: boolean }[];
      };
      senders = Array.isArray(sndData.senders)
        ? sndData.senders
            .filter((s) => typeof s.email === 'string')
            .map((s) => ({
              email: String(s.email),
              name: String(s.name || ''),
              active: Boolean(s.active),
            }))
        : [];
      const needle = (senderParts?.email || '').toLowerCase();
      const match = needle ? senders.find((s) => s.email.toLowerCase() === needle) : undefined;
      senderMatched = Boolean(match);
      senderActive = Boolean(match?.active);
    } else {
      sendersError = `Kunde inte läsa avsändare (HTTP ${sndRes.status}).`;
    }

    if (evtRes.ok) {
      eventsLoaded = true;
      const evtData = (await evtRes.json().catch(() => ({}))) as {
        events?: {
          date?: string;
          email?: string;
          event?: string;
          subject?: string;
          reason?: string;
        }[];
      };
      events = Array.isArray(evtData.events)
        ? evtData.events.slice(0, 20).map((ev) => ({
            date: String(ev.date || ''),
            email: String(ev.email || ''),
            event: String(ev.event || ''),
            subject: String(ev.subject || ''),
            reason: typeof ev.reason === 'string' && ev.reason.trim() ? ev.reason.trim() : undefined,
          }))
        : [];
    } else {
      eventsError = `Kunde inte läsa leveransloggar (HTTP ${evtRes.status}).`;
    }
  } catch (err) {
    keyError = err instanceof Error ? err.message : 'Kunde inte nå Brevo.';
  }

  res.json({
    ...basePayload,
    brevo: {
      keyValid,
      keyError,
      accountEmail,
      planType,
      credits,
      sendersLoaded,
      sendersError,
      senderMatched,
      senderActive,
      senders,
      eventsLoaded,
      eventsError,
      events,
    },
  });
});

const testEmailSchema = z.object({
  to: z.string().trim().email('Ange en giltig e-postadress.').max(180),
});

app.post('/api/owner/email-test', requireGoogleUser, async (req: AuthedRequest, res: Response) => {
  const user = req.firebaseUser!;
  const token = typeof req.headers['x-owner-session'] === 'string' ? req.headers['x-owner-session'] : undefined;
  if (!getValidOwnerSession(token, user.uid)) {
    res.status(401).json({ error: 'Lås upp ägarpanelen först för att skicka testmejl.' });
    return;
  }

  const parsed = testEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ogiltig e-postadress.' });
    return;
  }

  const toEmail = parsed.data.to;
  const provider = getActiveEmailProvider();
  if (provider !== 'brevo') {
    res.json({
      ok: true,
      sent: false,
      message: provider
        ? `Testmejlknappen stöder just nu Brevo (aktiv tjänst: ${provider}).`
        : 'Ingen mejltjänst är konfigurerad på servern.',
    });
    return;
  }

  const brevoKey = process.env.BREVO_API_KEY!.trim().replace(/^["']|["']$/g, '');
  const sender = extractEmailParts(process.env.EMAIL_FROM || process.env.SMTP_USER, 'POSTPOSTEN');
  if (!sender) {
    res.json({
      ok: true,
      sent: false,
      message: 'EMAIL_FROM saknas i serverinställningarna.',
    });
    return;
  }

  try {
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'api-key': brevoKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: sender.name, email: sender.email },
        replyTo: { name: sender.name, email: sender.email },
        to: [{ email: toEmail }],
        subject: `Testmejl från POSTPOSTEN (${new Date().toLocaleTimeString('sv-SE')})`,
        textContent: `Detta är ett testmejl från POSTPOSTEN skickat via Brevo.\nAvsändare: ${sender.email}\nTid: ${new Date().toLocaleString('sv-SE')}`,
        htmlContent: `<p>Detta är ett <strong>testmejl från POSTPOSTEN</strong> skickat via Brevo.</p><p>Avsändare: ${escapeEmailHtml(sender.email)}<br/>Tid: ${escapeEmailHtml(new Date().toLocaleString('sv-SE'))}</p>`,
      }),
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      let msg = `HTTP ${resp.status}`;
      try {
        const j = JSON.parse(errBody) as { message?: string };
        if (j.message) msg = j.message;
      } catch {
        if (errBody) msg = errBody.slice(0, 180);
      }
      res.json({
        ok: true,
        sent: false,
        statusCode: resp.status,
        message: `Brevo nekade testmejlet (${resp.status}): ${msg}`,
      });
      return;
    }

    const data = (await resp.json().catch(() => ({}))) as { messageId?: string };
    res.json({
      ok: true,
      sent: true,
      statusCode: resp.status,
      providerId: data.messageId,
      message: `Brevo tog emot testmejlet till ${toEmail}. Vänta några sekunder och titta i tabellen "Senaste händelser direkt från Brevo" nedan för att se om det blev levererat, fördröjt eller blockerat.`,
    });
  } catch (err) {
    res.json({
      ok: true,
      sent: false,
      message: err instanceof Error ? `Kunde inte nå Brevo: ${err.message}` : 'Kunde inte nå Brevo.',
    });
  }
});

// 7. Server-side AI Help Chat powered by Gemini Interactions API (gemini-helium)
const CHAT_SYSTEM_INSTRUCTION = `Du är POSTPOSTENs hjälpsamma AI-assistent på svenska.
Svara alltid kortfattat, tydligt, trevligt och på naturlig svenska (gärna 2–5 meningar eller korta punktlistor).

Fakta om POSTPOSTEN som du ska utgå från:
- POSTPOSTEN är en komplett svensk pakettjänst och installerbar webbapp (PWA) som fungerar både i mobilen och på datorn.
- Design: blått som huvudfärg, svart och vitt som grund, rött som accent.
- Konto och inloggning: Det finns inget test- eller demoläge för inloggning. Nya användare skapar konto säkert med riktig Google-inloggning och väljer direkt en personlig kod (4–12 tecken) som lagras krypterat på servern. Därefter loggar man in med sin kod (och bekräftar Google-sessionen för molndatabasen när man byter enhet).
- Skicka & spåra paket: Inloggade kunder kan registrera paket och få ett unikt spårningsnummer (t.ex. PP-SE-2026-10001). Alla kan söka på ett spårningsnummer på Spåra-sidan och se tidslinje, status, senast registrerade plats och beräknad leverans utan att privata personuppgifter/adresser visas publikt.
- Statusar: Registrerat, Godkänt, Hämtat, På väg, Ankommit terminal, Ute för leverans, Levererat och Leveransproblem.
- Ägarpanel: Skyddas av både Google-inloggning och en PIN-kod som kontrolleras säkert på servern (aldrig i frontend-koden). Ägaren kan godkänna/avslå paket, skapa paket manuellt, tilldela chaufför, hantera kunder/chaufförer/ombud, se statistik, läsa aktivitetslogg och se alla paket på en interaktiv karta över Sverige med manuell positionsregistrering.
- Chaufförspanel: Chaufförer loggar in med sitt eget konto och sin kod, ser tilldelade paket, upphämtnings- och leveransadresser, karta, kan uppdatera status och skriva leveranskommentarer.
- Paketombud: Privatpersoner och företag kan ansöka om att bli ombud. Ägaren kan godkänna, avslå, begära komplettering, pausa eller stänga ombud.
- Karta & positioner: Visar tydligt om en position är GPS, Manuell registrering eller Senast kända position. Påstå aldrig att POSTPOSTEN hittar på GPS-positioner.
- E-post till mottagare: När ett paket registreras skapas en direkt spårningslänk (?spara=SPÅRNINGSNUMMER) till mottagaren. Automatiskt mejlutskick sker via Resend när RESEND_API_KEY (och verifierad EMAIL_FROM) är konfigurerade i serverns Secrets; annars visas länken direkt med kopiera- och mejlknapp.
- Viktigt om externa integrationer: Riktig BankID, betalningar, SMS, riktig fordons-GPS/telematik och externa transportörer (t.ex. PostNord, DHL, Bring) kräver externa API-integrationer innan riktiga försändelser kan skickas.
- Om användaren frågar om ett specifikt spårningsnummer: hänvisa vänligt till sidan "Spåra" där de kan skriva in numret för att se aktuell status och tidslinje (du kan inte slå upp privata uppgifter i chatten).`;

app.post('/api/chat', async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'AI-chatten saknar konfigurerad API-nyckel i Settings > Secrets (GEMINI_API_KEY).',
    });
    return;
  }

  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Skriv ett giltigt meddelande (max 1200 tecken).' });
    return;
  }

  try {
    const historySteps = parsed.data.messages.map((m) =>
      m.role === 'user'
        ? { type: 'user_input' as const, content: [{ type: 'text' as const, text: m.content }] }
        : { type: 'model_output' as const, content: [{ type: 'text' as const, text: m.content }] }
    );

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: historySteps,
      system_instruction: CHAT_SYSTEM_INSTRUCTION,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const reply = interaction.output_text?.trim();
    if (!reply) {
      res.status(502).json({ error: 'AI-assistenten gav inget svar den här gången. Försök igen.' });
      return;
    }

    res.json({ reply });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Kunde inte kontakta AI-chatten.';
    console.error('Gemini chat error:', message);
    res.status(502).json({ error: 'Kunde inte nå AI-assistenten just nu. Försök igen om en stund.' });
  }
});

// Mount Vite in dev or static dist/ in production
async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`POSTPOSTEN server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start POSTPOSTEN server:', err);
  process.exit(1);
});
