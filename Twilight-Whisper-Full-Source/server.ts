import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { initializeApp } from 'firebase/app';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_BACKGROUND_SETTINGS,
  DEFAULT_DARK_BACKGROUND,
  DEFAULT_LIGHT_BACKGROUND,
  DEFAULT_SITE_SETTINGS,
  isSafeHttpUrl,
  isSafeImageUrl,
  type AdminCharacter,
  type BackgroundSettings,
  type RoleplayLink,
  type SiteSettings,
  type ThemeBackgroundConfig,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---------------------------------------------------------------------------
// Firebase Client SDK initialization for Starter-Tier compatible persistence
// ---------------------------------------------------------------------------
interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(configPath, 'utf-8'),
);

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

// ---------------------------------------------------------------------------
// Deterministic Server Gate & Cryptographic Primitives (Server-Only)
// ---------------------------------------------------------------------------
const serverMasterSeed =
  process.env.SERVER_GATE_SECRET?.trim() ||
  process.env.GEMINI_API_KEY?.trim() ||
  `${firebaseConfig.projectId}:${firebaseConfig.firestoreDatabaseId}:twilight-gate-v2`;

function deriveGateToken(label: string): string {
  return crypto
    .createHmac('sha256', serverMasterSeed)
    .update(`${label}:${firebaseConfig.projectId}:${firebaseConfig.firestoreDatabaseId}`)
    .digest('hex');
}

function sha256HexUpper(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex').toUpperCase();
}

const SERVER_PROOF_SECRET = deriveGateToken('twilight-whisper-proof-v1');
const ADMIN_VAULT_KEY = deriveGateToken('twilight-whisper-admin-vault-v1');
const DATA_VAULT_ID = deriveGateToken('twilight-whisper-char-vault-v1');

const SAFE_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

function isValidSafeId(id: unknown): id is string {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && SAFE_ID_REGEX.test(id);
}

function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(12).toString('hex')}`;
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

function verifyPassword(password: string, expectedHash: string, salt: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function formatTimestamp(value: unknown): string | undefined {
  if (!value) return undefined;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return undefined;
}

// ---------------------------------------------------------------------------
// Server Gate Bootstrapping & Atomic Batch Ticket Helper
// ---------------------------------------------------------------------------
let gateReadyPromise: Promise<void> | null = null;

async function ensureServerGate(): Promise<void> {
  if (gateReadyPromise) return gateReadyPromise;
  gateReadyPromise = (async () => {
    // First probe via a read on admin_vault; if allowed, proof_v2 already exists and matches.
    try {
      await getDoc(doc(db, 'admin_vault', ADMIN_VAULT_KEY));
      return;
    } catch (probeErr: unknown) {
      const code = (probeErr as { code?: string })?.code;
      if (code !== 'permission-denied') {
        gateReadyPromise = null;
        throw probeErr;
      }
    }

    // proof_v2 does not exist yet — create it once
    try {
      await setDoc(doc(db, 'server_gate', 'proof_v2'), {
        keyHash: sha256HexUpper(SERVER_PROOF_SECRET),
        vaultKeyHash: sha256HexUpper(ADMIN_VAULT_KEY),
        dataVaultHash: sha256HexUpper(DATA_VAULT_ID),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastTicketId: 'gate_bootstrap_v2',
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code !== 'permission-denied') {
        gateReadyPromise = null;
        throw err;
      }
    }
  })();
  return gateReadyPromise;
}

function attachTicket(
  batch: ReturnType<typeof writeBatch>,
  targetId: string,
): string {
  const ticketId = generateId('tkt');
  batch.set(doc(db, 'server_tickets', ticketId), {
    proof: SERVER_PROOF_SECRET,
    targetId,
    createdAt: serverTimestamp(),
  });
  return ticketId;
}

interface AdminVaultRecord {
  username: string;
  passwordHash: string;
  passwordSalt: string;
  dataVaultId: string;
}

async function readAdminVault(): Promise<AdminVaultRecord | null> {
  await ensureServerGate();
  const snap = await getDoc(doc(db, 'admin_vault', ADMIN_VAULT_KEY));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    username: String(data.username ?? ''),
    passwordHash: String(data.passwordHash ?? ''),
    passwordSalt: String(data.passwordSalt ?? ''),
    dataVaultId: String(data.dataVaultId ?? DATA_VAULT_ID),
  };
}

let bootstrapCheckDone = false;

async function ensureAdminFromEnvIfPresent(): Promise<AdminVaultRecord | null> {
  const existingVault = await readAdminVault();
  if (existingVault) {
    bootstrapCheckDone = true;
    return existingVault;
  }

  const envUser = process.env.ADMIN_USERNAME?.trim();
  const envPass = process.env.ADMIN_PASSWORD;
  if (!envUser || !envPass || envUser.length < BLUEPRINT_LIMITS.USERNAME_MIN || envPass.length < 1) {
    return null;
  }

  const { hash, salt } = hashPassword(envPass);
  const batch = writeBatch(db);
  const vaultTicket = attachTicket(batch, ADMIN_VAULT_KEY);
  const metaTicket = attachTicket(batch, 'meta');

  batch.set(doc(db, 'admin_vault', ADMIN_VAULT_KEY), {
    username: envUser.slice(0, BLUEPRINT_LIMITS.USERNAME_MAX),
    passwordHash: hash,
    passwordSalt: salt,
    dataVaultId: DATA_VAULT_ID,
    updatedAt: serverTimestamp(),
    lastTicketId: vaultTicket,
  });

  batch.set(doc(db, 'siteSettings', 'meta'), {
    adminConfigured: true,
    updatedAt: serverTimestamp(),
    lastTicketId: metaTicket,
  });

  await batch.commit();
  bootstrapCheckDone = true;
  return {
    username: envUser.slice(0, BLUEPRINT_LIMITS.USERNAME_MAX),
    passwordHash: hash,
    passwordSalt: salt,
    dataVaultId: DATA_VAULT_ID,
  };
}

// ---------------------------------------------------------------------------
// Rate Limiting & Session Management (In-Memory, Server-Side)
// ---------------------------------------------------------------------------
interface AttemptBucket {
  failures: number;
  firstFailureAt: number;
  lockedUntil: number;
}

const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const loginAttempts = new Map<string, AttemptBucket>();

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number; remainingAttempts: number } {
  const now = Date.now();
  const bucket = loginAttempts.get(ip);
  if (!bucket) {
    return { allowed: true, retryAfterSec: 0, remainingAttempts: MAX_FAILED_ATTEMPTS };
  }
  if (bucket.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((bucket.lockedUntil - now) / 1000),
      remainingAttempts: 0,
    };
  }
  if (now - bucket.firstFailureAt > ATTEMPT_WINDOW_MS) {
    loginAttempts.delete(ip);
    return { allowed: true, retryAfterSec: 0, remainingAttempts: MAX_FAILED_ATTEMPTS };
  }
  return {
    allowed: true,
    retryAfterSec: 0,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - bucket.failures),
  };
}

function recordFailedAttempt(ip: string): { locked: boolean; retryAfterSec: number; remainingAttempts: number } {
  const now = Date.now();
  const existing = loginAttempts.get(ip);
  let bucket: AttemptBucket;
  if (!existing || now - existing.firstFailureAt > ATTEMPT_WINDOW_MS) {
    bucket = { failures: 1, firstFailureAt: now, lockedUntil: 0 };
  } else {
    bucket = { ...existing, failures: existing.failures + 1 };
  }

  if (bucket.failures >= MAX_FAILED_ATTEMPTS) {
    bucket.lockedUntil = now + LOCKOUT_DURATION_MS;
    loginAttempts.set(ip, bucket);
    return {
      locked: true,
      retryAfterSec: Math.ceil(LOCKOUT_DURATION_MS / 1000),
      remainingAttempts: 0,
    };
  }

  loginAttempts.set(ip, bucket);
  return {
    locked: false,
    retryAfterSec: 0,
    remainingAttempts: MAX_FAILED_ATTEMPTS - bucket.failures,
  };
}

function clearFailedAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

interface AdminSession {
  tokenHash: string;
  username: string;
  createdAt: number;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const sessions = new Map<string, AdminSession>();

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function createSession(username: string): { token: string; expiresAt: number } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(token);
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;
  sessions.set(tokenHash, { tokenHash, username, createdAt: now, expiresAt });
  return { token, expiresAt };
}

function getBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length >= 32 ? token : null;
}

function getValidSession(req: Request): AdminSession | null {
  const token = getBearerToken(req);
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const session = sessions.get(tokenHash);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(tokenHash);
    return null;
  }
  return session;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const session = getValidSession(req);
  if (!session) {
    res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.' });
    return;
  }
  (req as Request & { adminSession?: AdminSession }).adminSession = session;
  next();
}

// Periodic cleanup of expired sessions & stale rate-limit buckets
setInterval(() => {
  const now = Date.now();
  for (const [key, session] of sessions.entries()) {
    if (session.expiresAt <= now) sessions.delete(key);
  }
  for (const [ip, bucket] of loginAttempts.entries()) {
    if (bucket.lockedUntil <= now && now - bucket.firstFailureAt > ATTEMPT_WINDOW_MS) {
      loginAttempts.delete(ip);
    }
  }
}, 5 * 60 * 1000).unref();

// ---------------------------------------------------------------------------
// Input Sanitizers & Validators (Synchronized with firebase-blueprint.json)
// ---------------------------------------------------------------------------
function sanitizeRoleplayLinks(raw: unknown): { ok: true; links: RoleplayLink[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'Danh sách link Roleplay không hợp lệ.' };
  }
  if (raw.length > BLUEPRINT_LIMITS.RP_LINKS_MAX) {
    return { ok: false, error: `Tối đa ${BLUEPRINT_LIMITS.RP_LINKS_MAX} link Roleplay cho mỗi nhân vật.` };
  }
  const links: RoleplayLink[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Mỗi link Roleplay phải có tên hiển thị và đường dẫn hợp lệ.' };
    }
    const label = String((item as Record<string, unknown>).label ?? '').trim();
    const url = String((item as Record<string, unknown>).url ?? '').trim();
    if (!label && !url) continue;
    if (label.length < 1 || label.length > BLUEPRINT_LIMITS.RP_LABEL_MAX) {
      return { ok: false, error: `Tên nút Roleplay phải từ 1 đến ${BLUEPRINT_LIMITS.RP_LABEL_MAX} ký tự.` };
    }
    if (!isSafeHttpUrl(url) || url.length > BLUEPRINT_LIMITS.RP_URL_MAX) {
      return { ok: false, error: 'Link Roleplay phải bắt đầu bằng https:// hoặc http:// và không quá 500 ký tự.' };
    }
    links.push({ label, url });
  }
  return { ok: true, links };
}

interface ValidatedCharacterPayload {
  name: string;
  genre: string;
  summary: string;
  story: string;
  imageUrl: string;
  roleplayLinks: RoleplayLink[];
  isPinned: boolean;
  isHidden: boolean;
}

function validateCharacterInput(body: unknown): { ok: true; data: ValidatedCharacterPayload } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Dữ liệu nhân vật không hợp lệ.' };
  }
  const b = body as Record<string, unknown>;
  const name = String(b.name ?? '').trim();
  const genre = String(b.genre ?? '').trim();
  const summary = String(b.summary ?? '').trim();
  const story = String(b.story ?? '').trim();
  const imageUrl = String(b.imageUrl ?? '').trim();
  const isPinned = Boolean(b.isPinned);
  const isHidden = Boolean(b.isHidden);

  if (name.length < 1 || name.length > BLUEPRINT_LIMITS.CHAR_NAME_MAX) {
    return { ok: false, error: `Tên nhân vật phải từ 1 đến ${BLUEPRINT_LIMITS.CHAR_NAME_MAX} ký tự.` };
  }
  if (genre.length < 1 || genre.length > BLUEPRINT_LIMITS.CHAR_GENRE_MAX) {
    return { ok: false, error: `Thể loại phải từ 1 đến ${BLUEPRINT_LIMITS.CHAR_GENRE_MAX} ký tự.` };
  }
  if (summary.length > BLUEPRINT_LIMITS.CHAR_SUMMARY_MAX) {
    return { ok: false, error: `Lời giới thiệu ngắn không vượt quá ${BLUEPRINT_LIMITS.CHAR_SUMMARY_MAX} ký tự.` };
  }
  if (story.length > BLUEPRINT_LIMITS.CHAR_STORY_MAX) {
    return { ok: false, error: `Cốt truyện không vượt quá ${BLUEPRINT_LIMITS.CHAR_STORY_MAX} ký tự.` };
  }
  if (imageUrl.length > BLUEPRINT_LIMITS.CHAR_IMAGE_URL_MAX || !isSafeImageUrl(imageUrl)) {
    return { ok: false, error: 'Đường dẫn ảnh phải là liên kết https://, http:// hoặc ảnh đã tải lên.' };
  }

  const linksResult = sanitizeRoleplayLinks(b.roleplayLinks ?? []);
  if (!linksResult.ok) return linksResult;

  return {
    ok: true,
    data: {
      name,
      genre,
      summary,
      story,
      imageUrl,
      roleplayLinks: linksResult.links,
      isPinned,
      isHidden,
    },
  };
}

// ---------------------------------------------------------------------------
// Express Application
// ---------------------------------------------------------------------------
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Security headers (iframe-friendly for AI Studio preview)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

const ALLOWED_MEDIA_MIMES = new Set([
  'image/webp',
  'image/jpeg',
  'image/png',
  'image/gif',
  'video/mp4',
  'video/webm',
]);

const MAX_BG_UPLOAD_BYTES = 6_500_000; // ~6.5 MB (up to 15 chunks x 450KB)
const MEDIA_CHUNK_BYTES = 450_000;

interface CachedMediaEntry {
  mimeType: string;
  buffer: Buffer;
}

const mediaCache = new Map<string, CachedMediaEntry>();
let mediaCacheBytes = 0;
const MAX_MEDIA_CACHE_BYTES = 24 * 1024 * 1024; // 24 MB cap

function putMediaCache(mediaId: string, entry: CachedMediaEntry): void {
  const existing = mediaCache.get(mediaId);
  if (existing) {
    mediaCacheBytes -= existing.buffer.length;
    mediaCache.delete(mediaId);
  }
  if (entry.buffer.length > MAX_MEDIA_CACHE_BYTES) return;
  while (mediaCacheBytes + entry.buffer.length > MAX_MEDIA_CACHE_BYTES && mediaCache.size > 0) {
    const oldestKey = mediaCache.keys().next().value;
    if (!oldestKey) break;
    const oldest = mediaCache.get(oldestKey);
    if (oldest) mediaCacheBytes -= oldest.buffer.length;
    mediaCache.delete(oldestKey);
  }
  mediaCache.set(mediaId, entry);
  mediaCacheBytes += entry.buffer.length;
}

function getMediaCache(mediaId: string): CachedMediaEntry | undefined {
  const found = mediaCache.get(mediaId);
  if (!found) return undefined;
  mediaCache.delete(mediaId);
  mediaCache.set(mediaId, found);
  return found;
}

function matchesMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (mimeType === 'image/webp') {
    return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  if (mimeType === 'image/gif') {
    const hdr = buf.subarray(0, 6).toString('ascii');
    return hdr === 'GIF87a' || hdr === 'GIF89a';
  }
  if (mimeType === 'video/mp4') {
    return buf.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (mimeType === 'video/webm') {
    return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  }
  return false;
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function sanitizeThemeBackground(
  raw: unknown,
  fallback: ThemeBackgroundConfig,
): { ok: true; data: ThemeBackgroundConfig } | { ok: false; error: string } {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const mediaUrl = String(src.mediaUrl ?? fallback.mediaUrl).trim();
  const fallbackImageUrl = String(src.fallbackImageUrl ?? fallback.fallbackImageUrl).trim();

  if (mediaUrl.length > 500 || !isSafeImageUrl(mediaUrl)) {
    return { ok: false, error: 'Đường dẫn hình nền không hợp lệ (chỉ chấp nhận https://, http:// hoặc tệp đã tải lên).' };
  }
  if (fallbackImageUrl.length > 500 || !isSafeImageUrl(fallbackImageUrl)) {
    return { ok: false, error: 'Đường dẫn ảnh nền dự phòng không hợp lệ.' };
  }

  let mediaType: ThemeBackgroundConfig['mediaType'] =
    src.mediaType === 'image' || src.mediaType === 'video' || src.mediaType === 'none'
      ? src.mediaType
      : fallback.mediaType;
  if (!mediaUrl) {
    mediaType = 'none';
  } else if (mediaType === 'none') {
    const lower = mediaUrl.split('?')[0].toLowerCase();
    mediaType = lower.endsWith('.mp4') || lower.endsWith('.webm') ? 'video' : 'image';
  }

  const sizeMode: ThemeBackgroundConfig['sizeMode'] =
    src.sizeMode === 'contain' ? 'contain' : 'cover';

  return {
    ok: true,
    data: {
      mediaType,
      mediaUrl,
      fallbackImageUrl,
      brightness: clampInt(src.brightness, 30, 150, fallback.brightness),
      blur: clampInt(src.blur, 0, 100, fallback.blur),
      overlayOpacity: clampInt(src.overlayOpacity, 0, 90, fallback.overlayOpacity),
      positionX: clampInt(src.positionX, 0, 100, fallback.positionX),
      positionY: clampInt(src.positionY, 0, 100, fallback.positionY),
      sizeMode,
      scale: clampInt(src.scale, 100, 160, fallback.scale),
      motionEnabled: typeof src.motionEnabled === 'boolean' ? src.motionEnabled : fallback.motionEnabled,
      showButterflies: typeof src.showButterflies === 'boolean' ? src.showButterflies : fallback.showButterflies,
      showMusicNotes: typeof src.showMusicNotes === 'boolean' ? src.showMusicNotes : fallback.showMusicNotes,
      showLightParticles: typeof src.showLightParticles === 'boolean' ? src.showLightParticles : fallback.showLightParticles,
      effectSpeed: clampInt(src.effectSpeed, 40, 200, fallback.effectSpeed),
    },
  };
}

// Serve uploaded portraits, logos, GIFs, and MP4/WebM backgrounds with HTTP Range support (iOS Safari compatible)
app.get('/api/media/:mediaId', async (req, res) => {
  const { mediaId } = req.params;
  if (!isValidSafeId(mediaId)) {
    res.status(400).json({ error: 'Mã hình ảnh không hợp lệ.' });
    return;
  }
  try {
    let entry = getMediaCache(mediaId);
    if (!entry) {
      const snap = await getDoc(doc(db, 'media', mediaId));
      if (!snap.exists()) {
        res.status(404).send('Not found');
        return;
      }
      const data = snap.data();
      const mimeType = String(data.mimeType ?? '');
      if (!ALLOWED_MEDIA_MIMES.has(mimeType)) {
        res.status(415).send('Unsupported media type');
        return;
      }

      const chunkCount = typeof data.chunkCount === 'number' ? data.chunkCount : 0;
      let buffer: Buffer;
      if (chunkCount > 0 && chunkCount <= 16) {
        const chunkSnaps = await Promise.all(
          Array.from({ length: chunkCount }, (_, i) =>
            getDoc(doc(db, 'media', mediaId, 'chunks', `c_${i}`)),
          ),
        );
        const parts: Buffer[] = [];
        for (const cSnap of chunkSnaps) {
          if (!cSnap.exists()) {
            res.status(404).send('Media incomplete');
            return;
          }
          parts.push(Buffer.from(String(cSnap.data().dataBase64 ?? ''), 'base64'));
        }
        buffer = Buffer.concat(parts);
      } else {
        buffer = Buffer.from(String(data.dataBase64 ?? ''), 'base64');
      }

      entry = { mimeType, buffer };
      putMediaCache(mediaId, entry);
    }

    const total = entry.buffer.length;
    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    const rangeHeader = req.headers.range;
    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
      const start = startStr ? parseInt(startStr, 10) : 0;
      const end = endStr ? parseInt(endStr, 10) : total - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= total || end < start) {
        res.setHeader('Content-Range', `bytes */${total}`);
        res.status(416).end();
        return;
      }
      const clampedEnd = Math.min(end, total - 1);
      const slice = entry.buffer.subarray(start, clampedEnd + 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${clampedEnd}/${total}`);
      res.setHeader('Content-Length', String(slice.length));
      res.send(slice);
      return;
    }

    res.setHeader('Content-Length', String(total));
    res.send(entry.buffer);
  } catch (err) {
    console.error('Media fetch error:', err);
    res.status(500).send('Failed to load media');
  }
});

// Admin auth status (never reveals passwords or hashes)
app.get('/api/admin/status', async (req, res) => {
  try {
    const vault = await ensureAdminFromEnvIfPresent();
    const session = getValidSession(req);
    const envConfigured = Boolean(process.env.ADMIN_USERNAME?.trim() && process.env.ADMIN_PASSWORD);
    res.json({
      configured: Boolean(vault),
      authenticated: Boolean(session),
      username: session?.username ?? null,
      envConfigured,
    });
  } catch (err) {
    console.error('Admin status error:', err);
    res.status(500).json({ error: 'Không thể kiểm tra trạng thái quản trị.' });
  }
});

// One-time first-run admin setup (active only when env vars are unset & vault doesn't exist)
app.post('/api/admin/setup', async (req, res) => {
  try {
    const existingVault = await ensureAdminFromEnvIfPresent();
    if (existingVault) {
      res.status(409).json({ error: 'Tài khoản quản trị đã được thiết lập trước đó.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const username = String(body.username ?? '').trim();
    const password = String(body.password ?? '');

    if (username.length < BLUEPRINT_LIMITS.USERNAME_MIN || username.length > BLUEPRINT_LIMITS.USERNAME_MAX) {
      res.status(400).json({ error: `Tên tài khoản phải từ ${BLUEPRINT_LIMITS.USERNAME_MIN} đến ${BLUEPRINT_LIMITS.USERNAME_MAX} ký tự.` });
      return;
    }
    if (password.length < BLUEPRINT_LIMITS.PASSWORD_MIN || password.length > BLUEPRINT_LIMITS.PASSWORD_MAX) {
      res.status(400).json({ error: `Mật khẩu phải từ ${BLUEPRINT_LIMITS.PASSWORD_MIN} đến ${BLUEPRINT_LIMITS.PASSWORD_MAX} ký tự.` });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const batch = writeBatch(db);
    const vaultTicket = attachTicket(batch, ADMIN_VAULT_KEY);
    const metaTicket = attachTicket(batch, 'meta');

    batch.set(doc(db, 'admin_vault', ADMIN_VAULT_KEY), {
      username,
      passwordHash: hash,
      passwordSalt: salt,
      dataVaultId: DATA_VAULT_ID,
      updatedAt: serverTimestamp(),
      lastTicketId: vaultTicket,
    });

    batch.set(doc(db, 'siteSettings', 'meta'), {
      adminConfigured: true,
      updatedAt: serverTimestamp(),
      lastTicketId: metaTicket,
    });

    await batch.commit();
    const { token, expiresAt } = createSession(username);
    res.status(201).json({ token, username, expiresAt });
  } catch (err) {
    console.error('Admin setup error:', err);
    res.status(500).json({ error: 'Không thể khởi tạo tài khoản quản trị.' });
  }
});

// Server-side Admin login with rate limiting
app.post('/api/admin/login', async (req, res) => {
  const ip = getClientIp(req);
  const limitStatus = checkRateLimit(ip);
  if (!limitStatus.allowed) {
    const mins = Math.ceil(limitStatus.retryAfterSec / 60);
    res.status(429).json({
      error: `Bạn đã nhập sai quá số lần cho phép. Vui lòng thử lại sau khoảng ${mins} phút.`,
      retryAfterSec: limitStatus.retryAfterSec,
    });
    return;
  }

  try {
    const vault = await ensureAdminFromEnvIfPresent();
    if (!vault) {
      res.status(400).json({
        error: 'Chưa có tài khoản quản trị. Vui lòng thiết lập tài khoản ban đầu.',
        needsSetup: true,
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const username = String(body.username ?? '').trim();
    const password = String(body.password ?? '');

    if (!username || !password) {
      res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên tài khoản và mật khẩu.' });
      return;
    }

    const userMatches = timingSafeTextEqual(username, vault.username);
    const passMatches = verifyPassword(password, vault.passwordHash, vault.passwordSalt);

    if (!userMatches || !passMatches) {
      const failResult = recordFailedAttempt(ip);
      if (failResult.locked) {
        const mins = Math.ceil(failResult.retryAfterSec / 60);
        res.status(429).json({
          error: `Sai thông tin đăng nhập quá ${MAX_FAILED_ATTEMPTS} lần. Tài khoản tạm khóa trong ${mins} phút.`,
          retryAfterSec: failResult.retryAfterSec,
        });
        return;
      }
      res.status(401).json({
        error: `Tên tài khoản hoặc mật khẩu không đúng. Còn ${failResult.remainingAttempts} lần thử.`,
        remainingAttempts: failResult.remainingAttempts,
      });
      return;
    }

    clearFailedAttempts(ip);
    const { token, expiresAt } = createSession(vault.username);
    res.json({ token, username: vault.username, expiresAt });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({ error: 'Đã xảy ra lỗi khi xác thực đăng nhập.' });
  }
});

// Admin logout
app.post('/api/admin/logout', (req, res) => {
  const token = getBearerToken(req);
  if (token) {
    sessions.delete(hashSessionToken(token));
  }
  res.json({ ok: true });
});

// Change admin password (persisted in Firestore admin_vault)
app.post('/api/admin/change-password', requireAdmin, async (req, res) => {
  const ip = getClientIp(req);
  const limitStatus = checkRateLimit(ip);
  if (!limitStatus.allowed) {
    res.status(429).json({
      error: 'Quá nhiều lần nhập sai mật khẩu. Vui lòng thử lại sau ít phút.',
      retryAfterSec: limitStatus.retryAfterSec,
    });
    return;
  }

  try {
    const vault = await readAdminVault();
    if (!vault) {
      res.status(404).json({ error: 'Không tìm thấy hồ sơ quản trị.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const currentPassword = String(body.currentPassword ?? '');
    const newPassword = String(body.newPassword ?? '');

    if (!currentPassword || !verifyPassword(currentPassword, vault.passwordHash, vault.passwordSalt)) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Mật khẩu hiện tại không chính xác.' });
      return;
    }
    if (newPassword.length < BLUEPRINT_LIMITS.PASSWORD_MIN || newPassword.length > BLUEPRINT_LIMITS.PASSWORD_MAX) {
      res.status(400).json({
        error: `Mật khẩu mới phải từ ${BLUEPRINT_LIMITS.PASSWORD_MIN} đến ${BLUEPRINT_LIMITS.PASSWORD_MAX} ký tự.`,
      });
      return;
    }

    clearFailedAttempts(ip);
    const { hash, salt } = hashPassword(newPassword);
    const batch = writeBatch(db);
    const ticketId = attachTicket(batch, ADMIN_VAULT_KEY);

    batch.update(doc(db, 'admin_vault', ADMIN_VAULT_KEY), {
      username: vault.username,
      passwordHash: hash,
      passwordSalt: salt,
      updatedAt: serverTimestamp(),
      lastTicketId: ticketId,
    });

    await batch.commit();

    // Rotate active sessions so old tokens are invalidated
    sessions.clear();
    const { token, expiresAt } = createSession(vault.username);
    res.json({ ok: true, token, username: vault.username, expiresAt });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Không thể cập nhật mật khẩu lúc này.' });
  }
});

// Upload compressed 1:1 image from device to Firestore /media/{mediaId}
app.post('/api/admin/media', requireAdmin, async (req, res) => {
  try {
    await ensureServerGate();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const mimeType = String(body.mimeType ?? '').trim();
    const dataBase64 = String(body.dataBase64 ?? '').trim();

    if (!['image/webp', 'image/jpeg', 'image/png'].includes(mimeType)) {
      res.status(400).json({ error: 'Chỉ hỗ trợ định dạng ảnh WebP, JPEG hoặc PNG.' });
      return;
    }
    if (dataBase64.length < 16 || dataBase64.length > 650000 || !/^[A-Za-z0-9+/=]+$/.test(dataBase64)) {
      res.status(400).json({ error: 'Ảnh tải lên vượt quá dung lượng cho phép hoặc không hợp lệ.' });
      return;
    }

    const rawBytes = Buffer.from(dataBase64, 'base64').length;
    if (rawBytes < 16 || rawBytes > 500000) {
      res.status(400).json({ error: 'Ảnh sau khi nén phải nhỏ hơn 500KB.' });
      return;
    }

    const mediaId = generateId('img');
    const batch = writeBatch(db);
    const ticketId = attachTicket(batch, mediaId);

    batch.set(doc(db, 'media', mediaId), {
      mimeType,
      dataBase64,
      sizeBytes: rawBytes,
      isPublic: true,
      createdAt: serverTimestamp(),
      lastTicketId: ticketId,
    });

    await batch.commit();
    res.status(201).json({
      mediaId,
      url: `/api/media/${mediaId}`,
    });
  } catch (err) {
    console.error('Media upload error:', err);
    res.status(500).json({ error: 'Không thể lưu ảnh tải lên.' });
  }
});

// Admin: Get all characters (including hidden, excluding deleted)
app.get('/api/admin/characters', requireAdmin, async (_req, res) => {
  try {
    await ensureServerGate();
    const snap = await getDocs(
      query(collection(db, 'character_vault', DATA_VAULT_ID, 'items'), limit(200)),
    );
    const items: AdminCharacter[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (d.isDeleted === true) return;
      items.push({
        id: docSnap.id,
        name: String(d.name ?? ''),
        genre: String(d.genre ?? ''),
        summary: String(d.summary ?? ''),
        story: String(d.story ?? ''),
        imageUrl: String(d.imageUrl ?? ''),
        roleplayLinks: Array.isArray(d.roleplayLinks)
          ? d.roleplayLinks.map((l: Record<string, unknown>) => ({
              label: String(l.label ?? ''),
              url: String(l.url ?? ''),
            }))
          : [],
        isPinned: Boolean(d.isPinned),
        isHidden: Boolean(d.isHidden),
        isDeleted: false,
        createdAt: formatTimestamp(d.createdAt),
        updatedAt: formatTimestamp(d.updatedAt),
      });
    });

    items.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
    });

    res.json({ characters: items });
  } catch (err) {
    console.error('List admin characters error:', err);
    res.status(500).json({ error: 'Không thể tải danh sách nhân vật.' });
  }
});

// Admin: Create new character (atomically syncs character_vault + public characters)
app.post('/api/admin/characters', requireAdmin, async (req, res) => {
  const validated = validateCharacterInput(req.body);
  if (!validated.ok) {
    res.status(400).json({ error: validated.error });
    return;
  }

  try {
    await ensureServerGate();
    const charId = generateId('char');
    const batch = writeBatch(db);
    const ticketId = attachTicket(batch, charId);
    const payload = validated.data;

    batch.set(doc(db, 'character_vault', DATA_VAULT_ID, 'items', charId), {
      name: payload.name,
      genre: payload.genre,
      summary: payload.summary,
      story: payload.story,
      imageUrl: payload.imageUrl,
      roleplayLinks: payload.roleplayLinks,
      isPinned: payload.isPinned,
      isHidden: payload.isHidden,
      isDeleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastTicketId: ticketId,
    });

    batch.set(doc(db, 'characters', charId), {
      name: payload.name,
      genre: payload.genre,
      summary: payload.summary,
      story: payload.story,
      imageUrl: payload.imageUrl,
      roleplayLinks: payload.roleplayLinks,
      isPinned: payload.isPinned,
      isVisible: !payload.isHidden,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastTicketId: ticketId,
    });

    await batch.commit();
    res.status(201).json({
      character: {
        id: charId,
        ...payload,
        isDeleted: false,
      },
    });
  } catch (err) {
    console.error('Create character error:', err);
    res.status(500).json({ error: 'Không thể tạo nhân vật mới.' });
  }
});

// Admin: Update character
app.put('/api/admin/characters/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  if (!isValidSafeId(id)) {
    res.status(400).json({ error: 'Mã nhân vật không hợp lệ.' });
    return;
  }
  const validated = validateCharacterInput(req.body);
  if (!validated.ok) {
    res.status(400).json({ error: validated.error });
    return;
  }

  try {
    await ensureServerGate();
    const vaultRef = doc(db, 'character_vault', DATA_VAULT_ID, 'items', id);
    const existingSnap = await getDoc(vaultRef);
    if (!existingSnap.exists() || existingSnap.data().isDeleted === true) {
      res.status(404).json({ error: 'Không tìm thấy nhân vật cần chỉnh sửa.' });
      return;
    }

    const batch = writeBatch(db);
    const ticketId = attachTicket(batch, id);
    const payload = validated.data;

    batch.update(vaultRef, {
      name: payload.name,
      genre: payload.genre,
      summary: payload.summary,
      story: payload.story,
      imageUrl: payload.imageUrl,
      roleplayLinks: payload.roleplayLinks,
      isPinned: payload.isPinned,
      isHidden: payload.isHidden,
      isDeleted: false,
      updatedAt: serverTimestamp(),
      lastTicketId: ticketId,
    });

    batch.update(doc(db, 'characters', id), {
      name: payload.name,
      genre: payload.genre,
      summary: payload.summary,
      story: payload.story,
      imageUrl: payload.imageUrl,
      roleplayLinks: payload.roleplayLinks,
      isPinned: payload.isPinned,
      isVisible: !payload.isHidden,
      updatedAt: serverTimestamp(),
      lastTicketId: ticketId,
    });

    await batch.commit();
    res.json({
      character: {
        id,
        ...payload,
        isDeleted: false,
      },
    });
  } catch (err) {
    console.error('Update character error:', err);
    res.status(500).json({ error: 'Không thể cập nhật nhân vật.' });
  }
});

// Admin: Quick toggle pin / hide flags
app.patch('/api/admin/characters/:id/flags', requireAdmin, async (req, res) => {
  const { id } = req.params;
  if (!isValidSafeId(id)) {
    res.status(400).json({ error: 'Mã nhân vật không hợp lệ.' });
    return;
  }

  try {
    await ensureServerGate();
    const vaultRef = doc(db, 'character_vault', DATA_VAULT_ID, 'items', id);
    const existingSnap = await getDoc(vaultRef);
    if (!existingSnap.exists() || existingSnap.data().isDeleted === true) {
      res.status(404).json({ error: 'Không tìm thấy nhân vật.' });
      return;
    }

    const prev = existingSnap.data();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const isPinned = typeof body.isPinned === 'boolean' ? body.isPinned : Boolean(prev.isPinned);
    const isHidden = typeof body.isHidden === 'boolean' ? body.isHidden : Boolean(prev.isHidden);

    const batch = writeBatch(db);
    const ticketId = attachTicket(batch, id);

    batch.update(vaultRef, {
      isPinned,
      isHidden,
      updatedAt: serverTimestamp(),
      lastTicketId: ticketId,
    });

    batch.update(doc(db, 'characters', id), {
      isPinned,
      isVisible: !isHidden,
      updatedAt: serverTimestamp(),
      lastTicketId: ticketId,
    });

    await batch.commit();
    res.json({ ok: true, id, isPinned, isHidden });
  } catch (err) {
    console.error('Toggle flags error:', err);
    res.status(500).json({ error: 'Không thể cập nhật trạng thái nhân vật.' });
  }
});

// Admin: Soft-delete character & hide/scrub from public collection
app.delete('/api/admin/characters/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  if (!isValidSafeId(id)) {
    res.status(400).json({ error: 'Mã nhân vật không hợp lệ.' });
    return;
  }

  try {
    await ensureServerGate();
    const vaultRef = doc(db, 'character_vault', DATA_VAULT_ID, 'items', id);
    const existingSnap = await getDoc(vaultRef);
    if (!existingSnap.exists()) {
      res.status(404).json({ error: 'Không tìm thấy nhân vật.' });
      return;
    }

    const batch = writeBatch(db);
    const ticketId = attachTicket(batch, id);

    batch.update(vaultRef, {
      isHidden: true,
      isPinned: false,
      isDeleted: true,
      updatedAt: serverTimestamp(),
      lastTicketId: ticketId,
    });

    batch.update(doc(db, 'characters', id), {
      name: 'Removed',
      genre: 'Removed',
      summary: '',
      story: '',
      imageUrl: '',
      roleplayLinks: [],
      isPinned: false,
      isVisible: false,
      updatedAt: serverTimestamp(),
      lastTicketId: ticketId,
    });

    await batch.commit();
    res.json({ ok: true, id });
  } catch (err) {
    console.error('Delete character error:', err);
    res.status(500).json({ error: 'Không thể xóa nhân vật.' });
  }
});

// Admin: Get site settings
app.get('/api/admin/settings', requireAdmin, async (_req, res) => {
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'main'));
    if (!snap.exists()) {
      res.json({ settings: DEFAULT_SITE_SETTINGS });
      return;
    }
    const d = snap.data();
    const settings: SiteSettings = {
      title: String(d.title ?? DEFAULT_SITE_SETTINGS.title),
      subtitle: String(d.subtitle ?? DEFAULT_SITE_SETTINGS.subtitle),
      slogan: String(d.slogan ?? DEFAULT_SITE_SETTINGS.slogan),
      introduction: String(d.introduction ?? DEFAULT_SITE_SETTINGS.introduction),
      logoUrl: String(d.logoUrl ?? ''),
      updatedAt: formatTimestamp(d.updatedAt),
    };
    res.json({ settings });
  } catch (err) {
    console.error('Get site settings error:', err);
    res.status(500).json({ error: 'Không thể tải cấu hình website.' });
  }
});

// Admin: Update site settings (logo, title, subtitle, slogan, introduction)
app.put('/api/admin/settings', requireAdmin, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const title = String(body.title ?? '').trim();
  const subtitle = String(body.subtitle ?? '').trim();
  const slogan = String(body.slogan ?? '').trim();
  const introduction = String(body.introduction ?? '').trim();
  const logoUrl = String(body.logoUrl ?? '').trim();

  if (title.length < 1 || title.length > BLUEPRINT_LIMITS.TITLE_MAX) {
    res.status(400).json({ error: `Tên website phải từ 1 đến ${BLUEPRINT_LIMITS.TITLE_MAX} ký tự.` });
    return;
  }
  if (subtitle.length > BLUEPRINT_LIMITS.SUBTITLE_MAX) {
    res.status(400).json({ error: `Phụ đề không vượt quá ${BLUEPRINT_LIMITS.SUBTITLE_MAX} ký tự.` });
    return;
  }
  if (slogan.length > BLUEPRINT_LIMITS.SLOGAN_MAX) {
    res.status(400).json({ error: `Slogan không vượt quá ${BLUEPRINT_LIMITS.SLOGAN_MAX} ký tự.` });
    return;
  }
  if (introduction.length > BLUEPRINT_LIMITS.INTRO_MAX) {
    res.status(400).json({ error: `Lời giới thiệu không vượt quá ${BLUEPRINT_LIMITS.INTRO_MAX} ký tự.` });
    return;
  }
  if (logoUrl.length > BLUEPRINT_LIMITS.LOGO_URL_MAX || !isSafeImageUrl(logoUrl)) {
    res.status(400).json({ error: 'Đường dẫn logo không hợp lệ.' });
    return;
  }

  try {
    await ensureServerGate();
    const settingsRef = doc(db, 'siteSettings', 'main');
    const snap = await getDoc(settingsRef);
    const batch = writeBatch(db);
    const ticketId = attachTicket(batch, 'main');

    const payload = {
      title,
      subtitle,
      slogan,
      introduction,
      logoUrl,
      updatedAt: serverTimestamp(),
      lastTicketId: ticketId,
    };

    if (snap.exists()) {
      batch.update(settingsRef, payload);
    } else {
      batch.set(settingsRef, payload);
    }

    await batch.commit();
    res.json({
      settings: { title, subtitle, slogan, introduction, logoUrl },
    });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Không thể lưu cấu hình website.' });
  }
});

// Admin: Upload custom background media (JPG, PNG, WebP, GIF, MP4, WebM) stored via Firestore
app.post(
  '/api/admin/background-media',
  requireAdmin,
  express.raw({
    type: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm'],
    limit: '7mb',
  }),
  async (req, res) => {
    try {
      await ensureServerGate();
      const rawContentType = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_MEDIA_MIMES.has(rawContentType)) {
        res.status(400).json({ error: 'Chỉ hỗ trợ tệp JPG, PNG, WebP, GIF, MP4 hoặc WebM.' });
        return;
      }

      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length < 16) {
        res.status(400).json({ error: 'Tệp tải lên rỗng hoặc không hợp lệ.' });
        return;
      }
      if (buf.length > MAX_BG_UPLOAD_BYTES) {
        res.status(413).json({
          error: 'Tệp vượt quá giới hạn 6.5 MB cho lưu trữ trực tiếp. Hãy nén gọn hơn hoặc dán đường dẫn hình nền (URL).',
        });
        return;
      }
      if (!matchesMagicBytes(buf, rawContentType)) {
        res.status(400).json({ error: 'Nội dung tệp không khớp với định dạng ảnh hoặc video được hỗ trợ.' });
        return;
      }

      const mediaId = generateId('bg');
      if (buf.length <= MEDIA_CHUNK_BYTES) {
        const batch = writeBatch(db);
        const ticketId = attachTicket(batch, mediaId);
        batch.set(doc(db, 'media', mediaId), {
          mimeType: rawContentType,
          dataBase64: buf.toString('base64'),
          chunkCount: 0,
          sizeBytes: buf.length,
          isPublic: true,
          createdAt: serverTimestamp(),
          lastTicketId: ticketId,
        });
        await batch.commit();
      } else {
        const chunks: Buffer[] = [];
        for (let offset = 0; offset < buf.length; offset += MEDIA_CHUNK_BYTES) {
          chunks.push(buf.subarray(offset, Math.min(offset + MEDIA_CHUNK_BYTES, buf.length)));
        }
        if (chunks.length > 16) {
          res.status(413).json({ error: 'Tệp quá lớn để lưu trực tiếp. Vui lòng nén nhỏ hơn 6.5 MB hoặc dùng đường dẫn URL.' });
          return;
        }

        // Write chunks in small atomic batches (2 chunks per batch to stay well under rule read limits)
        for (let i = 0; i < chunks.length; i += 2) {
          const chunkBatch = writeBatch(db);
          const ticketId = attachTicket(chunkBatch, mediaId);
          for (let j = i; j < Math.min(i + 2, chunks.length); j++) {
            chunkBatch.set(doc(db, 'media', mediaId, 'chunks', `c_${j}`), {
              index: j,
              dataBase64: chunks[j].toString('base64'),
              createdAt: serverTimestamp(),
              lastTicketId: ticketId,
            });
          }
          await chunkBatch.commit();
        }

        const manifestBatch = writeBatch(db);
        const manifestTicket = attachTicket(manifestBatch, mediaId);
        manifestBatch.set(doc(db, 'media', mediaId), {
          mimeType: rawContentType,
          dataBase64: '',
          chunkCount: chunks.length,
          sizeBytes: buf.length,
          isPublic: true,
          createdAt: serverTimestamp(),
          lastTicketId: manifestTicket,
        });
        await manifestBatch.commit();
      }

      putMediaCache(mediaId, { mimeType: rawContentType, buffer: buf });
      res.status(201).json({
        mediaId,
        url: `/api/media/${mediaId}`,
        mediaType: rawContentType.startsWith('video/') ? 'video' : 'image',
        mimeType: rawContentType,
        sizeBytes: buf.length,
      });
    } catch (err) {
      console.error('Background media upload error:', err);
      res.status(500).json({ error: 'Không thể tải tệp hình nền lên lúc này.' });
    }
  },
);

// Admin: Get background customization settings
app.get('/api/admin/backgrounds', requireAdmin, async (_req, res) => {
  try {
    const snap = await getDoc(doc(db, 'siteSettings', 'backgrounds'));
    if (!snap.exists()) {
      res.json({ backgrounds: DEFAULT_BACKGROUND_SETTINGS });
      return;
    }
    const d = snap.data();
    const lightRes = sanitizeThemeBackground(d.light, DEFAULT_LIGHT_BACKGROUND);
    const darkRes = sanitizeThemeBackground(d.dark, DEFAULT_DARK_BACKGROUND);
    const backgrounds: BackgroundSettings = {
      light: lightRes.ok ? lightRes.data : DEFAULT_LIGHT_BACKGROUND,
      dark: darkRes.ok ? darkRes.data : DEFAULT_DARK_BACKGROUND,
      updatedAt: formatTimestamp(d.updatedAt),
    };
    res.json({ backgrounds });
  } catch (err) {
    console.error('Get backgrounds error:', err);
    res.status(500).json({ error: 'Không thể tải cấu hình hình nền.' });
  }
});

// Admin: Update background customization settings (synced to all visitors via Firestore)
app.put('/api/admin/backgrounds', requireAdmin, async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const lightCheck = sanitizeThemeBackground(body.light, DEFAULT_LIGHT_BACKGROUND);
  if (!lightCheck.ok) {
    res.status(400).json({ error: `Chế độ sáng: ${lightCheck.error}` });
    return;
  }
  const darkCheck = sanitizeThemeBackground(body.dark, DEFAULT_DARK_BACKGROUND);
  if (!darkCheck.ok) {
    res.status(400).json({ error: `Chế độ tối: ${darkCheck.error}` });
    return;
  }

  try {
    await ensureServerGate();
    const ref = doc(db, 'siteSettings', 'backgrounds');
    const snap = await getDoc(ref);
    const batch = writeBatch(db);
    const ticketId = attachTicket(batch, 'backgrounds');

    const payload = {
      light: lightCheck.data,
      dark: darkCheck.data,
      updatedAt: serverTimestamp(),
      lastTicketId: ticketId,
    };

    if (snap.exists()) {
      batch.update(ref, payload);
    } else {
      batch.set(ref, payload);
    }

    await batch.commit();
    res.json({
      backgrounds: {
        light: lightCheck.data,
        dark: darkCheck.data,
      },
    });
  } catch (err) {
    console.error('Update backgrounds error:', err);
    res.status(500).json({ error: 'Không thể lưu cấu hình hình nền.' });
  }
});

// ---------------------------------------------------------------------------
// Frontend Serving (Vite Dev Middleware vs Production Static Dist)
// ---------------------------------------------------------------------------
async function startServer() {
  // Warm up server gate and env bootstrap non-blockingly
  ensureAdminFromEnvIfPresent().catch((err) => {
    console.error('Initial admin bootstrap check note:', err?.message ?? err);
  });

  // Return clean JSON 404 for unmatched API endpoints
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Không tìm thấy endpoint API.' });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Twilight Whisper server listening on http://0.0.0.0:${PORT} (bootstrapCheckDone=${bootstrapCheckDone})`);
  });
}

startServer();
