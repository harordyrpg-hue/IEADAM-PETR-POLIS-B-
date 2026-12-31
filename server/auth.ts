import crypto from 'crypto';
import type { Request, Response } from 'express';

export const SESSION_COOKIE_NAME = 'ptb_session';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
export const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

const LOGIN_RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const LOGIN_RATE_MAX_FAILURES = 5;
const LOGIN_RATE_LOCK_MS = 15 * 60 * 1000; // 15 minutes

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export const MIN_PASSWORD_LENGTH = 8;

export interface PasswordAuditEntry {
  action: 'first_access' | 'super_admin_set_password' | 'super_admin_reset_first_access';
  at: string;
  ip: string;
  byEmail: string;
  byUid: string;
  byRole: string;
}

export interface SessionPayload {
  uid: string;
  email: string;
  name: string;
  role: 'super_admin' | 'media_admin' | 'media_member' | 'secretaria';
  roleLabel: string;
  canManageChurchPage: boolean;
  canManageFinances: boolean;
  canCreateAlbums: boolean;
  iat: number;
  exp: number;
}

export function getSuperAdminEmailSet(): Set<string> {
  const raw = String(process.env.SUPER_ADMIN_EMAILS || '');
  const list = raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set(list);
}

export function isSuperAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return getSuperAdminEmailSet().has(email.trim().toLowerCase());
}

function getSessionSecret(): string {
  const fromEnv = String(process.env.AUTH_SESSION_SECRET || '').trim();
  if (fromEnv) return fromEnv;
  return EPHEMERAL_SESSION_SECRET;
}

export function isSecureRequest(req: Request): boolean {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.NODE_ENV === 'production') return true;
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (proto === 'https') return true;
  return false;
}

export function parseCookies(cookieHeader?: string | string[]): Record<string, string> {
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : String(cookieHeader || '');
  const cookies: Record<string, string> = {};
  if (!raw) return cookies;

  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function signSessionToken(
  user: {
    uid: string;
    email: string;
    name?: string;
    role: string;
    roleLabel?: string;
    canManageChurchPage?: boolean;
    canManageFinances?: boolean;
    canCreateAlbums?: boolean;
    mustChangePassword?: boolean;
  }
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const email = String(user.email || '').trim().toLowerCase();
  const isEnvSuperAdmin = isSuperAdminEmail(email);
  const normalizedRole = isEnvSuperAdmin
    ? 'super_admin'
    : user.role === 'super_admin' ||
      user.role === 'media_admin' ||
      user.role === 'secretaria' ||
      user.role === 'media_member'
    ? user.role
    : 'media_member';

  const payload: SessionPayload = {
    uid: String(user.uid || ''),
    email,
    name: String(user.name || email || 'Membro'),
    role: normalizedRole,
    roleLabel: isEnvSuperAdmin
      ? 'Super Administrador'
      : String(user.roleLabel || normalizedRole),
    canManageChurchPage: isEnvSuperAdmin ? true : Boolean(user.canManageChurchPage),
    canManageFinances: isEnvSuperAdmin ? true : Boolean(user.canManageFinances),
    canCreateAlbums: isEnvSuperAdmin || normalizedRole === 'super_admin' ? true : user.canCreateAlbums !== false,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig || token.indexOf('.', dotIdx + 1) !== -1) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed !== 'object' || !parsed.uid || !parsed.email || !parsed.exp) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (nowSec >= parsed.exp) return null;
    if (isSuperAdminEmail(parsed.email)) {
      parsed.role = 'super_admin';
      parsed.roleLabel = 'Super Administrador';
      parsed.canManageChurchPage = true;
      parsed.canManageFinances = true;
      parsed.canCreateAlbums = true;
    } else if (parsed.canCreateAlbums === undefined) {
      parsed.canCreateAlbums = true;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isSecureRequest(req),
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: isSecureRequest(req),
    sameSite: 'lax',
    path: '/',
  });
}

export function readSessionFromRequest(req: Request): SessionPayload | null {
  const cookies = parseCookies(req.headers.cookie);
  return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
}

export function hashScryptPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyAnyPassword(
  password: string,
  storedHash?: string | null
): { valid: boolean; needsUpgrade: boolean } {
  if (!storedHash || typeof storedHash !== 'string') {
    return { valid: false, needsUpgrade: false };
  }

  // Legacy browser format: v1:<salt>:<sha256_hex>
  if (storedHash.startsWith('v1:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return { valid: false, needsUpgrade: false };
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex || !/^[0-9a-f]+$/i.test(expectedHex)) {
      return { valid: false, needsUpgrade: false };
    }
    const actualHex = crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
    const a = Buffer.from(actualHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length !== b.length) return { valid: false, needsUpgrade: false };
    const valid = crypto.timingSafeEqual(a, b);
    return { valid, needsUpgrade: valid };
  }

  // Server scrypt format: <salt>:<scrypt_64byte_hex>
  const parts = storedHash.split(':');
  if (parts.length !== 2) return { valid: false, needsUpgrade: false };
  const [salt, keyHex] = parts;
  if (!salt || !keyHex || !/^[0-9a-f]+$/i.test(keyHex)) {
    return { valid: false, needsUpgrade: false };
  }
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return { valid: false, needsUpgrade: false };
  return { valid: crypto.timingSafeEqual(derived, keyBuf), needsUpgrade: false };
}

export function isUserFirstAccessPending(raw: any): boolean {
  if (!raw) return true;
  if (raw.firstAccessPending === true) return true;
  if (raw.firstAccessPending === false && Boolean(raw.passwordHash)) return false;
  if (!raw.passwordHash) return true;
  if (raw.firstAccessVersion !== 2) return true;
  return false;
}

export function sanitizePublicUser(raw: any, fallbackId?: string) {
  if (!raw) return raw;
  const {
    passwordHash: _ph,
    initialPasswordHash: _iph,
    secretariaRoleAssigned: _sra,
    ...safe
  } = raw;
  const email = String(safe.email || '').trim().toLowerCase();
  const uid = String(safe.uid || safe.id || fallbackId || '');
  const envSuper = isSuperAdminEmail(email);
  const pending = isUserFirstAccessPending(raw);
  return {
    ...safe,
    uid,
    id: String(safe.id || uid),
    email,
    firstAccessPending: pending,
    passwordSetOnce: !pending,
    mustChangePassword: false,
    canCreateAlbums:
      envSuper || safe.role === 'super_admin' ? true : safe.canCreateAlbums !== false,
    ...(envSuper
      ? {
          role: 'super_admin',
          roleLabel: 'Super Administrador',
          canManageChurchPage: true,
          canManageFinances: true,
          canCreateAlbums: true,
        }
      : {}),
  };
}

// ==========================================
// LOGIN RATE LIMITER (5 errors / 10m -> 15m block, per email AND per IP)
// ==========================================
interface RateEntry {
  failures: number[];
  blockedUntil: number;
}

const loginRateMap = new Map<string, RateEntry>();

export function getClientIp(req: Request): string {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (fwd) return fwd;
  return String(req.socket?.remoteAddress || req.ip || 'unknown').trim() || 'unknown';
}

function pruneEntry(entry: RateEntry, now: number) {
  entry.failures = entry.failures.filter((ts) => now - ts < LOGIN_RATE_WINDOW_MS);
  if (entry.blockedUntil && entry.blockedUntil <= now) {
    entry.blockedUntil = 0;
  }
}

export function checkLoginRateLimit(
  email: string,
  ip: string
): { allowed: boolean; retryAfterSec: number; message?: string } {
  const now = Date.now();
  const keys = [`email:${email.trim().toLowerCase()}`, `ip:${ip}`];

  let maxBlockedUntil = 0;
  for (const key of keys) {
    const entry = loginRateMap.get(key);
    if (!entry) continue;
    pruneEntry(entry, now);
    if (entry.blockedUntil > maxBlockedUntil) {
      maxBlockedUntil = entry.blockedUntil;
    }
    if (entry.failures.length === 0 && !entry.blockedUntil) {
      loginRateMap.delete(key);
    }
  }

  if (maxBlockedUntil > now) {
    const retryAfterSec = Math.max(1, Math.ceil((maxBlockedUntil - now) / 1000));
    const retryMins = Math.max(1, Math.ceil(retryAfterSec / 60));
    return {
      allowed: false,
      retryAfterSec,
      message: `Muitas tentativas de login incorretas. Por segurança, aguarde ${retryMins} minuto(s) e tente novamente.`,
    };
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(email: string, ip: string): void {
  const now = Date.now();
  const keys = [`email:${email.trim().toLowerCase()}`, `ip:${ip}`];

  for (const key of keys) {
    let entry = loginRateMap.get(key);
    if (!entry) {
      entry = { failures: [], blockedUntil: 0 };
      loginRateMap.set(key, entry);
    }
    pruneEntry(entry, now);
    entry.failures.push(now);
    if (entry.failures.length >= LOGIN_RATE_MAX_FAILURES) {
      entry.blockedUntil = now + LOGIN_RATE_LOCK_MS;
    }
  }

  // Keep memory bounded under sustained scanning
  if (loginRateMap.size > 5000) {
    for (const [k, e] of loginRateMap.entries()) {
      pruneEntry(e, now);
      if (e.failures.length === 0 && !e.blockedUntil) {
        loginRateMap.delete(k);
      }
    }
  }
}

export function clearLoginFailures(email: string): void {
  loginRateMap.delete(`email:${email.trim().toLowerCase()}`);
}

export function resetRateLimitForTests(): void {
  loginRateMap.clear();
}

// ==========================================
// ROLE & PERMISSION CHECKS
// ==========================================
export function userIsSuperAdmin(user: SessionPayload | null): boolean {
  if (!user) return false;
  return user.role === 'super_admin' || isSuperAdminEmail(user.email);
}

export function userIsAdmin(user: SessionPayload | null): boolean {
  if (!user) return false;
  return userIsSuperAdmin(user) || user.role === 'media_admin';
}

export function userCanManageFinances(user: SessionPayload | null): boolean {
  if (!user) return false;
  return userIsSuperAdmin(user) || Boolean(user.canManageFinances);
}

export function userCanManageChurchPage(user: SessionPayload | null): boolean {
  if (!user) return false;
  return userIsSuperAdmin(user) || Boolean(user.canManageChurchPage);
}

export const PUBLIC_READ_COLLECTIONS = new Set([
  'church_settings',
  'church_announcements',
  'church_events',
  'church_articles',
  'church_albums',
  'church_downloads',
  'public_events',
  'baptism_settings',
  'confra_settings',
  'media_survey_settings',
  'future_projects_survey_settings',
  'christmas_animation_settings',
  'confra_photo_events',
  'confra_gallery_photos',
  'confra_gallery_photo_files',
]);

export const PUBLIC_CREATE_COLLECTIONS = new Set([
  'event_registrations',
  'baptism_registrations',
  'confra_registrations',
  'media_survey_responses',
  'future_projects_survey_responses',
  'christmas_animation_views',
]);

export function checkCollectionPermission(
  col: string,
  action: 'read' | 'write',
  user: SessionPayload | null
): { ok: boolean; status: number; error?: string } {
  if (!user) {
    if (action === 'read' && PUBLIC_READ_COLLECTIONS.has(col)) {
      return { ok: true, status: 200 };
    }
    return {
      ok: false,
      status: 401,
      error: 'Autenticação necessária.',
    };
  }

  // financial_* -> ONLY finance permission or super_admin (both read & write)
  if (col.startsWith('financial_')) {
    if (!userCanManageFinances(user)) {
      return {
        ok: false,
        status: 403,
        error: 'Sem permissão para acessar dados financeiros.',
      };
    }
    return { ok: true, status: 200 };
  }

  // users, admins, settings -> ONLY administrators
  if (col === 'users' || col === 'admins' || col === 'settings') {
    if (!userIsAdmin(user)) {
      return {
        ok: false,
        status: 403,
        error: 'Apenas administradores podem acessar ou alterar este recurso.',
      };
    }
    return { ok: true, status: 200 };
  }

  // loja_fire_* writes -> ONLY authorized administrators (new customer orders must use POST /api/loja-fire/orders)
  if ((col === 'loja_fire_orders' || col === 'loja_fire_order_photos') && action === 'write') {
    if (!userIsAdmin(user)) {
      return {
        ok: false,
        status: 403,
        error: 'Apenas administradores autorizados podem alterar pedidos da loja.',
      };
    }
    return { ok: true, status: 200 };
  }

  // church_* edits -> ONLY users who manage the church page (or super_admin)
  if (col.startsWith('church_') && action === 'write') {
    if (!userCanManageChurchPage(user)) {
      return {
        ok: false,
        status: 403,
        error: 'Sem permissão para editar a página da igreja.',
      };
    }
    return { ok: true, status: 200 };
  }

  return { ok: true, status: 200 };
}
