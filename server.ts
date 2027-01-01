import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import multer from 'multer';
import { initializeApp as initializeFbApp, getApps as getFbApps } from 'firebase/app';
import {
  getFirestore as getFbFirestore,
  collection as fbCollection,
  getDocs as fbGetDocs,
  getDoc as fbGetDoc,
  doc as fbDoc,
  setDoc as fbSetDoc,
  deleteField as fbDeleteField,
  deleteDoc as fbDeleteDoc,
  query as fbQuery,
  where as fbWhere,
} from 'firebase/firestore';
import {
  cloneTemplateStudio,
  containsForbiddenCode,
  isValidStudioHttpUrl,
  normalizeHexColor,
} from './src/utils/albumStudioPresets.js';
import {
  localStore,
  ALLOWED_COLLECTIONS,
  hashPassword,
  verifyPassword,
  sanitizeUser,
  seedInitialMediaDrivesInDb,
  StoredUserRecord,
} from './server/store.js';
import {
  buildDriveOAuthUrl,
  clearDriveTokenRecord,
  createDriveResumableSession,
  ensureDriveFolderChain,
  getAppBaseUrl,
  getDriveFileMetadata,
  getPublicDriveStatus,
  handleDriveOAuthCallback,
  isAllowedLegacyFirebaseUrl,
  isDriveServerConnected,
  moveDriveFolderItem,
  organizeDriveFilesBatch,
  organizeDriveFoldersBatch,
  renameDriveFolderItem,
  setDriveFolderTrashedState,
  streamDiskFileWithRange,
  streamDriveFileToResponse,
  syncDriveFileMutation,
} from './server/drive.js';
import {
  listPublicDriveFolder,
  streamPublicDriveMedia,
  streamPublicDriveThumbnail,
} from './server/publicDriveGallery.js';
import {
  MIN_PASSWORD_LENGTH,
  PUBLIC_CREATE_COLLECTIONS,
  PasswordAuditEntry,
  SessionPayload,
  checkCollectionPermission,
  checkLoginRateLimit,
  clearLoginFailures,
  clearSessionCookie,
  getClientIp,
  hashScryptPassword,
  isSuperAdminEmail,
  isUserFirstAccessPending,
  readSessionFromRequest,
  recordLoginFailure,
  sanitizePublicUser,
  setSessionCookie,
  signSessionToken,
  userIsAdmin,
  userIsSuperAdmin,
  verifyAnyPassword,
} from './server/auth.js';

dotenv.config();

let serverFirebaseConfigCache: { apiKey?: string; projectId?: string; firestoreDatabaseId?: string } | null = null;
function getServerFirebaseConfig() {
  if (serverFirebaseConfigCache) return serverFirebaseConfigCache;
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  serverFirebaseConfigCache = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  return serverFirebaseConfigCache!;
}

let serverFirestoreDb: ReturnType<typeof getFbFirestore> | null = null;
function getServerFirestore() {
  if (serverFirestoreDb) return serverFirestoreDb;
  const cfg = getServerFirebaseConfig();
  const fbApp =
    getFbApps().find((a) => a.name === 'server-firestore') ||
    initializeFbApp(cfg, 'server-firestore');
  serverFirestoreDb = cfg.firestoreDatabaseId
    ? getFbFirestore(fbApp, cfg.firestoreDatabaseId)
    : getFbFirestore(fbApp);
  return serverFirestoreDb;
}

const ELINES_SECRETARIA_EMAIL = 'elinesaraujo46@gmail.com';

function sanitizeFirestoreUser(raw: any, docId: string) {
  return sanitizePublicUser(raw, docId);
}

const PROTECTED_USER_FIELDS = [
  'passwordHash',
  'initialPasswordHash',
  'passwordAuditLog',
  'firstAccessPending',
  'firstAccessCompletedAt',
  'firstAccessVersion',
  'passwordSetOnce',
  'mustChangePassword',
  'passwordUpdatedAt',
] as const;

function stripProtectedUserFields(obj: Record<string, any>) {
  for (const field of PROTECTED_USER_FIELDS) {
    delete obj[field];
  }
}

function preserveProtectedUserFields(next: Record<string, any>, existing: Record<string, any> | undefined) {
  if (!existing) return;
  for (const field of PROTECTED_USER_FIELDS) {
    if (existing[field] !== undefined) {
      next[field] = existing[field];
    }
  }
}

function appendPasswordAudit(existing: any, entry: PasswordAuditEntry): PasswordAuditEntry[] {
  const prev = Array.isArray(existing?.passwordAuditLog) ? existing.passwordAuditLog : [];
  return [...prev.slice(-49), entry];
}

function withTimeoutPromise<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function getAuthenticatedUser(req: express.Request): SessionPayload | null {
  const session = readSessionFromRequest(req);
  if (!session) return null;

  // Refresh role/status from local store when the user record exists locally
  const snap = localStore.readSnapshot();
  const localUser =
    snap.users?.[session.uid] ||
    Object.values(snap.users || {}).find(
      (u: any) => String(u?.email || '').toLowerCase().trim() === session.email
    );

  if (localUser) {
    if (localUser.status === 'blocked') {
      return null;
    }
    const envSuper = isSuperAdminEmail(session.email);
    return {
      ...session,
      uid: String(localUser.uid || localUser.id || session.uid),
      name: String(localUser.name || session.name),
      role: envSuper ? 'super_admin' : localUser.role || session.role,
      roleLabel: envSuper ? 'Super Administrador' : localUser.roleLabel || session.roleLabel,
      canManageChurchPage: envSuper ? true : Boolean(localUser.canManageChurchPage),
      canManageFinances: envSuper ? true : Boolean(localUser.canManageFinances),
    };
  }

  return session;
}

const requireAuth: express.RequestHandler = (req, res, next) => {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Autenticação necessária. Faça login novamente.' });
  }
  (req as any).authUser = user;
  next();
};

function recordMatchesPublicFlag(doc: any): boolean {
  if (!doc || typeof doc !== 'object') return false;
  return Boolean(
    doc.isPublic === true ||
      doc.public === true ||
      doc.isChurchPublic === true ||
      doc.publicChurch === true ||
      doc.visibility === 'public'
  );
}

function collectPublicAssetTokens(): Set<string> {
  const snap = localStore.readSnapshot();
  const tokens = new Set<string>();
  const publicCols = [
    'church_settings',
    'church_announcements',
    'church_events',
    'church_articles',
    'church_albums',
    'church_downloads',
    'public_events',
    'confra_gallery_photos',
    'confra_gallery_photo_files',
    'christmas_animation_settings',
  ];

  const extractFromString = (val: string) => {
    if (!val || val.length > 2000) return;
    if (val.includes('/uploads/')) {
      const base = path.basename(val.split('?')[0]);
      if (base) tokens.add(`upload:${base}`);
    }
    const driveMatch = val.match(/\/api\/drive\/stream\/([a-zA-Z0-9_-]{8,120})/);
    if (driveMatch?.[1]) tokens.add(`drive:${driveMatch[1]}`);
    const fileMatch = val.match(/\/api\/files\/([^/?#]+)\/download/);
    if (fileMatch?.[1]) tokens.add(`file:${decodeURIComponent(fileMatch[1])}`);
    const idParam = val.match(/[?&]driveFileId=([a-zA-Z0-9_-]{8,120})/);
    if (idParam?.[1]) tokens.add(`drive:${idParam[1]}`);
  };

  const scanValue = (v: any, depth = 0) => {
    if (depth > 5 || v == null) return;
    if (typeof v === 'string') {
      extractFromString(v);
      return;
    }
    if (Array.isArray(v)) {
      for (const item of v) scanValue(item, depth + 1);
      return;
    }
    if (typeof v === 'object') {
      if (typeof v.driveFileId === 'string' && v.driveFileId) {
        tokens.add(`drive:${v.driveFileId}`);
      }
      if (typeof v.thumbnailDriveFileId === 'string' && v.thumbnailDriveFileId) {
        tokens.add(`drive:${v.thumbnailDriveFileId}`);
      }
      if (typeof v.fileId === 'string' && v.fileId) {
        tokens.add(`file:${v.fileId}`);
      }
      for (const child of Object.values(v)) {
        scanValue(child, depth + 1);
      }
    }
  };

  for (const col of publicCols) {
    for (const doc of Object.values(snap[col] || {})) {
      scanValue(doc);
    }
  }

  // Also include any file record explicitly flagged public
  for (const [id, fileDoc] of Object.entries(snap.files || {})) {
    if (!recordMatchesPublicFlag(fileDoc)) continue;
    tokens.add(`file:${id}`);
    if ((fileDoc as any)?.driveFileId) tokens.add(`drive:${(fileDoc as any).driveFileId}`);
    if ((fileDoc as any)?.thumbnailDriveFileId) {
      tokens.add(`drive:${(fileDoc as any).thumbnailDriveFileId}`);
    }
    if (typeof (fileDoc as any)?.downloadUrl === 'string') {
      extractFromString((fileDoc as any).downloadUrl);
    }
    if (typeof (fileDoc as any)?.legacyUrl === 'string') {
      extractFromString((fileDoc as any).legacyUrl);
    }
  }

  return tokens;
}

function isFilePubliclyAccessible(target: {
  fileId?: string;
  driveFileId?: string;
  uploadFilename?: string;
  fileDoc?: any;
}): boolean {
  if (recordMatchesPublicFlag(target.fileDoc)) return true;
  const tokens = collectPublicAssetTokens();
  if (target.fileId && tokens.has(`file:${target.fileId}`)) return true;
  if (target.driveFileId && tokens.has(`drive:${target.driveFileId}`)) return true;
  if (target.uploadFilename && tokens.has(`upload:${path.basename(target.uploadFilename)}`)) {
    return true;
  }
  if (target.fileDoc?.driveFileId && tokens.has(`drive:${target.fileDoc.driveFileId}`)) {
    return true;
  }
  if (
    target.fileDoc?.downloadUrl?.startsWith('/uploads/') &&
    tokens.has(`upload:${path.basename(target.fileDoc.downloadUrl)}`)
  ) {
    return true;
  }
  return false;
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const CHUNKS_DIR = path.join(UPLOADS_DIR, '.chunks');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
if (!fs.existsSync(CHUNKS_DIR)) {
  fs.mkdirSync(CHUNKS_DIR, { recursive: true });
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function sanitizeStoredFilename(rawName: string): { originalName: string; uniqueName: string } {
  const decoded = safeDecodeURIComponent(rawName || `file_${Date.now()}`);
  const cleanName = decoded.replace(/[^a-zA-Z0-9.\-_]/g, '_') || `file_${Date.now()}`;
  const uniqueName = `${Date.now()}_${Math.random().toString(36).substring(2, 6)}_${cleanName}`;
  return { originalName: decoded, uniqueName };
}

// Serve uploaded media files only to authenticated users or when marked public (church page)
app.use(
  '/uploads',
  (req, res, next) => {
    if (req.path.startsWith('/.chunks')) {
      return res.status(404).json({ error: 'Arquivo não encontrado.' });
    }
    const requestedFile = path.basename(safeDecodeURIComponent(req.path || ''));
    if (getAuthenticatedUser(req) || isFilePubliclyAccessible({ uploadFilename: requestedFile })) {
      return next();
    }
    return res.status(401).json({ error: 'Autenticação necessária para acessar este arquivo.' });
  },
  express.static(UPLOADS_DIR),
  (_req, res) => {
    res.status(404).json({ error: 'Arquivo não encontrado.' });
  }
);

// Configure multer disk storage for standard multipart/form-data uploads
const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const requested = typeof req.body?.filename === 'string' && req.body.filename.trim()
      ? req.body.filename.trim()
      : file.originalname || `file_${Date.now()}`;
    const { uniqueName } = sanitizeStoredFilename(requested);
    cb(null, uniqueName);
  },
});

const multipartUpload = multer({
  storage: uploadStorage,
  limits: {
    fileSize: 200 * 1024 * 1024, // 200 MB per file
    files: 1,
  },
});

function resolveSafePath(baseDir: string, childName: string): string | null {
  const safeBase = path.basename(childName || '');
  if (!safeBase || safeBase === '.' || safeBase === '..') return null;
  const fullPath = path.resolve(baseDir, safeBase);
  if (!fullPath.startsWith(baseDir + path.sep)) return null;
  return fullPath;
}

// Standard multipart/form-data upload endpoint (works cleanly across proxies & mobile browsers)
app.post('/api/upload/multipart', requireAuth, (req, res) => {
  multipartUpload.single('file')(req, res, (err: any) => {
    if (err) {
      console.error('[Upload Multipart API] Error:', err);
      const status = err?.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const msg =
        err?.code === 'LIMIT_FILE_SIZE'
          ? 'Arquivo excede o limite de 200 MB.'
          : err?.message || 'Falha ao processar upload multipart.';
      return res.status(status).json({ error: msg });
    }

    const file = (req as any).file as Express.Multer.File | undefined;
    if (!file || !file.filename || file.size === 0) {
      if (file?.path) {
        fs.promises.unlink(file.path).catch(() => {});
      }
      return res.status(400).json({ error: 'Nenhum conteúdo recebido no upload.' });
    }

    const originalName = safeDecodeURIComponent(
      (typeof req.body?.filename === 'string' && req.body.filename.trim()) ||
        file.originalname ||
        file.filename
    );

    return res.json({
      success: true,
      filename: file.filename,
      originalName,
      downloadUrl: `/uploads/${file.filename}`,
      size: file.size,
    });
  });
});

// Dedicated single-shot binary upload endpoint (registered before express.json so JSON files also upload as raw Buffer)
app.post('/api/upload', requireAuth, express.raw({ type: '*/*', limit: '30mb' }), (req, res) => {
  const rawFileName = (req.headers['x-filename'] as string) || `file_${Date.now()}`;
  const { originalName, uniqueName } = sanitizeStoredFilename(rawFileName);
  const filePath = resolveSafePath(UPLOADS_DIR, uniqueName);
  if (!filePath) {
    return res.status(400).json({ error: 'Nome de arquivo inválido.' });
  }

  const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
  if (!buffer || buffer.length === 0) {
    return res.status(400).json({ error: 'Corpo do arquivo recebido está vazio.' });
  }

  fs.writeFile(filePath, buffer, (err) => {
    if (err) {
      console.error('[Upload API] Error writing file to disk:', err);
      return res.status(500).json({ error: 'Falha ao salvar arquivo no armazenamento local.' });
    }

    const downloadUrl = `/uploads/${uniqueName}`;
    res.json({
      success: true,
      filename: uniqueName,
      originalName,
      downloadUrl,
      size: buffer.length,
    });
  });
});

// Chunked binary upload endpoint (must be before express.json so every raw slice stays a Buffer)
app.post('/api/upload/chunk', requireAuth, express.raw({ type: '*/*', limit: '16mb' }), async (req, res) => {
  const uploadId = String(req.headers['x-upload-id'] || '').replace(/[^a-zA-Z0-9_\-]/g, '');
  const chunkIndex = Number(req.headers['x-chunk-index']);

  if (!uploadId || !Number.isInteger(chunkIndex) || chunkIndex < 0) {
    return res.status(400).json({ error: 'Metadados de parte inválidos no upload.' });
  }

  const chunkDir = resolveSafePath(CHUNKS_DIR, uploadId);
  if (!chunkDir || !fs.existsSync(chunkDir)) {
    return res.status(404).json({ error: 'Sessão de upload não encontrada ou expirada.' });
  }

  const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
  if (!buffer || buffer.length === 0) {
    return res.status(400).json({ error: 'Parte do arquivo recebida está vazia.' });
  }

  const chunkPath = path.join(chunkDir, `part_${String(chunkIndex).padStart(6, '0')}`);

  try {
    await fs.promises.writeFile(chunkPath, buffer);
    return res.json({ success: true, chunkIndex, size: buffer.length });
  } catch (err) {
    console.error('[Upload Chunk API] Error writing chunk:', err);
    return res.status(500).json({ error: 'Falha ao gravar parte do arquivo no servidor.' });
  }
});

app.use(express.json({ limit: '50mb' }));

// JSON base64 single-file fallback upload (works even when raw binary or multipart is blocked by proxy)
app.post('/api/upload/base64', requireAuth, async (req, res) => {
  const rawFileName = String(req.body?.filename || `file_${Date.now()}`);
  const rawData = String(req.body?.dataBase64 || '');
  if (!rawData) {
    return res.status(400).json({ error: 'Dados base64 ausentes.' });
  }

  const stripped = rawData.includes(',') ? rawData.slice(rawData.indexOf(',') + 1) : rawData;
  let buffer: Buffer;
  try {
    buffer = Buffer.from(stripped, 'base64');
  } catch {
    return res.status(400).json({ error: 'Codificação base64 inválida.' });
  }

  if (!buffer || buffer.length === 0) {
    return res.status(400).json({ error: 'Arquivo decodificado está vazio.' });
  }

  const { originalName, uniqueName } = sanitizeStoredFilename(rawFileName);
  const filePath = resolveSafePath(UPLOADS_DIR, uniqueName);
  if (!filePath) {
    return res.status(400).json({ error: 'Nome de arquivo inválido.' });
  }

  try {
    await fs.promises.writeFile(filePath, buffer);
    return res.json({
      success: true,
      filename: uniqueName,
      originalName,
      downloadUrl: `/uploads/${uniqueName}`,
      size: buffer.length,
    });
  } catch (err) {
    console.error('[Upload Base64 API] Error writing file:', err);
    return res.status(500).json({ error: 'Falha ao salvar arquivo base64 no servidor.' });
  }
});

// Initialize a chunked upload session (bypasses Cloud Run / nginx single-request body limits)
app.post('/api/upload/init', requireAuth, async (req, res) => {
  const rawFilename = String(req.body?.filename || `file_${Date.now()}`);
  const decodedFilename = safeDecodeURIComponent(rawFilename);
  const uploadId = `up_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const chunkDir = resolveSafePath(CHUNKS_DIR, uploadId);
  if (!chunkDir) {
    return res.status(500).json({ error: 'Falha ao gerar diretório de upload.' });
  }

  try {
    await fs.promises.mkdir(chunkDir, { recursive: true });
    return res.json({ uploadId, filename: decodedFilename });
  } catch (err) {
    console.error('[Upload Init API] Error creating chunk dir:', err);
    return res.status(500).json({ error: 'Falha ao iniciar sessão de upload no servidor.' });
  }
});

// JSON base64 chunk endpoint (sub-1MB JSON slices bypass strict nginx/iframe proxy limits)
app.post('/api/upload/chunk-json', requireAuth, async (req, res) => {
  const uploadId = String(req.body?.uploadId || '').replace(/[^a-zA-Z0-9_\-]/g, '');
  const chunkIndex = Number(req.body?.chunkIndex);
  const rawData = String(req.body?.dataBase64 || '');

  if (!uploadId || !Number.isInteger(chunkIndex) || chunkIndex < 0 || !rawData) {
    return res.status(400).json({ error: 'Dados de parte JSON inválidos no upload.' });
  }

  const chunkDir = resolveSafePath(CHUNKS_DIR, uploadId);
  if (!chunkDir || !fs.existsSync(chunkDir)) {
    return res.status(404).json({ error: 'Sessão de upload não encontrada ou expirada.' });
  }

  const stripped = rawData.includes(',') ? rawData.slice(rawData.indexOf(',') + 1) : rawData;
  const buffer = Buffer.from(stripped, 'base64');
  if (!buffer || buffer.length === 0) {
    return res.status(400).json({ error: 'Parte JSON decodificada está vazia.' });
  }

  const chunkPath = path.join(chunkDir, `part_${String(chunkIndex).padStart(6, '0')}`);
  try {
    await fs.promises.writeFile(chunkPath, buffer);
    return res.json({ success: true, chunkIndex, size: buffer.length });
  } catch (err) {
    console.error('[Upload Chunk JSON API] Error writing chunk:', err);
    return res.status(500).json({ error: 'Falha ao gravar parte JSON do arquivo no servidor.' });
  }
});

// Assemble all uploaded chunks into a final file in UPLOADS_DIR
app.post('/api/upload/complete', requireAuth, async (req, res) => {
  const uploadId = String(req.body?.uploadId || '').replace(/[^a-zA-Z0-9_\-]/g, '');
  const rawFilename = String(req.body?.filename || `file_${Date.now()}`);
  const totalChunks = Number(req.body?.totalChunks || 0);

  if (!uploadId || !Number.isInteger(totalChunks) || totalChunks <= 0) {
    return res.status(400).json({ error: 'Dados inválidos para finalizar o upload.' });
  }

  const chunkDir = resolveSafePath(CHUNKS_DIR, uploadId);
  if (!chunkDir || !fs.existsSync(chunkDir)) {
    return res.status(404).json({ error: 'Sessão de upload não encontrada.' });
  }

  const { originalName, uniqueName } = sanitizeStoredFilename(rawFilename);
  const finalPath = resolveSafePath(UPLOADS_DIR, uniqueName);
  if (!finalPath) {
    return res.status(400).json({ error: 'Nome de arquivo inválido.' });
  }

  try {
    let totalSize = 0;
    const writeHandle = await fs.promises.open(finalPath, 'w');
    try {
      for (let i = 0; i < totalChunks; i++) {
        const chunkPath = path.join(chunkDir, `part_${String(i).padStart(6, '0')}`);
        if (!fs.existsSync(chunkPath)) {
          throw new Error(`Parte ${i + 1} de ${totalChunks} não encontrada.`);
        }
        const chunkBuf = await fs.promises.readFile(chunkPath);
        await writeHandle.write(chunkBuf);
        totalSize += chunkBuf.length;
      }
    } finally {
      await writeHandle.close();
    }

    await fs.promises.rm(chunkDir, { recursive: true, force: true }).catch(() => {});

    return res.json({
      success: true,
      filename: uniqueName,
      originalName,
      downloadUrl: `/uploads/${uniqueName}`,
      size: totalSize,
    });
  } catch (err: any) {
    await fs.promises.unlink(finalPath).catch(() => {});
    await fs.promises.rm(chunkDir, { recursive: true, force: true }).catch(() => {});
    console.error('[Upload Complete API] Error assembling chunks:', err);
    return res.status(500).json({ error: err?.message || 'Falha ao montar arquivo completo no servidor.' });
  }
});

// Lightweight version check endpoint for instant multi-user diff synchronization
app.get('/api/realtime/versions', requireAuth, (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.json({ versions: localStore.getVersions(), ts: Date.now() });
});

// Real-time Server-Sent Events stream with proxy unbuffering headers
app.get('/api/realtime', requireAuth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(
    `data: ${JSON.stringify({ connected: true, versions: localStore.getVersions(), ts: Date.now() })}\n\n`
  );
  localStore.registerSseClient(res);

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 10000);

  req.on('close', () => {
    clearInterval(heartbeat);
  });
});

// ==========================================
// AUTHENTICATION & USER ACCOUNTS (SERVER-VERIFIED COOKIE SESSIONS)
// ==========================================
async function lookupFirestoreUserByEmail(cleanEmail: string) {
  const db = getServerFirestore();
  const snap = await withTimeoutPromise(fbGetDocs(fbCollection(db, 'users')), 6000);
  const matched = snap.docs
    .filter((d) => ((d.data() as any)?.email || '').toLowerCase().trim() === cleanEmail)
    .map((d) => ({ id: d.id, data: d.data() as any }));
  const canonical =
    matched.find((d) => !d.id.startsWith('admin_') && !d.id.startsWith('user_')) || matched[0] || null;
  return { db, matched, canonical };
}

async function handleUnifiedServerLogin(req: express.Request, res: express.Response) {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const cleanPass = String(req.body?.password || '').trim();
  const clientIp = getClientIp(req);

  if (!cleanEmail || !cleanPass) {
    return res.status(400).json({ error: 'Informe e-mail e senha.' });
  }

  const rateCheck = checkLoginRateLimit(cleanEmail, clientIp);
  if (!rateCheck.allowed) {
    res.setHeader('Retry-After', String(rateCheck.retryAfterSec));
    return res.status(429).json({ error: rateCheck.message });
  }

  try {
    // 1. Check localStore first for users that already have a local hash (fast, zero Firestore quota)
    const snap = localStore.readSnapshot();
    const localFound = Object.values(snap.users || {}).find(
      (u: any) => (u?.email || '').toLowerCase().trim() === cleanEmail
    ) as StoredUserRecord | undefined;

    if (localFound) {
      if (localFound.status === 'blocked') {
        return res.status(403).json({
          error: 'Sua conta foi suspensa temporariamente pelo Administrador.',
        });
      }

      if (isUserFirstAccessPending(localFound)) {
        return res.json({
          firstAccessPending: true,
          email: cleanEmail,
          name: localFound.name || cleanEmail,
        });
      }

      const check = verifyAnyPassword(cleanPass, localFound.passwordHash);
      if (!check.valid) {
        recordLoginFailure(cleanEmail, clientIp);
        return res.status(401).json({
          error:
            'E-mail ou senha incorretos. Se precisar redefinir sua senha, solicite ao Super Administrador.',
        });
      }

      clearLoginFailures(cleanEmail);
      const safeUser = await localStore.withLock((db) => {
        const current = db.users[localFound.uid] || localFound;
        if (check.needsUpgrade) {
          current.passwordHash = hashScryptPassword(cleanPass);
          current.firstAccessVersion = 2;
          current.updatedAt = new Date().toISOString();
          db.users[current.uid] = current;
        }
        return sanitizePublicUser(current, current.uid);
      });

      const token = signSessionToken(safeUser);
      setSessionCookie(req, res, token);
      return res.json({ user: safeUser });
    }

    // 2. Check Cloud Firestore (supports accounts not yet mirrored into localStore)
    let firestoreResult: Awaited<ReturnType<typeof lookupFirestoreUserByEmail>> | null = null;
    try {
      firestoreResult = await lookupFirestoreUserByEmail(cleanEmail);
    } catch {
      firestoreResult = null;
    }

    if (firestoreResult?.canonical) {
      const { db, matched, canonical } = firestoreResult;
      const record = canonical.data;

      if (record.status === 'blocked') {
        return res.status(403).json({
          error: 'Sua conta foi suspensa temporariamente pelo Administrador.',
        });
      }

      if (isUserFirstAccessPending(record)) {
        return res.json({
          firstAccessPending: true,
          email: cleanEmail,
          name: record.name || cleanEmail,
        });
      }

      const check = verifyAnyPassword(cleanPass, record.passwordHash);
      if (!check.valid) {
        recordLoginFailure(cleanEmail, clientIp);
        return res.status(401).json({
          error:
            'E-mail ou senha incorretos. Se precisar redefinir sua senha, solicite ao Super Administrador.',
        });
      }

      clearLoginFailures(cleanEmail);
      const upgradedHash = check.needsUpgrade ? hashScryptPassword(cleanPass) : record.passwordHash;
      if (check.needsUpgrade) {
        const now = new Date().toISOString();
        for (const m of matched) {
          await fbSetDoc(
            fbDoc(db, 'users', m.id),
            { passwordHash: upgradedHash, firstAccessVersion: 2, updatedAt: now },
            { merge: true }
          ).catch(() => {});
        }
      }

      let effectiveRecord = record;
      if (
        cleanEmail === ELINES_SECRETARIA_EMAIL &&
        !record.secretariaRoleAssigned &&
        record.role !== 'secretaria'
      ) {
        const now = new Date().toISOString();
        const migrationPatch = {
          role: 'secretaria',
          roleLabel: 'Secretaria',
          canManageChurchPage: false,
          canManageFinances: true,
          secretariaRoleAssigned: true,
          updatedAt: now,
        };
        effectiveRecord = { ...record, ...migrationPatch };
        for (const m of matched) {
          await fbSetDoc(fbDoc(db, 'users', m.id), migrationPatch, { merge: true }).catch(() => {});
        }
      }

      const safeUser = sanitizeFirestoreUser(
        {
          ...effectiveRecord,
          uid: effectiveRecord.uid || canonical.id,
          id: effectiveRecord.id || canonical.id,
          email: cleanEmail,
          firstAccessPending: false,
          firstAccessVersion: 2,
          passwordSetOnce: true,
          mustChangePassword: false,
        },
        canonical.id
      );

      await localStore.withLock((ldb) => {
        const existingLocal = Object.values(ldb.users || {}).find(
          (u: any) => String(u?.email || '').toLowerCase().trim() === cleanEmail
        ) as StoredUserRecord | undefined;
        const targetUid = existingLocal?.uid || safeUser.uid;
        ldb.users[targetUid] = {
          ...(existingLocal || {}),
          ...safeUser,
          uid: targetUid,
          id: targetUid,
          passwordHash: upgradedHash,
          firstAccessPending: false,
          firstAccessVersion: 2,
          passwordSetOnce: true,
          mustChangePassword: false,
        };
      }).catch(() => {});

      const token = signSessionToken(safeUser);
      setSessionCookie(req, res, token);
      return res.json({ user: safeUser });
    }

    recordLoginFailure(cleanEmail, clientIp);
    return res.status(401).json({
      error:
        'E-mail ou senha incorretos. Caso você seja o Super Administrador sem acesso, verifique a variável SUPER_ADMIN_EMAILS no servidor ou solicite a redefinição do primeiro acesso.',
    });
  } catch (err: any) {
    console.error('[Auth Login Error]', err);
    return res.status(500).json({
      error:
        'Falha na autenticação. Se o problema persistir, aguarde alguns instantes e tente novamente ou verifique o servidor.',
    });
  }
}

app.post('/api/auth/login', handleUnifiedServerLogin);
app.post('/api/firestore-auth/login', handleUnifiedServerLogin);

// PUBLIC: Check whether an email exists and has pending first access
app.post('/api/auth/check-email', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Informe um e-mail válido.' });
  }

  try {
    const snap = localStore.readSnapshot();
    let found: any = Object.values(snap.users || {}).find(
      (u: any) => String(u?.email || '').toLowerCase().trim() === cleanEmail
    );

    if (!found) {
      try {
        const fsRes = await lookupFirestoreUserByEmail(cleanEmail);
        if (fsRes.canonical) {
          found = { ...fsRes.canonical.data, uid: fsRes.canonical.data.uid || fsRes.canonical.id };
        }
      } catch {}
    }

    if (!found) {
      return res.status(404).json({
        status: 'not_found',
        error:
          'E-mail não cadastrado na equipe PT-B Mídia. Solicite o cadastro ao Super Administrador.',
      });
    }

    if (found.status === 'blocked') {
      return res.status(403).json({
        status: 'blocked',
        error: 'Sua conta foi suspensa temporariamente pelo Administrador.',
      });
    }

    if (isUserFirstAccessPending(found)) {
      return res.json({
        status: 'first_access_pending',
        email: cleanEmail,
        name: String(found.name || cleanEmail),
      });
    }

    return res.json({
      status: 'password_required',
      email: cleanEmail,
      name: String(found.name || cleanEmail),
    });
  } catch (err) {
    console.error('[Check Email Error]', err);
    return res.status(500).json({
      error: 'Não foi possível verificar o e-mail agora. Tente novamente em instantes.',
    });
  }
});

// PUBLIC: One-time first access — allowed ONLY when firstAccessPending is true
app.post('/api/auth/first-access', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const confirmPassword = String(req.body?.confirmPassword || '');
  const clientIp = getClientIp(req);

  if (!cleanEmail || !cleanEmail.includes('@')) {
    return res.status(400).json({ error: 'Informe um e-mail válido.' });
  }

  const rateCheck = checkLoginRateLimit(cleanEmail, clientIp);
  if (!rateCheck.allowed) {
    return res.status(429).json({
      error: `${rateCheck.message} Se você for o Super Administrador, aguarde 15 minutos ou verifique SUPER_ADMIN_EMAILS no servidor.`,
    });
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({
      error: `A senha definitiva deve ter no mínimo ${MIN_PASSWORD_LENGTH} caracteres.`,
    });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({
      error: 'A confirmação da senha não confere.',
    });
  }

  try {
    const snap = localStore.readSnapshot();
    const localFound = Object.values(snap.users || {}).find(
      (u: any) => String(u?.email || '').toLowerCase().trim() === cleanEmail
    ) as StoredUserRecord | undefined;

    let fsMatch: Awaited<ReturnType<typeof lookupFirestoreUserByEmail>> | null = null;
    if (!localFound) {
      try {
        fsMatch = await lookupFirestoreUserByEmail(cleanEmail);
      } catch {
        fsMatch = null;
      }
    }

    const record = localFound || fsMatch?.canonical?.data;
    if (!record) {
      recordLoginFailure(cleanEmail, clientIp);
      return res.status(404).json({
        error:
          'E-mail não cadastrado na equipe PT-B Mídia. Solicite o cadastro ao Super Administrador.',
      });
    }
    if (record.status === 'blocked') {
      return res.status(403).json({
        error: 'Sua conta foi suspensa temporariamente pelo Administrador.',
      });
    }
    if (!isUserFirstAccessPending(record)) {
      recordLoginFailure(cleanEmail, clientIp);
      return res.status(409).json({
        error:
          'O primeiro acesso desta conta já foi concluído. Entre normalmente com seu e-mail e senha.',
      });
    }

    const now = new Date().toISOString();
    const hashed = hashScryptPassword(password);
    const resolvedUid = String(localFound?.uid || fsMatch?.canonical?.id || record.uid || record.id);
    const resolvedRole = isSuperAdminEmail(cleanEmail)
      ? 'super_admin'
      : String(record.role || 'media_member');

    const auditEntry: PasswordAuditEntry = {
      action: 'first_access',
      at: now,
      ip: clientIp,
      byEmail: cleanEmail,
      byUid: resolvedUid,
      byRole: resolvedRole,
    };

    const safeUser = await localStore.withLock((ldb) => {
      const existing = ldb.users[resolvedUid] || (localFound ? ldb.users[localFound.uid] : undefined);
      const base = existing || { ...record, uid: resolvedUid, id: resolvedUid, email: cleanEmail };
      const targetKey = existing?.uid || resolvedUid;
      const nextLog = appendPasswordAudit(base, auditEntry);
      const updated: StoredUserRecord = {
        ...base,
        uid: targetKey,
        id: targetKey,
        email: cleanEmail,
        passwordHash: hashed,
        firstAccessPending: false,
        firstAccessVersion: 2,
        firstAccessCompletedAt: now,
        passwordSetOnce: true,
        mustChangePassword: false,
        passwordUpdatedAt: now,
        passwordAuditLog: nextLog,
        updatedAt: now,
      };
      delete (updated as any).initialPasswordHash;
      ldb.users[targetKey] = updated;
      return sanitizePublicUser(updated, targetKey);
    });

    try {
      const fsData = fsMatch || (await lookupFirestoreUserByEmail(cleanEmail));
      if (fsData?.matched?.length) {
        for (const m of fsData.matched) {
          await fbSetDoc(
            fbDoc(fsData.db, 'users', m.id),
            {
              passwordHash: hashed,
              initialPasswordHash: fbDeleteField(),
              firstAccessPending: false,
              firstAccessVersion: 2,
              firstAccessCompletedAt: now,
              passwordSetOnce: true,
              mustChangePassword: false,
              passwordUpdatedAt: now,
              passwordAuditLog: safeUser.passwordAuditLog,
              updatedAt: now,
            },
            { merge: true }
          ).catch(() => {});
        }
      }
    } catch {}

    clearLoginFailures(cleanEmail);
    localStore.broadcastChange('users');
    const token = signSessionToken(safeUser);
    setSessionCookie(req, res, token);
    return res.json({ user: safeUser });
  } catch (err) {
    console.error('[First Access Error]', err);
    return res.status(500).json({
      error:
        'Não foi possível concluir seu primeiro acesso agora. Se você for o Super Administrador, verifique o servidor e as variáveis AUTH_SESSION_SECRET e SUPER_ADMIN_EMAILS.',
    });
  }
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  return res.json({ success: true });
});

app.get('/api/auth/session', (req, res) => {
  const session = getAuthenticatedUser(req);
  if (!session) {
    return res.status(401).json({ error: 'Sessão inválida ou expirada.' });
  }
  const snap = localStore.readSnapshot();
  const localUser =
    snap.users?.[session.uid] ||
    Object.values(snap.users || {}).find(
      (u: any) => String(u?.email || '').toLowerCase().trim() === session.email
    );
  const safeUser = localUser
    ? sanitizePublicUser(localUser, localUser.uid || session.uid)
    : sanitizePublicUser(
        {
          uid: session.uid,
          id: session.uid,
          email: session.email,
          name: session.name,
          role: session.role,
          roleLabel: session.roleLabel,
          canManageChurchPage: session.canManageChurchPage,
          canManageFinances: session.canManageFinances,
          mustChangePassword: false,
          status: 'active',
        },
        session.uid
      );
  return res.json({ user: safeUser });
});

// Exchange a verified Firebase Auth (email/password) ID token for a server-signed HttpOnly session cookie
app.post('/api/auth/firebase-session', async (req, res) => {
  const idToken = String(req.body?.idToken || '').trim();
  if (!idToken) {
    return res.status(400).json({ error: 'Token de autenticação ausente.' });
  }

  try {
    const cfg = getServerFirebaseConfig();
    if (!cfg?.apiKey) {
      return res.status(500).json({ error: 'Configuração do Firebase indisponível no servidor.' });
    }

    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!verifyRes.ok) {
      return res.status(401).json({ error: 'Sessão do Firebase inválida ou expirada.' });
    }

    const lookup = (await verifyRes.json()) as any;
    const fbUser = lookup?.users?.[0];
    const cleanEmail = String(fbUser?.email || '').trim().toLowerCase();
    const fbUid = String(fbUser?.localId || '').trim();
    if (!cleanEmail || !fbUid) {
      return res.status(401).json({ error: 'Token do Firebase inválido.' });
    }
    if (fbUser?.disabled) {
      return res.status(403).json({ error: 'Esta conta está desativada no Firebase Authentication.' });
    }

    // 1. Check Firestore users first (authoritative user control & roles)
    let matchedUser: any = null;
    try {
      const fsRes = await lookupFirestoreUserByEmail(cleanEmail);
      if (fsRes.canonical) {
        matchedUser = {
          ...sanitizeFirestoreUser(fsRes.canonical.data, fsRes.canonical.id),
          uid: fsRes.canonical.id || fbUid,
          id: fsRes.canonical.id || fbUid,
          email: cleanEmail,
        };
      }
    } catch {
      matchedUser = null;
    }

    // 2. Fallback to localStore snapshot if Firestore was unreachable
    if (!matchedUser) {
      const snap = localStore.readSnapshot();
      matchedUser =
        snap.users?.[fbUid] ||
        Object.values(snap.users || {}).find(
          (u: any) => String(u?.email || '').toLowerCase().trim() === cleanEmail
        ) ||
        null;
    }

    // 3. Bootstrap env-configured super admin if not yet listed
    if (!matchedUser && isSuperAdminEmail(cleanEmail)) {
      const now = new Date().toISOString();
      matchedUser = {
        uid: fbUid,
        id: fbUid,
        name: String(fbUser.displayName || cleanEmail.split('@')[0] || cleanEmail),
        email: cleanEmail,
        role: 'super_admin',
        roleLabel: 'Super Administrador',
        avatar: String(fbUser.photoUrl || ''),
        status: 'active',
        canManageChurchPage: true,
        canManageFinances: true,
        firstAccessPending: false,
        passwordSetOnce: true,
        mustChangePassword: false,
        createdAt: now,
        updatedAt: now,
      };
    }

    if (!matchedUser) {
      return res.status(403).json({
        error: 'Conta não cadastrada na equipe PT-B Mídia. Solicite acesso ao Super Administrador.',
      });
    }

    if (matchedUser.status === 'blocked') {
      return res.status(403).json({
        error: 'Sua conta foi suspensa temporariamente pelo Administrador.',
      });
    }

    const safeUser = sanitizePublicUser(
      {
        ...matchedUser,
        uid: matchedUser.uid || fbUid,
        id: matchedUser.id || matchedUser.uid || fbUid,
        email: cleanEmail,
        name: matchedUser.name || fbUser.displayName || cleanEmail,
        avatar: matchedUser.avatar || fbUser.photoUrl || '',
        firstAccessPending: false,
        passwordSetOnce: true,
        mustChangePassword: false,
      },
      matchedUser.uid || fbUid
    );

    // Mirror sanitized profile into localStore (never storing passwords/hashes)
    await localStore.withLock((ldb) => {
      const key = safeUser.uid || fbUid;
      const existing = ldb.users?.[key];
      ldb.users[key] = {
        ...(existing || {}),
        ...safeUser,
        uid: key,
        id: key,
        authUid: fbUid,
        email: cleanEmail,
        firstAccessPending: false,
        passwordSetOnce: true,
        mustChangePassword: false,
      };
      delete (ldb.users[key] as any).passwordHash;
      delete (ldb.users[key] as any).initialPasswordHash;

      for (const drv of Object.values(ldb.media_drives || {})) {
        if (!drv) continue;
        if (drv.ownerUid === key && !drv.ownerAuthUid) {
          drv.ownerAuthUid = fbUid;
        }
      }
      for (const item of Object.values(ldb.media_drive_items || {})) {
        if (!item) continue;
        if (item.ownerUid === key && !item.ownerAuthUid) {
          item.ownerAuthUid = fbUid;
        }
      }
    }).catch(() => {});

    const token = signSessionToken({ ...safeUser, authUid: fbUid } as any);
    setSessionCookie(req, res, token);
    return res.json({ user: { ...safeUser, authUid: fbUid } });
  } catch (err: any) {
    console.error('[Firebase Session Error]', err);
    return res.status(500).json({ error: 'Erro ao validar sessão do Firebase.' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const cleanPass = String(req.body?.password || '').trim();
  const name = String(req.body?.name || '').trim();

  if (!isSuperAdminEmail(cleanEmail)) {
    return res.status(403).json({
      error:
        'Cadastro público desabilitado. Novos membros devem ser cadastrados pelo Super Administrador no painel de equipe.',
    });
  }
  if (cleanPass.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({
      error: `A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    });
  }

  try {
    const clientIp = getClientIp(req);
    const result = await localStore.withLock((db) => {
      const existing = Object.values(db.users).find(
        (u: any) => (u.email || '').toLowerCase() === cleanEmail
      );
      if (existing) {
        return { error: 'Este e-mail já está cadastrado.', status: 409 };
      }
      const uid = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const now = new Date().toISOString();
      const profile: StoredUserRecord = {
        uid,
        id: uid,
        name: name || 'Administrador PT-B',
        email: cleanEmail,
        role: 'super_admin',
        roleLabel: 'Super Administrador',
        avatar:
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&h=200&q=80',
        status: 'active',
        canManageChurchPage: true,
        canManageFinances: true,
        passwordHash: hashScryptPassword(cleanPass),
        firstAccessPending: false,
        firstAccessVersion: 2,
        firstAccessCompletedAt: now,
        passwordSetOnce: true,
        mustChangePassword: false,
        passwordUpdatedAt: now,
        passwordAuditLog: [
          {
            action: 'first_access',
            at: now,
            ip: clientIp,
            byEmail: cleanEmail,
            byUid: uid,
            byRole: 'super_admin',
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      db.users[uid] = profile;
      return { user: sanitizePublicUser(profile, uid), status: 201 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange('users');
    const token = signSessionToken(result.user);
    setSessionCookie(req, res, token);
    return res.status(201).json({ user: result.user });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Falha ao registrar conta.' });
  }
});

// ONLY SUPER ADMIN can set a member's password directly
app.post('/api/auth/super-admin/set-password', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsSuperAdmin(session)) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode definir a senha de um membro.',
    });
  }
  const targetUid = String(req.body?.uid || '').trim();
  const targetEmail = String(req.body?.email || '').trim().toLowerCase();
  const newPassword = String(req.body?.newPassword || '');
  const confirmPassword = String(req.body?.confirmPassword || '');
  const clientIp = getClientIp(req);

  if (!targetUid && !targetEmail) {
    return res.status(400).json({ error: 'Informe o membro que terá a senha alterada.' });
  }
  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({
      error: `A nova senha deve ter no mínimo ${MIN_PASSWORD_LENGTH} caracteres.`,
    });
  }
  if (confirmPassword && newPassword !== confirmPassword) {
    return res.status(400).json({ error: 'A confirmação da senha não confere.' });
  }

  try {
    const now = new Date().toISOString();
    const hashed = hashScryptPassword(newPassword);

    const result = await localStore.withLock((db) => {
      const found =
        (targetUid && db.users[targetUid]) ||
        (targetEmail &&
          Object.values(db.users).find(
            (u: any) => String(u?.email || '').toLowerCase().trim() === targetEmail
          ));
      if (!found) {
        return { error: 'Membro não encontrado.', status: 404 };
      }
      const auditEntry: PasswordAuditEntry = {
        action: 'super_admin_set_password',
        at: now,
        ip: clientIp,
        byEmail: session.email,
        byUid: session.uid,
        byRole: session.role,
      };
      found.passwordHash = hashed;
      delete (found as any).initialPasswordHash;
      found.firstAccessPending = false;
      found.firstAccessVersion = 2;
      found.firstAccessCompletedAt = found.firstAccessCompletedAt || now;
      found.passwordSetOnce = true;
      found.mustChangePassword = false;
      found.passwordUpdatedAt = now;
      found.passwordAuditLog = appendPasswordAudit(found, auditEntry);
      found.updatedAt = now;
      db.users[found.uid] = found;
      return { user: sanitizePublicUser(found, found.uid), status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }

    // Best-effort sync to Firestore
    try {
      const fsData = await lookupFirestoreUserByEmail(result.user.email);
      for (const m of fsData.matched || []) {
        await fbSetDoc(
          fbDoc(fsData.db, 'users', m.id),
          {
            passwordHash: hashed,
            initialPasswordHash: fbDeleteField(),
            firstAccessPending: false,
            firstAccessVersion: 2,
            firstAccessCompletedAt: result.user.firstAccessCompletedAt,
            passwordSetOnce: true,
            mustChangePassword: false,
            passwordUpdatedAt: now,
            passwordAuditLog: result.user.passwordAuditLog,
            updatedAt: now,
          },
          { merge: true }
        ).catch(() => {});
      }
    } catch {}

    clearLoginFailures(result.user.email);
    localStore.broadcastChange('users');
    return res.json({
      ok: true,
      message: `Nova senha definida para ${result.user.name}.`,
      user: result.user,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao definir nova senha.' });
  }
});

// ONLY SUPER ADMIN can reset a member back to "first access pending"
app.post('/api/auth/super-admin/reset-first-access', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsSuperAdmin(session)) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode redefinir o primeiro acesso de um membro.',
    });
  }
  const targetUid = String(req.body?.uid || '').trim();
  const targetEmail = String(req.body?.email || '').trim().toLowerCase();
  const clientIp = getClientIp(req);

  if (!targetUid && !targetEmail) {
    return res.status(400).json({ error: 'Informe o membro que terá o primeiro acesso redefinido.' });
  }

  try {
    const now = new Date().toISOString();
    const result = await localStore.withLock((db) => {
      const found =
        (targetUid && db.users[targetUid]) ||
        (targetEmail &&
          Object.values(db.users).find(
            (u: any) => String(u?.email || '').toLowerCase().trim() === targetEmail
          ));
      if (!found) {
        return { error: 'Membro não encontrado.', status: 404 };
      }
      const auditEntry: PasswordAuditEntry = {
        action: 'super_admin_reset_first_access',
        at: now,
        ip: clientIp,
        byEmail: session.email,
        byUid: session.uid,
        byRole: session.role,
      };
      delete found.passwordHash;
      delete (found as any).initialPasswordHash;
      delete found.firstAccessCompletedAt;
      found.firstAccessPending = true;
      found.firstAccessVersion = 2;
      found.passwordSetOnce = false;
      found.mustChangePassword = false;
      found.passwordUpdatedAt = now;
      found.passwordAuditLog = appendPasswordAudit(found, auditEntry);
      found.updatedAt = now;
      db.users[found.uid] = found;
      return { user: sanitizePublicUser(found, found.uid), status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }

    // Best-effort sync to Firestore
    try {
      const fsData = await lookupFirestoreUserByEmail(result.user.email);
      for (const m of fsData.matched || []) {
        await fbSetDoc(
          fbDoc(fsData.db, 'users', m.id),
          {
            passwordHash: fbDeleteField(),
            initialPasswordHash: fbDeleteField(),
            firstAccessCompletedAt: fbDeleteField(),
            firstAccessPending: true,
            firstAccessVersion: 2,
            passwordSetOnce: false,
            mustChangePassword: false,
            passwordUpdatedAt: now,
            passwordAuditLog: result.user.passwordAuditLog,
            updatedAt: now,
          },
          { merge: true }
        ).catch(() => {});
      }
    } catch {}

    clearLoginFailures(result.user.email);
    localStore.broadcastChange('users');
    return res.json({
      ok: true,
      message: `Primeiro acesso redefinido para ${result.user.name}. No próximo login, a pessoa escolherá uma nova senha.`,
      user: result.user,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao redefinir primeiro acesso.' });
  }
});

// Keep legacy endpoint restricted to super_admin with min 8 chars + audit log
app.post('/api/auth/reset-password', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsSuperAdmin(session)) {
    return res.status(403).json({ error: 'Apenas o Super Administrador pode redefinir senhas.' });
  }
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const newPassword = String(req.body?.newPassword || '');
  const clientIp = getClientIp(req);
  if (!cleanEmail) {
    return res.status(400).json({ error: 'Informe o e-mail da conta.' });
  }

  try {
    const result = await localStore.withLock((db) => {
      const found = Object.values(db.users).find(
        (u: any) => (u.email || '').toLowerCase().trim() === cleanEmail
      ) as StoredUserRecord | undefined;

      if (!found) {
        return { error: 'Nenhuma conta encontrada para este e-mail.', status: 404 };
      }
      const now = new Date().toISOString();
      if (newPassword) {
        if (newPassword.length < MIN_PASSWORD_LENGTH) {
          return {
            error: `A nova senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
            status: 400,
          };
        }
        found.passwordHash = hashScryptPassword(newPassword);
        delete (found as any).initialPasswordHash;
        found.firstAccessPending = false;
        found.firstAccessVersion = 2;
        found.firstAccessCompletedAt = found.firstAccessCompletedAt || now;
        found.passwordSetOnce = true;
        found.mustChangePassword = false;
        found.passwordUpdatedAt = now;
        found.passwordAuditLog = appendPasswordAudit(found, {
          action: 'super_admin_set_password',
          at: now,
          ip: clientIp,
          byEmail: session.email,
          byUid: session.uid,
          byRole: session.role,
        });
        found.updatedAt = now;
        db.users[found.uid] = found;
        return { ok: true, message: 'Senha atualizada com sucesso.' };
      }
      delete found.passwordHash;
      delete (found as any).initialPasswordHash;
      delete found.firstAccessCompletedAt;
      found.firstAccessPending = true;
      found.firstAccessVersion = 2;
      found.passwordSetOnce = false;
      found.mustChangePassword = false;
      found.passwordUpdatedAt = now;
      found.passwordAuditLog = appendPasswordAudit(found, {
        action: 'super_admin_reset_first_access',
        at: now,
        ip: clientIp,
        byEmail: session.email,
        byUid: session.uid,
        byRole: session.role,
      });
      found.updatedAt = now;
      db.users[found.uid] = found;
      return {
        ok: true,
        message: 'Primeiro acesso redefinido. A pessoa escolherá uma nova senha no próximo login.',
      };
    });

    if ('error' in result) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    clearLoginFailures(cleanEmail);
    localStore.broadcastChange('users');
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao redefinir senha.' });
  }
});

// Admin creates ONLY profile + role — NO password, NO default password!
// New user completes first access alone on login screen.
app.post('/api/auth/users', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsAdmin(session)) {
    return res.status(403).json({ error: 'Apenas administradores podem cadastrar membros.' });
  }
  const { name, email, role, avatar } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !name) {
    return res.status(400).json({ error: 'Nome e e-mail são obrigatórios.' });
  }

  const resolvedRole =
    role === 'super_admin' ||
    role === 'media_admin' ||
    role === 'media_member' ||
    role === 'secretaria'
      ? role
      : 'media_member';

  if (resolvedRole === 'super_admin' && !userIsSuperAdmin(session)) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode criar outro Super Administrador.',
    });
  }

  const roleLabels: Record<string, string> = {
    super_admin: 'Super Administrador',
    media_admin: 'Administrador de Mídia',
    media_member: 'Membro da Mídia',
    secretaria: 'Secretaria',
  };

  try {
    const result = await localStore.withLock((db) => {
      const exists = Object.values(db.users).find(
        (u: any) => (u.email || '').toLowerCase() === cleanEmail
      );
      if (exists) {
        return { error: 'Já existe um membro cadastrado com este e-mail.', status: 409 };
      }

      const uid = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const now = new Date().toISOString();
      const newUser: StoredUserRecord = {
        uid,
        id: uid,
        name: String(name).trim(),
        email: cleanEmail,
        role: resolvedRole,
        roleLabel: roleLabels[resolvedRole],
        avatar:
          avatar ||
          'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&h=200&q=80',
        status: 'active',
        canManageChurchPage: resolvedRole === 'super_admin' || resolvedRole === 'media_admin',
        canManageFinances:
          resolvedRole === 'super_admin' ||
          resolvedRole === 'media_admin' ||
          resolvedRole === 'secretaria',
        firstAccessPending: true,
        firstAccessVersion: 2,
        mustChangePassword: false,
        passwordSetOnce: false,
        createdAt: now,
        updatedAt: now,
      };
      db.users[uid] = newUser;
      if (resolvedRole === 'super_admin') {
        db.admins[uid] = { uid, email: cleanEmail, createdAt: now };
      }
      return { user: sanitizePublicUser(newUser, uid), status: 201 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange(['users', 'admins']);
    return res.status(201).json({ user: result.user });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao criar membro.' });
  }
});

app.get('/api/auth/profile/:uid', requireAuth, (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  const { uid } = req.params;
  const fallbackEmail = String(req.query.email || '').trim().toLowerCase();

  if (!userIsAdmin(session) && session.uid !== uid && (!fallbackEmail || session.email !== fallbackEmail)) {
    return res.status(403).json({ error: 'Sem permissão para consultar este perfil.' });
  }

  const snap = localStore.readSnapshot();
  let found = snap.users[uid];
  if (!found && fallbackEmail) {
    found = Object.values(snap.users).find(
      (u: any) => (u.email || '').toLowerCase().trim() === fallbackEmail
    );
  }
  if (!found) {
    return res.status(404).json({ error: 'Perfil não encontrado.' });
  }
  return res.json({ user: sanitizePublicUser(found, uid) });
});

app.post('/api/firestore-auth/set-password', requireAuth, (_req, res) => {
  return res.status(410).json({
    error:
      'A senha definitiva é permanente. Use o primeiro acesso na tela de login ou solicite alteração ao Super Administrador no painel de membros.',
  });
});

// ==========================================
// GENERIC PERSISTENT DATABASE ENDPOINTS (WITH RBAC)
// ==========================================
app.get('/api/db/:col', (req, res) => {
  const { col } = req.params;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ error: `Coleção inválida: ${col}` });
  }
  if (col === 'media_drives' || col === 'media_drive_items') {
    return res.status(403).json({ error: 'Use /api/media-drives para acessar drives particulares.' });
  }
  if (col === 'studio_albums') {
    return res.status(403).json({ error: 'Use /api/studio-albums para acessar álbuns do Estúdio.' });
  }
  const user = getAuthenticatedUser(req);
  const perm = checkCollectionPermission(col, 'read', user);
  if (!perm.ok) {
    return res.status(perm.status).json({ error: perm.error });
  }
  const snap = localStore.readSnapshot();
  let items = Object.entries(snap[col] || {}).map(([id, doc]) => ({
    ...doc,
    id: doc?.id || id,
  }));
  if (col === 'users') {
    items = items.map((u) => sanitizePublicUser(u));
  }
  res.json({ items });
});

app.get('/api/db/:col/:id', (req, res) => {
  const { col, id } = req.params;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ error: `Coleção inválida: ${col}` });
  }
  if (col === 'media_drives' || col === 'media_drive_items') {
    return res.status(403).json({ error: 'Use /api/media-drives para acessar drives particulares.' });
  }
  if (col === 'studio_albums') {
    return res.status(403).json({ error: 'Use /api/studio-albums para acessar álbuns do Estúdio.' });
  }
  const user = getAuthenticatedUser(req);
  const perm = checkCollectionPermission(col, 'read', user);
  if (!perm.ok) {
    return res.status(perm.status).json({ error: perm.error });
  }
  const snap = localStore.readSnapshot();
  const doc = snap[col]?.[id];
  if (!doc) {
    return res.status(404).json({ error: 'Registro não encontrado.' });
  }
  res.json({ item: col === 'users' ? sanitizePublicUser(doc, id) : doc });
});

app.put('/api/db/:col/:id', async (req, res) => {
  const { col, id } = req.params;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ error: `Coleção inválida: ${col}` });
  }
  if (col === 'media_drives' || col === 'media_drive_items') {
    return res.status(403).json({ error: 'Use /api/media-drives para gerenciar drives particulares.' });
  }
  if (col === 'studio_albums') {
    return res.status(403).json({ error: 'Use /api/studio-albums para gerenciar álbuns do Estúdio.' });
  }
  if (col === 'loja_fire_orders' || col === 'loja_fire_order_photos') {
    return res.status(403).json({ error: 'Use /api/loja-fire/orders para criar ou alterar pedidos da loja.' });
  }
  const user = getAuthenticatedUser(req);
  const isPublicCreateAllowed = !user && PUBLIC_CREATE_COLLECTIONS.has(col);
  if (!isPublicCreateAllowed) {
    const perm = checkCollectionPermission(col, 'write', user);
    if (!perm.ok) {
      return res.status(perm.status).json({ error: perm.error });
    }
  }
  const merge = req.query.merge === 'true';
  const payload = req.body && typeof req.body === 'object' ? { ...req.body } : {};

  try {
    const result = await localStore.withLock((db) => {
      const existing = db[col][id];
      if (isPublicCreateAllowed && existing) {
        return { error: 'Autenticação necessária para alterar este registro.', status: 401 };
      }

      if (col === 'files' && !existing && !payload.eventId) {
        return {
          error: 'Novos envios de arquivos para o drive do site estão desativados.',
          status: 403,
        };
      }

      if (col === 'users') {
        stripProtectedUserFields(payload);
        if (!userIsSuperAdmin(user)) {
          delete payload.canCreateAlbums;
        }
        if (payload.role === 'super_admin' && !userIsSuperAdmin(user)) {
          return {
            error: 'Apenas o Super Administrador pode conceder permissão de Super Administrador.',
            status: 403,
          };
        }
      }

      const next = merge && existing ? { ...existing, ...payload } : { ...payload };
      if (!next.id && col !== 'settings') {
        next.id = id;
      }
      if (col === 'users') {
        preserveProtectedUserFields(next, existing);
      }
      db[col][id] = next;
      return { item: col === 'users' ? sanitizePublicUser(next, id) : next, status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange(col);
    res.json({ item: result.item });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao gravar registro.' });
  }
});

app.patch('/api/db/:col/:id', requireAuth, async (req, res) => {
  const { col, id } = req.params;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ error: `Coleção inválida: ${col}` });
  }
  if (col === 'media_drives' || col === 'media_drive_items') {
    return res.status(403).json({ error: 'Use /api/media-drives para gerenciar drives particulares.' });
  }
  if (col === 'studio_albums') {
    return res.status(403).json({ error: 'Use /api/studio-albums para gerenciar álbuns do Estúdio.' });
  }
  if (col === 'loja_fire_orders' || col === 'loja_fire_order_photos') {
    return res.status(403).json({ error: 'Use /api/loja-fire/orders para alterar pedidos da loja.' });
  }
  const user = (req as any).authUser as SessionPayload;
  const perm = checkCollectionPermission(col, 'write', user);
  if (!perm.ok) {
    return res.status(perm.status).json({ error: perm.error });
  }
  const updates = req.body && typeof req.body === 'object' ? { ...req.body } : {};

  try {
    const result = await localStore.withLock((db) => {
      const existing = db[col][id];
      if (!existing) {
        return { error: 'Registro não encontrado.', status: 404 };
      }
      if (col === 'users') {
        stripProtectedUserFields(updates);
        if (!userIsSuperAdmin(user)) {
          delete updates.canCreateAlbums;
        }
        if (updates.role === 'super_admin' && !userIsSuperAdmin(user)) {
          return {
            error: 'Apenas o Super Administrador pode conceder permissão de Super Administrador.',
            status: 403,
          };
        }
      }
      const next = { ...existing, ...updates };
      if (col === 'users') {
        preserveProtectedUserFields(next, existing);
      }
      db[col][id] = next;
      return { item: col === 'users' ? sanitizePublicUser(next, id) : next, status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange(col);
    res.json({ item: result.item });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao atualizar registro.' });
  }
});

app.delete('/api/db/:col/:id', requireAuth, async (req, res) => {
  const { col, id } = req.params;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ error: `Coleção inválida: ${col}` });
  }
  if (col === 'media_drives' || col === 'media_drive_items') {
    return res.status(403).json({ error: 'Use /api/media-drives para gerenciar drives particulares.' });
  }
  if (col === 'studio_albums') {
    return res.status(403).json({ error: 'Use /api/studio-albums para gerenciar álbuns do Estúdio.' });
  }
  if (col === 'loja_fire_orders' || col === 'loja_fire_order_photos') {
    return res.status(403).json({ error: 'Use /api/loja-fire/orders para excluir pedidos da loja.' });
  }
  const user = (req as any).authUser as SessionPayload;
  const perm = checkCollectionPermission(col, 'write', user);
  if (!perm.ok) {
    return res.status(perm.status).json({ error: perm.error });
  }

  try {
    let removedFileUrl = '';
    const deleteResult = await localStore.withLock((db) => {
      const existing = db[col][id];
      if (col === 'users' && existing?.role === 'super_admin') {
        const activeSuperAdmins = Object.values(db.users || {}).filter(
          (u: any) => u?.role === 'super_admin' && u?.status !== 'blocked' && u?.uid !== id && u?.id !== id
        );
        if (activeSuperAdmins.length === 0) {
          return {
            error: 'Não é permitido remover o último Super Administrador ativo.',
            status: 409,
          };
        }
      }
      if (col === 'files' && existing?.downloadUrl?.startsWith('/uploads/')) {
        removedFileUrl = existing.downloadUrl;
      }
      delete db[col][id];
      return { ok: true, status: 200 };
    });

    if ('error' in deleteResult) {
      return res.status(deleteResult.status).json({ error: deleteResult.error });
    }

    if (removedFileUrl) {
      const diskPath = path.join(UPLOADS_DIR, path.basename(removedFileUrl));
      fs.promises.unlink(diskPath).catch(() => {});
    }

    localStore.broadcastChange(col);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao excluir registro.' });
  }
});

app.post('/api/db/batch', requireAuth, async (req, res) => {
  const user = (req as any).authUser as SessionPayload;
  const ops = Array.isArray(req.body?.ops) ? req.body.ops : [];
  if (ops.length === 0) {
    return res.json({ success: true });
  }

  for (const op of ops) {
    if (!ALLOWED_COLLECTIONS.has(op?.col)) {
      return res.status(400).json({ error: `Coleção inválida no batch: ${op?.col}` });
    }
    if (op.col === 'media_drives' || op.col === 'media_drive_items') {
      return res.status(403).json({ error: 'Use /api/media-drives para gerenciar drives particulares.' });
    }
    if (op.col === 'studio_albums') {
      return res.status(403).json({ error: 'Use /api/studio-albums para gerenciar álbuns do Estúdio.' });
    }
    if (op.col === 'loja_fire_orders' || op.col === 'loja_fire_order_photos') {
      return res.status(403).json({ error: 'Use /api/loja-fire/orders para gerenciar pedidos da loja.' });
    }
    const perm = checkCollectionPermission(op.col, 'write', user);
    if (!perm.ok) {
      return res.status(perm.status).json({ error: perm.error });
    }
    if (op.col === 'users' && op.data?.role === 'super_admin' && !userIsSuperAdmin(user)) {
      return res.status(403).json({
        error: 'Apenas o Super Administrador pode conceder permissão de Super Administrador.',
      });
    }
  }

  try {
    const touched = new Set<string>();
    const filesToDelete: string[] = [];
    const batchSnap = localStore.readSnapshot();
    for (const op of ops) {
      if (op.col === 'files' && op.type === 'set' && !batchSnap.files?.[op.id] && !op.data?.eventId) {
        return res.status(403).json({
          error: 'Novos envios de arquivos para o drive do site estão desativados.',
        });
      }
    }

    await localStore.withLock((db) => {
      for (const op of ops) {
        const { type, col, id, data, merge } = op;
        touched.add(col);
        const safeData = data && typeof data === 'object' ? { ...data } : {};
        if (col === 'users') {
          stripProtectedUserFields(safeData);
        }
        if (type === 'set') {
          const existing = db[col][id] || {};
          const next = merge ? { ...existing, ...safeData } : { ...safeData };
          if (col === 'users') {
            preserveProtectedUserFields(next, existing);
          }
          db[col][id] = next;
        } else if (type === 'update') {
          if (db[col][id]) {
            const existing = db[col][id];
            const next = { ...existing, ...safeData };
            if (col === 'users') {
              preserveProtectedUserFields(next, existing);
            }
            db[col][id] = next;
          }
        } else if (type === 'delete') {
          const existing = db[col][id];
          if (col === 'files' && existing?.downloadUrl?.startsWith('/uploads/')) {
            filesToDelete.push(existing.downloadUrl);
          }
          delete db[col][id];
        }
      }
    });

    for (const fileUrl of filesToDelete) {
      const diskPath = path.join(UPLOADS_DIR, path.basename(fileUrl));
      fs.promises.unlink(diskPath).catch(() => {});
    }

    localStore.broadcastChange(Array.from(touched));
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao executar operação em lote.' });
  }
});

app.post('/api/db/:col/mirror', requireAuth, async (req, res) => {
  const { col } = req.params;
  if (
    !ALLOWED_COLLECTIONS.has(col) ||
    col === 'users' ||
    col === 'admins' ||
    col === 'media_drives' ||
    col === 'media_drive_items' ||
    col === 'studio_albums'
  ) {
    return res.status(400).json({ error: `Coleção não espelhável: ${col}` });
  }
  const user = (req as any).authUser as SessionPayload;
  const perm = checkCollectionPermission(col, 'write', user);
  if (!perm.ok) {
    return res.status(perm.status).json({ error: perm.error });
  }
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length === 0) {
    return res.json({ success: true, merged: 0 });
  }

  try {
    let merged = 0;
    await localStore.withLock((db) => {
      for (const item of items) {
        const id = item?.id || item?.firestoreDocId;
        if (!id) continue;
        const existing = db[col][id];
        if (existing?.localOnly) {
          const existingTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
          const incomingTime = new Date(item.updatedAt || item.createdAt || 0).getTime();
          if (existingTime >= incomingTime) continue;
        }
        db[col][id] = { ...item, id };
        merged++;
      }
    });
    res.json({ success: true, merged });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao espelhar registros no servidor.' });
  }
});

// ==========================================
// DRIVE DA MÍDIA — ISOLATED PRIVATE DRIVES PER PERSON
// ==========================================
const MEDIA_DRIVE_SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function isValidHttpDriveLink(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  if (trimmed.length < 10 || trimmed.length > 2000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function userCanAccessMediaDrive(
  session: SessionPayload,
  drive: any,
  usersMap: Record<string, any> = {}
): boolean {
  if (!session || !drive) return false;
  if (userIsSuperAdmin(session)) return true;

  if (drive.ownerUid && drive.ownerUid === session.uid) return true;
  if (drive.ownerAuthUid && drive.ownerAuthUid === session.uid) return true;
  if (
    drive.ownerEmail &&
    session.email &&
    String(drive.ownerEmail).trim().toLowerCase() === session.email.trim().toLowerCase()
  ) {
    return true;
  }
  const linkedUser = drive.ownerUid ? usersMap[drive.ownerUid] : null;
  if (linkedUser) {
    if (linkedUser.authUid && linkedUser.authUid === session.uid) return true;
    if (
      linkedUser.email &&
      session.email &&
      String(linkedUser.email).trim().toLowerCase() === session.email.trim().toLowerCase()
    ) {
      return true;
    }
  }
  return false;
}

app.get('/api/media-drives', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  const searchQuery = String(req.query.q || '').trim().toLowerCase();
  const isSuper = userIsSuperAdmin(session);

  await localStore
    .withLock((db) => {
      seedInitialMediaDrivesInDb(db, new Date().toISOString());
    })
    .catch(() => {});

  const snap = localStore.readSnapshot();
  const usersMap = snap.users || {};
  const allDrives = Object.values(snap.media_drives || {}) as any[];
  const accessibleDrives = allDrives.filter((d) =>
    userCanAccessMediaDrive(session, d, usersMap)
  );

  // Search strictly AFTER ownership scoping so a regular user can NEVER probe other people's drives
  const filteredDrives = searchQuery
    ? accessibleDrives.filter((d) =>
        String(d.name || '')
          .toLowerCase()
          .includes(searchQuery)
      )
    : accessibleDrives;

  const accessibleIds = new Set(accessibleDrives.map((d) => d.id));
  const allItems = Object.values(snap.media_drive_items || {}) as any[];
  const visibleItems = allItems.filter(
    (item) => item && accessibleIds.has(item.driveId)
  );

  const usersForLinking = isSuper
    ? Object.values(usersMap)
        .map((u: any) => sanitizePublicUser(u, u.uid || u.id))
        .filter((u: any) => u && u.status !== 'blocked')
    : [];

  res.setHeader('Cache-Control', 'no-store');
  return res.json({
    drives: filteredDrives.sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR')
    ),
    items: visibleItems,
    usersForLinking,
  });
});

app.get('/api/media-drives/:id', requireAuth, (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  const driveId = String(req.params.id || '').trim();
  const snap = localStore.readSnapshot();
  const drive = snap.media_drives?.[driveId];
  const isSuper = userIsSuperAdmin(session);

  if (!drive || !userCanAccessMediaDrive(session, drive, snap.users || {})) {
    if (!isSuper) {
      return res.status(403).json({ error: 'Sem permissão para acessar este drive particular.' });
    }
    return res.status(404).json({ error: 'Drive não encontrado.' });
  }

  const items = Object.values(snap.media_drive_items || {}).filter(
    (item: any) => item && item.driveId === drive.id
  );
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ drive, items });
});

app.post('/api/media-drives', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsSuperAdmin(session)) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode adicionar pessoas ao Drive da Mídia.',
    });
  }

  const cleanName = String(req.body?.name || '').trim().slice(0, 120);
  if (!cleanName) {
    return res.status(400).json({ error: 'Informe o nome da pessoa.' });
  }

  const requestedOwnerUid =
    req.body?.ownerUid === null || req.body?.ownerUid === ''
      ? null
      : String(req.body?.ownerUid || '').trim().slice(0, 128) || null;
  const ownerSnapshot =
    req.body?.ownerSnapshot && typeof req.body.ownerSnapshot === 'object'
      ? req.body.ownerSnapshot
      : null;

  const requestedId = String(req.body?.id || '').trim();
  const driveId =
    requestedId && MEDIA_DRIVE_SAFE_ID_RE.test(requestedId)
      ? requestedId
      : `drv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const now = new Date().toISOString();

  try {
    const result = await localStore.withLock((db) => {
      if (!db.media_drives) db.media_drives = {};
      if (db.media_drives[driveId]) {
        return { error: 'Já existe um drive com este identificador.', status: 409 };
      }

      let linkedUser: any = null;
      if (requestedOwnerUid) {
        linkedUser =
          db.users?.[requestedOwnerUid] ||
          Object.values(db.users || {}).find(
            (u: any) => u?.uid === requestedOwnerUid || u?.id === requestedOwnerUid
          ) ||
          (ownerSnapshot && (ownerSnapshot.uid === requestedOwnerUid || ownerSnapshot.id === requestedOwnerUid)
            ? ownerSnapshot
            : null);
        if (!linkedUser) {
          return {
            error: 'Conta não encontrada. Vincule apenas a uma conta já cadastrada.',
            status: 404,
          };
        }
      }

      const record = {
        id: driveId,
        name: cleanName,
        ownerUid: linkedUser ? String(linkedUser.uid || linkedUser.id || requestedOwnerUid) : null,
        ownerAuthUid: linkedUser?.authUid ? String(linkedUser.authUid) : null,
        ownerName: linkedUser?.name ? String(linkedUser.name) : null,
        ownerEmail: linkedUser?.email ? String(linkedUser.email).toLowerCase() : null,
        ownerAvatar: linkedUser?.avatar ? String(linkedUser.avatar) : null,
        createdByUid: session.uid,
        createdAt: now,
        updatedAt: now,
      };
      db.media_drives[driveId] = record;
      if (!db.settings) db.settings = {};
      db.settings.media_drives_seeded = { seeded: true, updatedAt: now };
      return { drive: record, status: 201 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange('media_drives');
    return res.status(201).json({ drive: result.drive });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao criar drive.' });
  }
});

app.patch('/api/media-drives/:id', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsSuperAdmin(session)) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode editar ou vincular drives.',
    });
  }

  const driveId = String(req.params.id || '').trim();
  const hasName = typeof req.body?.name === 'string';
  const cleanName = hasName ? String(req.body.name).trim().slice(0, 120) : undefined;
  const hasOwnerUid = 'ownerUid' in (req.body || {});
  const requestedOwnerUid = hasOwnerUid
    ? req.body.ownerUid === null || req.body.ownerUid === ''
      ? null
      : String(req.body.ownerUid).trim().slice(0, 128) || null
    : undefined;
  const ownerSnapshot =
    req.body?.ownerSnapshot && typeof req.body.ownerSnapshot === 'object'
      ? req.body.ownerSnapshot
      : null;

  if (hasName && !cleanName) {
    return res.status(400).json({ error: 'Informe um nome válido para o drive.' });
  }

  const now = new Date().toISOString();

  try {
    const result = await localStore.withLock((db) => {
      const existing = db.media_drives?.[driveId];
      if (!existing) {
        return { error: 'Drive não encontrado.', status: 404 };
      }

      let nextOwnerUid = existing.ownerUid ?? null;
      let nextOwnerAuthUid = existing.ownerAuthUid ?? null;
      let nextOwnerName = existing.ownerName ?? null;
      let nextOwnerEmail = existing.ownerEmail ?? null;
      let nextOwnerAvatar = existing.ownerAvatar ?? null;

      if (hasOwnerUid) {
        if (!requestedOwnerUid) {
          nextOwnerUid = null;
          nextOwnerAuthUid = null;
          nextOwnerName = null;
          nextOwnerEmail = null;
          nextOwnerAvatar = null;
        } else {
          const linkedUser =
            db.users?.[requestedOwnerUid] ||
            Object.values(db.users || {}).find(
              (u: any) => u?.uid === requestedOwnerUid || u?.id === requestedOwnerUid
            ) ||
            (ownerSnapshot &&
            (ownerSnapshot.uid === requestedOwnerUid || ownerSnapshot.id === requestedOwnerUid)
              ? ownerSnapshot
              : null);
          if (!linkedUser) {
            return {
              error: 'Conta não encontrada. Vincule apenas a uma conta já cadastrada.',
              status: 404,
            };
          }
          nextOwnerUid = String(linkedUser.uid || linkedUser.id || requestedOwnerUid);
          nextOwnerAuthUid = linkedUser.authUid ? String(linkedUser.authUid) : null;
          nextOwnerName = linkedUser.name ? String(linkedUser.name) : null;
          nextOwnerEmail = linkedUser.email ? String(linkedUser.email).toLowerCase() : null;
          nextOwnerAvatar = linkedUser.avatar ? String(linkedUser.avatar) : null;
        }
      }

      const updated = {
        ...existing,
        ...(cleanName ? { name: cleanName } : {}),
        ownerUid: nextOwnerUid,
        ownerAuthUid: nextOwnerAuthUid,
        ownerName: nextOwnerName,
        ownerEmail: nextOwnerEmail,
        ownerAvatar: nextOwnerAvatar,
        updatedAt: now,
      };
      db.media_drives[driveId] = updated;

      if (hasOwnerUid && db.media_drive_items) {
        for (const [itemId, item] of Object.entries(db.media_drive_items)) {
          if (item && (item as any).driveId === driveId) {
            db.media_drive_items[itemId] = {
              ...(item as any),
              ownerUid: nextOwnerUid,
              ownerAuthUid: nextOwnerAuthUid,
              updatedAt: now,
            };
          }
        }
      }

      return { drive: updated, status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange(['media_drives', 'media_drive_items']);
    return res.json({ drive: result.drive });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao atualizar drive.' });
  }
});

app.delete('/api/media-drives/:id', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsSuperAdmin(session)) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode remover drives de pessoas.',
    });
  }
  const driveId = String(req.params.id || '').trim();

  try {
    const result = await localStore.withLock((db) => {
      if (!db.media_drives?.[driveId]) {
        return { error: 'Drive não encontrado.', status: 404 };
      }
      delete db.media_drives[driveId];
      for (const [itemId, item] of Object.entries(db.media_drive_items || {})) {
        if (item && (item as any).driveId === driveId) {
          delete db.media_drive_items[itemId];
        }
      }
      return { ok: true, status: 200 };
    });
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange(['media_drives', 'media_drive_items']);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao remover drive.' });
  }
});

app.post('/api/media-drives/:id/items', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  const driveId = String(req.params.id || '').trim();
  const kind = req.body?.kind === 'useful_link' ? 'useful_link' : 'folder';
  const cleanName = String(req.body?.name || '').trim().slice(0, 160);
  const cleanUrl = String(req.body?.url || '').trim().slice(0, 2000);

  if (!cleanName) {
    return res.status(400).json({ error: 'Informe o nome da pasta ou link.' });
  }
  if (!isValidHttpDriveLink(cleanUrl)) {
    return res.status(400).json({ error: 'Informe um link do drive válido iniciando com https://.' });
  }

  const now = new Date().toISOString();
  const requestedItemId = String(req.body?.id || '').trim();
  const itemId =
    requestedItemId && MEDIA_DRIVE_SAFE_ID_RE.test(requestedItemId)
      ? requestedItemId
      : `mitem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  try {
    const result = await localStore.withLock((db) => {
      const drive = db.media_drives?.[driveId];
      if (!drive || !userCanAccessMediaDrive(session, drive, db.users || {})) {
        return { error: 'Sem permissão para adicionar itens neste drive.', status: 403 };
      }
      if (!db.media_drive_items) db.media_drive_items = {};
      const record = {
        id: itemId,
        driveId: drive.id,
        ownerUid: drive.ownerUid ?? null,
        ownerAuthUid: drive.ownerAuthUid ?? null,
        kind,
        name: cleanName,
        url: cleanUrl,
        isFavorite: Boolean(req.body?.isFavorite),
        createdByUid: session.uid,
        createdAt: now,
        updatedAt: now,
      };
      db.media_drive_items[itemId] = record;
      return { item: record, status: 201 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange('media_drive_items');
    return res.status(201).json({ item: result.item });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao adicionar link do drive.' });
  }
});

app.patch('/api/media-drives/:id/items/:itemId', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  const driveId = String(req.params.id || '').trim();
  const itemId = String(req.params.itemId || '').trim();
  const updates = req.body && typeof req.body === 'object' ? req.body : {};

  if (typeof updates.name === 'string' && !updates.name.trim()) {
    return res.status(400).json({ error: 'Informe um nome válido.' });
  }
  if (typeof updates.url === 'string' && !isValidHttpDriveLink(updates.url)) {
    return res.status(400).json({ error: 'Informe um link do drive válido iniciando com https://.' });
  }

  const now = new Date().toISOString();

  try {
    const result = await localStore.withLock((db) => {
      const drive = db.media_drives?.[driveId];
      if (!drive || !userCanAccessMediaDrive(session, drive, db.users || {})) {
        return { error: 'Sem permissão para editar este drive.', status: 403 };
      }
      const existing = db.media_drive_items?.[itemId];
      if (!existing || existing.driveId !== driveId) {
        return { error: 'Item não encontrado neste drive.', status: 404 };
      }

      const next = {
        ...existing,
        ...(typeof updates.name === 'string' ? { name: updates.name.trim().slice(0, 160) } : {}),
        ...(typeof updates.url === 'string' ? { url: updates.url.trim().slice(0, 2000) } : {}),
        ...(updates.kind === 'folder' || updates.kind === 'useful_link' ? { kind: updates.kind } : {}),
        ...(typeof updates.isFavorite === 'boolean' ? { isFavorite: updates.isFavorite } : {}),
        updatedAt: now,
      };
      db.media_drive_items[itemId] = next;
      return { item: next, status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange('media_drive_items');
    return res.json({ item: result.item });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao editar item do drive.' });
  }
});

app.delete('/api/media-drives/:id/items/:itemId', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  const driveId = String(req.params.id || '').trim();
  const itemId = String(req.params.itemId || '').trim();

  try {
    const result = await localStore.withLock((db) => {
      const drive = db.media_drives?.[driveId];
      if (!drive || !userCanAccessMediaDrive(session, drive, db.users || {})) {
        return { error: 'Sem permissão para excluir itens deste drive.', status: 403 };
      }
      const existing = db.media_drive_items?.[itemId];
      if (!existing || existing.driveId !== driveId) {
        return { error: 'Item não encontrado neste drive.', status: 404 };
      }
      delete db.media_drive_items[itemId];
      return { ok: true, status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange('media_drive_items');
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao excluir item do drive.' });
  }
});

// ==========================================
// ESTÚDIO DE ÁLBUNS — CRIAÇÃO, PUBLICAÇÃO E CONTROLE ADMIN
// ==========================================
const RESERVED_STATIC_ALBUM_SLUGS = new Set([
  'fire-midia',
  'culto-da-familia-27-12',
  'feliz-2027',
]);
const STUDIO_VALID_FONTS = new Set(['Poppins', 'Lora', 'Work Sans', 'Caladea']);
const STUDIO_VALID_TEMPLATES = new Set([
  'claro',
  'escuro',
  'ano-novo-2027',
  'jovens',
  'ceia',
  'congresso',
]);
const STUDIO_SAFE_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;

function findLiveUserRecord(usersMap: Record<string, any>, uid?: string, email?: string) {
  if (uid && usersMap[uid]) return usersMap[uid];
  const emailLower = String(email || '').trim().toLowerCase();
  return Object.values(usersMap || {}).find(
    (u: any) =>
      u &&
      ((uid && (u.uid === uid || u.id === uid || u.authUid === uid)) ||
        (emailLower && String(u.email || '').trim().toLowerCase() === emailLower))
  );
}

function userHasAlbumCreationPermission(session: SessionPayload, usersMap: Record<string, any>): boolean {
  if (userIsSuperAdmin(session)) return true;
  if (session.role === 'secretaria') return false;
  const live = findLiveUserRecord(usersMap, session.uid, session.email);
  if (live) {
    if (live.status === 'blocked') return false;
    return live.canCreateAlbums !== false;
  }
  return session.canCreateAlbums !== false;
}

function userOwnsStudioAlbum(session: SessionPayload, album: any, usersMap: Record<string, any>): boolean {
  if (!session || !album) return false;
  if (album.ownerUid && album.ownerUid === session.uid) return true;
  if (album.ownerAuthUid && album.ownerAuthUid === session.uid) return true;
  const liveOwner = album.ownerUid ? findLiveUserRecord(usersMap, album.ownerUid) : null;
  if (liveOwner) {
    if (liveOwner.authUid && liveOwner.authUid === session.uid) return true;
    if (
      liveOwner.email &&
      session.email &&
      String(liveOwner.email).trim().toLowerCase() === session.email.trim().toLowerCase()
    ) {
      return true;
    }
  }
  return false;
}

function slugifyStudioServerTitle(title: string): string {
  const base = (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || `album-${Date.now().toString(36)}`;
}

function generateUniqueStudioSlug(
  desiredTitleOrSlug: string,
  studioAlbumsMap: Record<string, any>,
  excludeId?: string
): string {
  const base = slugifyStudioServerTitle(desiredTitleOrSlug);
  const taken = new Set<string>(RESERVED_STATIC_ALBUM_SLUGS);
  for (const [docId, docVal] of Object.entries(studioAlbumsMap || {})) {
    if (excludeId && docId === excludeId) continue;
    const s = String((docVal as any)?.slug || docId || '').trim().toLowerCase();
    if (s) taken.add(s);
  }
  if (!taken.has(base)) return base;
  for (let i = 2; i < 200; i++) {
    const candidate = `${base.slice(0, 58)}-${i}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base.slice(0, 50)}-${Date.now().toString(36)}`;
}

function extractDriveFolderIdFromStudioUrl(rawUrl: string): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!isValidStudioHttpUrl(trimmed)) return null;
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,120})/i);
  if (folderMatch && STUDIO_SAFE_DRIVE_ID_RE.test(folderMatch[1])) return folderMatch[1];
  const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,120})/i);
  if (queryMatch && STUDIO_SAFE_DRIVE_ID_RE.test(queryMatch[1])) return queryMatch[1];
  try {
    const parsed = new URL(trimmed);
    const idParam = parsed.searchParams.get('id');
    if (idParam && STUDIO_SAFE_DRIVE_ID_RE.test(idParam)) return idParam;
  } catch {}
  return null;
}

function validateAndSanitizeStudioInput(body: any, existingStudio?: any):
  | {
      ok: true;
      title?: string;
      description?: string;
      eventDate?: string;
      studio?: any;
      driveFolders?: any[];
    }
  | { ok: false; error: string } {
  const out: any = { ok: true };

  if ('title' in body) {
    const rawTitle = String(body.title ?? '').trim();
    if (!rawTitle) {
      return { ok: false, error: 'Informe um título para o álbum.' };
    }
    if (containsForbiddenCode(rawTitle)) {
      return { ok: false, error: 'Código ou HTML não são permitidos nos textos do álbum.' };
    }
    out.title = rawTitle.slice(0, 120);
  }

  if ('description' in body) {
    const rawDesc = String(body.description ?? '').trim();
    if (containsForbiddenCode(rawDesc)) {
      return { ok: false, error: 'Código ou HTML não são permitidos na descrição do álbum.' };
    }
    out.description = rawDesc.slice(0, 220);
  }

  if ('eventDate' in body) {
    const rawDate = String(body.eventDate ?? '').trim();
    if (rawDate && !/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
      return { ok: false, error: 'Data do álbum inválida (use o formato AAAA-MM-DD).' };
    }
    out.eventDate = rawDate || new Date().toISOString().slice(0, 10);
  }

  if ('studio' in body) {
    const st = body.studio;
    if (!st || typeof st !== 'object') {
      return { ok: false, error: 'Configuração de aparência inválida.' };
    }
    const base = existingStudio
      ? { ...cloneTemplateStudio(existingStudio.templateId), ...existingStudio }
      : cloneTemplateStudio(st.templateId);

    const templateId = STUDIO_VALID_TEMPLATES.has(st.templateId) ? st.templateId : base.templateId;
    const fontFamily = STUDIO_VALID_FONTS.has(st.fontFamily) ? st.fontFamily : base.fontFamily;

    const parseColorField = (c: any, fallback: any) => {
      if (!c || typeof c !== 'object') return fallback;
      const mode = c.mode === 'gradient' ? 'gradient' : 'solid';
      return {
        mode,
        primary: normalizeHexColor(c.primary, fallback.primary),
        secondary: normalizeHexColor(c.secondary || c.primary, fallback.secondary || fallback.primary),
      };
    };

    const primaryButtonRaw =
      'primaryButtonLabel' in st ? String(st.primaryButtonLabel ?? '').trim() : base.primaryButtonLabel;
    if (containsForbiddenCode(primaryButtonRaw)) {
      return { ok: false, error: 'Código ou HTML não são permitidos nos botões do álbum.' };
    }

    const extraTexts: string[] = [];
    if ('extraTexts' in st) {
      if (!Array.isArray(st.extraTexts)) {
        return { ok: false, error: 'Lista de textos extras inválida.' };
      }
      for (const t of st.extraTexts.slice(0, 4)) {
        const clean = String(t ?? '').trim();
        if (containsForbiddenCode(clean)) {
          return { ok: false, error: 'Código ou HTML não são permitidos nos textos extras.' };
        }
        if (clean) extraTexts.push(clean.slice(0, 220));
      }
    } else if (Array.isArray(base.extraTexts)) {
      extraTexts.push(...base.extraTexts);
    }

    const extraButtons: Array<{ id: string; label: string; url?: string }> = [];
    if ('extraButtons' in st) {
      if (!Array.isArray(st.extraButtons)) {
        return { ok: false, error: 'Lista de botões extras inválida.' };
      }
      for (const [idx, b] of st.extraButtons.slice(0, 6).entries()) {
        if (!b || typeof b !== 'object') continue;
        const label = String((b as any).label ?? '').trim();
        if (!label) {
          return { ok: false, error: 'Informe um texto válido para o botão.' };
        }
        if (containsForbiddenCode(label)) {
          return { ok: false, error: 'Código ou HTML não são permitidos nos textos dos botões.' };
        }
        const url = String((b as any).url ?? '').trim();
        if (url && !isValidStudioHttpUrl(url)) {
          return { ok: false, error: 'Informe apenas links válidos iniciando com https:// nos botões.' };
        }
        extraButtons.push({
          id:
            String((b as any).id || `btn_${idx + 1}`)
              .replace(/[^a-zA-Z0-9_-]/g, '')
              .slice(0, 40) || `btn_${idx + 1}`,
          label: label.slice(0, 60),
          ...(url ? { url: url.slice(0, 2000) } : {}),
        });
      }
    } else if (Array.isArray(base.extraButtons)) {
      extraButtons.push(...base.extraButtons);
    }

    const coverImages: string[] = [];
    if ('coverImages' in st) {
      if (!Array.isArray(st.coverImages)) {
        return { ok: false, error: 'Lista de fotos de capa inválida.' };
      }
      for (const img of st.coverImages.slice(0, 4)) {
        if (typeof img !== 'string') {
          return { ok: false, error: 'Imagem de capa inválida.' };
        }
        const trimmedImg = img.trim();
        const isSafeDataImage = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmedImg);
        const isSafeRemote = isValidStudioHttpUrl(trimmedImg) && trimmedImg.startsWith('https://');
        if (!isSafeDataImage && !isSafeRemote) {
          return { ok: false, error: 'Use apenas imagens JPG, PNG ou WebP válidas para capa e fotos.' };
        }
        if (trimmedImg.length > 550_000) {
          return { ok: false, error: 'Uma das imagens de capa ultrapassou o limite permitido.' };
        }
        coverImages.push(trimmedImg);
      }
    } else if (Array.isArray(base.coverImages)) {
      coverImages.push(...base.coverImages);
    }

    out.studio = {
      templateId,
      fontFamily,
      background: parseColorField(st.background, base.background),
      buttonColor: parseColorField(st.buttonColor, base.buttonColor),
      textColor: parseColorField(st.textColor, base.textColor),
      coverImages,
      primaryButtonLabel: (primaryButtonRaw || 'Abrir álbum →').slice(0, 60),
      extraTexts,
      extraButtons,
    };
  }

  if ('driveFolders' in body) {
    if (!Array.isArray(body.driveFolders)) {
      return { ok: false, error: 'Lista de pastas do drive inválida.' };
    }
    const cleanFolders: Array<{ id: string; name: string; folderId: string; url: string; createdAt: string }> = [];
    const seenFolderIds = new Set<string>();
    for (const [idx, item] of body.driveFolders.slice(0, 20).entries()) {
      if (!item || typeof item !== 'object') {
        return { ok: false, error: 'Pasta do drive inválida.' };
      }
      const name = String((item as any).name ?? '').trim();
      if (!name) {
        return { ok: false, error: 'Informe o nome de cada pasta do drive.' };
      }
      if (containsForbiddenCode(name)) {
        return { ok: false, error: 'Código ou HTML não são permitidos no nome da pasta.' };
      }
      const rawUrl = String((item as any).url ?? '').trim();
      if (!rawUrl) {
        return { ok: false, error: `Cole o link do drive para a pasta "${name}".` };
      }
      if (!isValidStudioHttpUrl(rawUrl)) {
        return { ok: false, error: `Link do drive inválido na pasta "${name}". Use um link válido iniciando com https://.` };
      }
      const folderId = extractDriveFolderIdFromStudioUrl(rawUrl);
      if (!folderId) {
        return { ok: false, error: `Não foi possível identificar o endereço da pasta do drive em "${name}".` };
      }
      if (seenFolderIds.has(folderId)) continue;
      seenFolderIds.add(folderId);
      cleanFolders.push({
        id:
          String((item as any).id || `drv_${folderId.slice(0, 12)}_${idx}`)
            .replace(/[^a-zA-Z0-9_-]/g, '')
            .slice(0, 80) || `drv_${folderId.slice(0, 12)}`,
        name: name.slice(0, 80),
        folderId,
        url: `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}?usp=sharing`,
        createdAt: String((item as any).createdAt || new Date().toISOString()),
      });
    }
    out.driveFolders = cleanFolders;
  }

  return out;
}

app.patch('/api/users/:uid/album-permission', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsSuperAdmin(session)) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode alterar a autorização do Estúdio de Álbuns.',
    });
  }
  const targetUid = String(req.params.uid || '').trim();
  if (typeof req.body?.canCreateAlbums !== 'boolean') {
    return res.status(400).json({ error: 'Valor inválido para autorização de álbuns.' });
  }
  const nextAllowed = Boolean(req.body.canCreateAlbums);
  const now = new Date().toISOString();

  try {
    const result = await localStore.withLock((db) => {
      const entry = Object.entries(db.users || {}).find(
        ([k, u]: [string, any]) => k === targetUid || u?.uid === targetUid || u?.id === targetUid
      );
      if (!entry) {
        return { error: 'Usuário não encontrado.', status: 404 };
      }
      const [key, userDoc] = entry;
      if ((userDoc.role === 'super_admin' || isSuperAdminEmail(userDoc.email)) && !nextAllowed) {
        return {
          error: 'O Super Administrador sempre mantém autorização para criar álbuns.',
          status: 400,
        };
      }
      const updated = {
        ...userDoc,
        canCreateAlbums: nextAllowed,
        updatedAt: now,
      };
      db.users[key] = updated;
      return { user: sanitizePublicUser(updated, key), key, updated, status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }

    try {
      const db = getServerFirestore();
      await withTimeoutPromise(
        fbSetDoc(
          fbDoc(db, 'users', result.key),
          { canCreateAlbums: nextAllowed, updatedAt: now },
          { merge: true }
        ),
        6000
      );
    } catch {}

    localStore.broadcastChange('users');
    return res.json({ user: result.user });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao atualizar autorização.' });
  }
});

app.get('/api/studio-albums', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (session.role === 'secretaria') {
    return res.status(403).json({
      error: 'Apenas integrantes da equipe de mídia podem acessar o Estúdio de Álbuns.',
    });
  }
  const snap = localStore.readSnapshot();
  const usersMap = snap.users || {};
  const isSuper = userIsSuperAdmin(session);
  const allAlbums = Object.values(snap.studio_albums || {}) as any[];
  const visible = (isSuper
    ? allAlbums
    : allAlbums.filter((a) => userOwnsStudioAlbum(session, a, usersMap))
  ).sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));

  const usersForAuthorization = isSuper
    ? Object.values(usersMap)
        .map((u: any) => sanitizePublicUser(u, u.uid || u.id))
        .filter((u: any) => u && u.status !== 'blocked' && u.role !== 'secretaria')
        .sort((a: any, b: any) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'))
    : [];

  res.setHeader('Cache-Control', 'no-store');
  return res.json({
    albums: visible,
    canCreateAlbums: userHasAlbumCreationPermission(session, usersMap),
    usersForAuthorization,
  });
});

app.post('/api/studio-albums', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (session.role === 'secretaria') {
    return res.status(403).json({
      error: 'Apenas integrantes da equipe de mídia podem criar álbuns.',
    });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const validated = validateAndSanitizeStudioInput({
    title: body.title ?? '',
    description: body.description ?? '',
    eventDate: body.eventDate ?? new Date().toISOString().slice(0, 10),
    studio: body.studio ?? cloneTemplateStudio(body.templateId),
    driveFolders: Array.isArray(body.driveFolders) ? body.driveFolders : [],
  });
  if ('error' in validated) {
    return res.status(400).json({ error: validated.error });
  }

  const requestedStatus = body.status === 'published' ? 'published' : 'draft';
  if (requestedStatus === 'published' && (!validated.driveFolders || validated.driveFolders.length === 0)) {
    return res.status(400).json({ error: 'Adicione ao menos uma pasta do drive antes de publicar o álbum.' });
  }

  const now = new Date().toISOString();
  const albumId = `salb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  try {
    const result = await localStore.withLock((db) => {
      if (!db.studio_albums) db.studio_albums = {};
      if (!userHasAlbumCreationPermission(session, db.users || {})) {
        return {
          error: 'Sua autorização para criar novos álbuns foi removida pelo Super Administrador.',
          status: 403,
        };
      }
      const liveUser = findLiveUserRecord(db.users || {}, session.uid, session.email);
      const slug = generateUniqueStudioSlug(
        String(body.slug || validated.title || albumId),
        db.studio_albums
      );
      const record = {
        id: albumId,
        slug,
        title: validated.title!,
        description: validated.description || '',
        eventDate: validated.eventDate || now.slice(0, 10),
        ownerUid: session.uid,
        ownerAuthUid: liveUser?.authUid ? String(liveUser.authUid) : null,
        ownerName: String(liveUser?.name || session.name || 'PTB Mídia').trim().slice(0, 120),
        status: requestedStatus,
        studio: validated.studio,
        driveFolders: validated.driveFolders || [],
        publishedAt: requestedStatus === 'published' ? now : null,
        adminActionByUid: null,
        adminActionByName: null,
        adminActionAt: null,
        createdAt: now,
        updatedAt: now,
      };
      db.studio_albums[albumId] = record;
      return { album: record, status: 201 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }

    try {
      const db = getServerFirestore();
      await withTimeoutPromise(
        fbSetDoc(fbDoc(db, 'studio_albums', albumId), result.album, { merge: false }),
        8000
      );
    } catch {}

    localStore.broadcastChange(['studio_albums', 'settings']);
    return res.status(201).json({ album: result.album });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao criar álbum no Estúdio.' });
  }
});

app.patch('/api/studio-albums/:id', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (session.role === 'secretaria') {
    return res.status(403).json({ error: 'Sem permissão para editar álbuns.' });
  }
  const albumId = String(req.params.id || '').trim();
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const isSuper = userIsSuperAdmin(session);

  if (
    !isSuper &&
    (body.status === 'admin_disabled' || body.status === 'admin_canceled')
  ) {
    return res.status(403).json({ error: 'Apenas o Super Administrador pode desligar ou cancelar álbuns.' });
  }

  try {
    const snapBefore = localStore.readSnapshot();
    const existingBefore = snapBefore.studio_albums?.[albumId];
    if (!existingBefore) {
      return res.status(404).json({ error: 'Álbum não encontrado no Estúdio.' });
    }

    const validated = validateAndSanitizeStudioInput(body, existingBefore.studio);
    if ('error' in validated) {
      return res.status(400).json({ error: validated.error });
    }

    const now = new Date().toISOString();

    const result = await localStore.withLock((db) => {
      const existing = db.studio_albums?.[albumId];
      if (!existing) {
        return { error: 'Álbum não encontrado no Estúdio.', status: 404 };
      }
      if (!isSuper && !userOwnsStudioAlbum(session, existing, db.users || {})) {
        return { error: 'Você só pode editar os seus próprios álbuns.', status: 403 };
      }
      if (
        !isSuper &&
        (existing.status === 'admin_disabled' || existing.status === 'admin_canceled')
      ) {
        return {
          error: 'Este álbum foi desligado ou cancelado pelo Super Administrador e não pode ser reativado nem alterado.',
          status: 403,
        };
      }

      let nextStatus = existing.status;
      if (typeof body.status === 'string') {
        if (
          body.status === 'draft' ||
          body.status === 'published' ||
          body.status === 'paused' ||
          (isSuper && (body.status === 'admin_disabled' || body.status === 'admin_canceled'))
        ) {
          nextStatus = body.status;
        } else {
          return { error: 'Status de álbum inválido.', status: 400 };
        }
      }

      const nextFolders =
        validated.driveFolders !== undefined ? validated.driveFolders : existing.driveFolders || [];
      if (nextStatus === 'published' && nextFolders.length === 0) {
        return { error: 'Adicione ao menos uma pasta do drive antes de publicar o álbum.', status: 400 };
      }

      const nextTitle = validated.title !== undefined ? validated.title : existing.title;
      const nextSlug =
        typeof body.slug === 'string' && body.slug.trim() && body.slug.trim().toLowerCase() !== existing.slug
          ? generateUniqueStudioSlug(body.slug.trim(), db.studio_albums, albumId)
          : existing.slug;

      const updated = {
        ...existing,
        slug: nextSlug,
        title: nextTitle,
        description:
          validated.description !== undefined ? validated.description : existing.description,
        eventDate: validated.eventDate !== undefined ? validated.eventDate : existing.eventDate,
        studio: validated.studio !== undefined ? validated.studio : existing.studio,
        driveFolders: nextFolders,
        status: nextStatus,
        publishedAt:
          nextStatus === 'published'
            ? existing.publishedAt || now
            : existing.publishedAt ?? null,
        updatedAt: now,
      };
      db.studio_albums[albumId] = updated;
      return { album: updated, status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }

    try {
      const db = getServerFirestore();
      await withTimeoutPromise(
        fbSetDoc(fbDoc(db, 'studio_albums', albumId), result.album, { merge: false }),
        8000
      );
    } catch {}

    localStore.broadcastChange(['studio_albums', 'settings']);
    return res.json({ album: result.album });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao atualizar álbum do Estúdio.' });
  }
});

app.post('/api/studio-albums/:id/admin-status', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsSuperAdmin(session)) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode desligar, religar ou cancelar álbuns.',
    });
  }
  const albumId = String(req.params.id || '').trim();
  const targetStatus = req.body?.status;
  if (
    targetStatus !== 'admin_disabled' &&
    targetStatus !== 'published' &&
    targetStatus !== 'admin_canceled'
  ) {
    return res.status(400).json({ error: 'Ação administrativa inválida.' });
  }

  const now = new Date().toISOString();

  try {
    const result = await localStore.withLock((db) => {
      const existing = db.studio_albums?.[albumId];
      if (!existing) {
        return { error: 'Álbum não encontrado.', status: 404 };
      }
      const updated = {
        ...existing,
        status: targetStatus,
        publishedAt:
          targetStatus === 'published'
            ? existing.publishedAt || now
            : existing.publishedAt ?? null,
        adminActionByUid: session.uid,
        adminActionByName: session.name,
        adminActionAt: now,
        updatedAt: now,
      };
      db.studio_albums[albumId] = updated;
      return { album: updated, status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }

    try {
      const db = getServerFirestore();
      await withTimeoutPromise(
        fbSetDoc(fbDoc(db, 'studio_albums', albumId), result.album, { merge: false }),
        8000
      );
    } catch {}

    localStore.broadcastChange(['studio_albums', 'settings']);
    return res.json({ album: result.album });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao aplicar ação administrativa no álbum.' });
  }
});

app.delete('/api/studio-albums/:id', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (session.role === 'secretaria') {
    return res.status(403).json({ error: 'Sem permissão.' });
  }
  const albumId = String(req.params.id || '').trim();
  const isSuper = userIsSuperAdmin(session);

  try {
    const result = await localStore.withLock((db) => {
      const existing = db.studio_albums?.[albumId];
      if (!existing) return { error: 'Álbum não encontrado.', status: 404 };
      if (!isSuper && !userOwnsStudioAlbum(session, existing, db.users || {})) {
        return { error: 'Você só pode excluir os seus próprios rascunhos.', status: 403 };
      }
      if (
        !isSuper &&
        (existing.status === 'admin_disabled' || existing.status === 'admin_canceled')
      ) {
        return { error: 'Álbum bloqueado pelo Super Administrador.', status: 403 };
      }
      delete db.studio_albums[albumId];
      return { ok: true, status: 200 };
    });
    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    try {
      const db = getServerFirestore();
      await withTimeoutPromise(fbDeleteDoc(fbDoc(db, 'studio_albums', albumId)), 6000);
    } catch {}
    localStore.broadcastChange(['studio_albums', 'settings']);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao remover rascunho.' });
  }
});

// ==========================================
// LOJA DE ANO NOVO 2027 — SERVER-SIDE PRICING & ADMIN CONFIRMATION
// ==========================================
const LOJA_PIX_KEY_CANONICAL = 'a11624f4-9db8-49e4-9e8c-370c2a9793ed';
const LOJA_REVEALED_INCLUDED = 5;
const LOJA_REVEALED_BASE_PRICE = 10;
const LOJA_REVEALED_EXTRA_PRICE = 2;
const LOJA_REVEALED_MAX_PHOTOS = 20;
const LOJA_FRAME_UNIT_PRICE = 10;

const LOJA_PRODUCT_CATALOG_SERVER: Record<
  'combo_quadro_5_fotos' | 'fotos_5_reveladas' | 'quadro_moldura',
  { name: string; includesFrame: boolean; includesRevealed: boolean }
> = {
  combo_quadro_5_fotos: {
    name: 'Quadro + 5 fotos reveladas',
    includesFrame: true,
    includesRevealed: true,
  },
  fotos_5_reveladas: {
    name: '5 fotos reveladas',
    includesFrame: false,
    includesRevealed: true,
  },
  quadro_moldura: {
    name: 'Quadro com moldura',
    includesFrame: true,
    includesRevealed: false,
  },
};

function isSafeOrderPhotoDataUrl(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  if (val.length < 32 || val.length > 950000) return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val.trim());
}

function sanitizeOrderFilename(raw: unknown, fallback: string): string {
  const s = String(raw || '').trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  return (s || fallback).slice(0, 140);
}

app.post('/api/loja-fire/orders', async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const productSlug = String(body.productSlug || '').trim() as keyof typeof LOJA_PRODUCT_CATALOG_SERVER;
    const product = LOJA_PRODUCT_CATALOG_SERVER[productSlug];
    if (!product) {
      return res.status(400).json({ error: 'Produto inválido. Escolha uma opção da Loja de Ano Novo 2027.' });
    }

    const customerName = String(body.customerName || '').trim().slice(0, 140);
    const customerPhone = String(body.customerPhone || '').trim().slice(0, 40);
    const phoneDigits = customerPhone.replace(/\D/g, '');

    if (customerName.length < 3) {
      return res.status(400).json({ error: 'Informe seu nome completo (mínimo 3 letras).' });
    }
    if (phoneDigits.length < 10) {
      return res.status(400).json({ error: 'Informe um WhatsApp válido com DDD.' });
    }

    const rawFramePhotos = Array.isArray(body.quadroPhotos) ? body.quadroPhotos : [];
    const rawRevealedPhotos = Array.isArray(body.polaroidPhotos) ? body.polaroidPhotos : [];

    // Strict per-product photo requirements
    if (product.includesFrame && rawFramePhotos.length !== 1) {
      return res.status(400).json({ error: 'Este produto exige exatamente 1 foto para o quadro.' });
    }
    if (!product.includesFrame && rawFramePhotos.length > 0) {
      return res.status(400).json({ error: 'Este produto não inclui quadro com moldura.' });
    }
    if (product.includesRevealed && rawRevealedPhotos.length < LOJA_REVEALED_INCLUDED) {
      return res.status(400).json({
        error: `Adicione pelo menos ${LOJA_REVEALED_INCLUDED} fotos para revelar.`,
      });
    }
    if (product.includesRevealed && rawRevealedPhotos.length > LOJA_REVEALED_MAX_PHOTOS) {
      return res.status(400).json({
        error: `Limite máximo de ${LOJA_REVEALED_MAX_PHOTOS} fotos para revelar por pedido.`,
      });
    }
    if (!product.includesRevealed && rawRevealedPhotos.length > 0) {
      return res.status(400).json({ error: 'Este produto inclui apenas o quadro com 1 foto.' });
    }

    // Validate image payloads
    for (let i = 0; i < rawFramePhotos.length; i++) {
      if (!isSafeOrderPhotoDataUrl(rawFramePhotos[i]?.dataUrl)) {
        return res.status(400).json({ error: 'A foto do quadro está inválida ou muito grande. Use JPG ou PNG.' });
      }
    }
    for (let i = 0; i < rawRevealedPhotos.length; i++) {
      if (!isSafeOrderPhotoDataUrl(rawRevealedPhotos[i]?.dataUrl)) {
        return res.status(400).json({
          error: `A foto ${i + 1} para revelar está inválida ou muito grande. Use JPG ou PNG.`,
        });
      }
    }

    // Authoritative SERVER-SIDE pricing (never trusts client totalAmount or paymentStatus)
    const hasQuadro = product.includesFrame;
    const hasPolaroid = product.includesRevealed;
    const polaroidCount = hasPolaroid ? rawRevealedPhotos.length : 0;
    const quadroCount = hasQuadro ? 1 : 0;
    const extraPhotoCount = hasPolaroid ? Math.max(0, polaroidCount - LOJA_REVEALED_INCLUDED) : 0;
    const polaroidTotal = hasPolaroid
      ? LOJA_REVEALED_BASE_PRICE + extraPhotoCount * LOJA_REVEALED_EXTRA_PRICE
      : 0;
    const quadroTotal = hasQuadro ? LOJA_FRAME_UNIT_PRICE : 0;
    const serverTotalAmount = polaroidTotal + quadroTotal;

    const now = new Date().toISOString();
    const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
    const orderId = `an27_${Date.now()}_${rand.toLowerCase()}`;
    const orderCode = `AN27-${String(Date.now()).slice(-4)}${rand.slice(0, 2)}`;

    const polaroidPhotoIds: string[] = [];
    const quadroPhotoIds: string[] = [];
    const photoDocs: any[] = [];

    if (hasPolaroid) {
      rawRevealedPhotos.forEach((p: any, idx: number) => {
        const photoId = `${orderId}_polaroid_${idx + 1}`;
        const isExtra = idx >= LOJA_REVEALED_INCLUDED;
        const fallbackName = `${isExtra ? 'Revelada_Extra' : 'Revelada_Inclusa'}__Upload__foto_${idx + 1}.jpg`;
        photoDocs.push({
          id: photoId,
          orderId,
          productType: 'polaroid',
          index: idx,
          filename: sanitizeOrderFilename(p.filename, fallbackName),
          dataUrl: String(p.dataUrl).trim(),
          createdAt: now,
        });
        polaroidPhotoIds.push(photoId);
      });
    }

    if (hasQuadro) {
      const p = rawFramePhotos[0];
      const photoId = `${orderId}_quadro_1`;
      photoDocs.push({
        id: photoId,
        orderId,
        productType: 'quadro',
        index: 0,
        filename: sanitizeOrderFilename(p.filename, 'Quadro_A4_Moldura_Branca__Upload__foto_quadro.jpg'),
        dataUrl: String(p.dataUrl).trim(),
        createdAt: now,
      });
      quadroPhotoIds.push(photoId);
    }

    const deliveryNote = (() => {
      if (productSlug === 'combo_quadro_5_fotos') {
        return extraPhotoCount > 0
          ? `Ano Novo 2027 · Quadro + ${polaroidCount} fotos reveladas (${extraPhotoCount} extra${extraPhotoCount > 1 ? 's' : ''})`
          : 'Ano Novo 2027 · Quadro + 5 fotos reveladas';
      }
      if (productSlug === 'fotos_5_reveladas') {
        return extraPhotoCount > 0
          ? `Ano Novo 2027 · ${polaroidCount} fotos reveladas (5 + ${extraPhotoCount} extra${extraPhotoCount > 1 ? 's' : ''})`
          : 'Ano Novo 2027 · 5 fotos reveladas';
      }
      return 'Ano Novo 2027 · Quadro com moldura (papel cartão branco · 1 foto)';
    })().slice(0, 200);

    const orderRecord = {
      id: orderId,
      orderCode,
      customerName,
      customerPhone,
      storeCampaign: 'ano_novo_2027' as const,
      productSlug,
      productName: product.name,
      hasPolaroid,
      polaroidCount,
      polaroidPhotoIds,
      extraPhotoCount,
      hasQuadro,
      quadroCount,
      quadroPhotoIds,
      framePhotoIndex: hasQuadro ? 0 : undefined,
      isRecommendedCombo: productSlug === 'combo_quadro_5_fotos',
      totalAmount: serverTotalAmount,
      paymentStatus: 'pending' as const,
      paidAmount: 0,
      paidConfirmedAt: null,
      confirmedByAdminUid: null,
      confirmedByAdminName: null,
      orderStatus: 'anotado' as const,
      pixKey: LOJA_PIX_KEY_CANONICAL,
      deliveryNote,
      createdAt: now,
      updatedAt: now,
    };

    // Strip undefined fields for clean JSON / Firestore storage
    const cleanOrderRecord = Object.fromEntries(
      Object.entries(orderRecord).filter(([, v]) => v !== undefined)
    );

    await localStore.withLock((db) => {
      if (!db.loja_fire_order_photos) db.loja_fire_order_photos = {};
      if (!db.loja_fire_orders) db.loja_fire_orders = {};
      for (const photo of photoDocs) {
        db.loja_fire_order_photos[photo.id] = photo;
      }
      db.loja_fire_orders[orderId] = cleanOrderRecord;
    });

    // Best-effort mirror to Firestore (never blocks order creation if Firestore is offline/quota-limited)
    try {
      const fbDb = getServerFirestore();
      await Promise.all(
        photoDocs.map((photo) =>
          withTimeoutPromise(fbSetDoc(fbDoc(fbDb, 'loja_fire_order_photos', photo.id), photo), 6000).catch(() => {})
        )
      );
      await withTimeoutPromise(
        fbSetDoc(fbDoc(fbDb, 'loja_fire_orders', orderId), cleanOrderRecord),
        6000
      );
    } catch {}

    localStore.broadcastChange(['loja_fire_orders', 'loja_fire_order_photos']);
    return res.status(201).json({ order: cleanOrderRecord });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao registrar pedido.' });
  }
});

async function loadLojaOrderForAdmin(orderId: string): Promise<any | null> {
  const snap = localStore.readSnapshot();
  const local = snap.loja_fire_orders?.[orderId];
  if (local) return local;
  try {
    const fbDb = getServerFirestore();
    const docSnap = await withTimeoutPromise(fbGetDoc(fbDoc(fbDb, 'loja_fire_orders', orderId)), 5000);
    if (docSnap.exists()) {
      return { ...docSnap.data(), id: docSnap.data()?.id || orderId };
    }
  } catch {}
  return null;
}

app.post('/api/loja-fire/orders/:id/confirm-payment', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsAdmin(session)) {
    return res.status(403).json({
      error: 'Somente o administrador autorizado pode confirmar pagamentos da loja.',
    });
  }
  const orderId = String(req.params.id || '').trim();
  if (!orderId || !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
    return res.status(400).json({ error: 'Código de pedido inválido.' });
  }

  try {
    const seedExisting = await loadLojaOrderForAdmin(orderId);
    if (!seedExisting) {
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }
    const now = new Date().toISOString();
    const result = await localStore.withLock((db) => {
      if (!db.loja_fire_orders) db.loja_fire_orders = {};
      const existing = db.loja_fire_orders[orderId] || seedExisting;
      const lockedTotal = Number(existing.totalAmount) || 0;
      const updated = {
        ...existing,
        id: existing.id || orderId,
        paymentStatus: 'paid',
        paidAmount: lockedTotal,
        paidConfirmedAt: now,
        confirmedByAdminUid: String(session.uid).slice(0, 128),
        confirmedByAdminName: String(session.name || session.email || 'Administrador').slice(0, 120),
        updatedAt: now,
      };
      db.loja_fire_orders[orderId] = updated;
      return updated;
    });

    try {
      const fbDb = getServerFirestore();
      await withTimeoutPromise(fbSetDoc(fbDoc(fbDb, 'loja_fire_orders', orderId), result, { merge: true }), 6000);
    } catch {}

    localStore.broadcastChange('loja_fire_orders');
    return res.json({ order: result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao confirmar pagamento.' });
  }
});

app.post('/api/loja-fire/orders/:id/revert-payment', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsAdmin(session)) {
    return res.status(403).json({
      error: 'Somente o administrador autorizado pode desfazer a confirmação de pagamento.',
    });
  }
  const orderId = String(req.params.id || '').trim();
  if (!orderId || !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
    return res.status(400).json({ error: 'Código de pedido inválido.' });
  }

  try {
    const seedExisting = await loadLojaOrderForAdmin(orderId);
    if (!seedExisting) {
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }
    const now = new Date().toISOString();
    const result = await localStore.withLock((db) => {
      if (!db.loja_fire_orders) db.loja_fire_orders = {};
      const existing = db.loja_fire_orders[orderId] || seedExisting;
      const updated = {
        ...existing,
        id: existing.id || orderId,
        paymentStatus: 'pending',
        paidAmount: 0,
        paidConfirmedAt: null,
        confirmedByAdminUid: null,
        confirmedByAdminName: null,
        updatedAt: now,
      };
      db.loja_fire_orders[orderId] = updated;
      return updated;
    });

    try {
      const fbDb = getServerFirestore();
      await withTimeoutPromise(fbSetDoc(fbDoc(fbDb, 'loja_fire_orders', orderId), result, { merge: true }), 6000);
    } catch {}

    localStore.broadcastChange('loja_fire_orders');
    return res.json({ order: result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao desfazer pagamento.' });
  }
});

app.post('/api/loja-fire/orders/:id/status', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsAdmin(session)) {
    return res.status(403).json({ error: 'Apenas administradores podem atualizar o status do pedido.' });
  }
  const orderId = String(req.params.id || '').trim();
  const nextStatus = String(req.body?.orderStatus || '').trim();
  if (!['anotado', 'encomendado', 'entregue'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Status de pedido inválido.' });
  }

  try {
    const seedExisting = await loadLojaOrderForAdmin(orderId);
    if (!seedExisting) {
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }
    const now = new Date().toISOString();
    const result = await localStore.withLock((db) => {
      if (!db.loja_fire_orders) db.loja_fire_orders = {};
      const existing = db.loja_fire_orders[orderId] || seedExisting;
      const updated = {
        ...existing,
        id: existing.id || orderId,
        orderStatus: nextStatus,
        updatedAt: now,
      };
      db.loja_fire_orders[orderId] = updated;
      return updated;
    });

    try {
      const fbDb = getServerFirestore();
      await withTimeoutPromise(fbSetDoc(fbDoc(fbDb, 'loja_fire_orders', orderId), result, { merge: true }), 6000);
    } catch {}

    localStore.broadcastChange('loja_fire_orders');
    return res.json({ order: result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao atualizar status.' });
  }
});

app.delete('/api/loja-fire/orders/:id', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsAdmin(session)) {
    return res.status(403).json({ error: 'Apenas administradores podem excluir pedidos.' });
  }
  const orderId = String(req.params.id || '').trim();
  if (!orderId || !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
    return res.status(400).json({ error: 'Código de pedido inválido.' });
  }

  try {
    let photoIds: string[] = [];
    await localStore.withLock((db) => {
      const existing = db.loja_fire_orders?.[orderId];
      if (existing) {
        photoIds = [
          ...(Array.isArray(existing.polaroidPhotoIds) ? existing.polaroidPhotoIds : []),
          ...(Array.isArray(existing.quadroPhotoIds) ? existing.quadroPhotoIds : []),
        ];
        delete db.loja_fire_orders[orderId];
      }
      if (db.loja_fire_order_photos) {
        for (const pid of photoIds) {
          delete db.loja_fire_order_photos[pid];
        }
      }
    });

    try {
      const fbDb = getServerFirestore();
      await Promise.all(
        photoIds.map((pid) =>
          withTimeoutPromise(fbDeleteDoc(fbDoc(fbDb, 'loja_fire_order_photos', pid)), 5000).catch(() => {})
        )
      );
      await withTimeoutPromise(fbDeleteDoc(fbDoc(fbDb, 'loja_fire_orders', orderId)), 5000).catch(() => {});
    } catch {}

    localStore.broadcastChange(['loja_fire_orders', 'loja_fire_order_photos']);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao excluir pedido.' });
  }
});

// ==========================================
// ATOMIC ATTENDANCE TRANSACTIONS & ROSTER
// ==========================================
app.post('/api/attendance/seed', requireAuth, async (req, res) => {
  try {
    await localStore.seedAttendanceRoster(Boolean(req.body?.forceRestore));
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao inicializar lista de chamada.' });
  }
});

app.post('/api/attendance/claim', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  const { callBase } = req.body || {};
  const operator = { uid: session.uid, name: session.name, email: session.email };
  if (!callBase?.id) {
    return res.status(400).json({ error: 'Dados inválidos para assumir chamada.' });
  }
  const now = new Date().toISOString();

  try {
    const result = await localStore.withLock((db) => {
      const existing = db.attendance_calls[callBase.id] || null;
      if (existing?.activeOperatorUid && existing.activeOperatorUid !== operator.uid) {
        return {
          error: `ATTENDANCE_LOCKED:${existing.activeOperatorName || 'Outro membro'}`,
          status: 409,
        };
      }

      const nextPayload = {
        ...(existing || callBase),
        id: callBase.id,
        activeOperatorUid: operator.uid,
        activeOperatorName: operator.name,
        activeOperatorEmail: operator.email || '',
        activeOperatorStartedAt:
          existing?.activeOperatorUid === operator.uid && existing.activeOperatorStartedAt
            ? existing.activeOperatorStartedAt
            : now,
        callStatus: 'em_andamento',
        updatedByUid: operator.uid,
        updatedByName: operator.name,
        updatedAt: now,
        createdAt: existing?.createdAt || callBase.createdAt || now,
        createdByUid: existing?.createdByUid || callBase.createdByUid || operator.uid,
        createdByName: existing?.createdByName || callBase.createdByName || operator.name,
      };
      db.attendance_calls[callBase.id] = nextPayload;
      return { call: nextPayload, status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange('attendance_calls');
    return res.json({ call: result.call });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao assumir chamada.' });
  }
});

app.post('/api/attendance/release', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  const { callId, markFinished } = req.body || {};
  const operator = { uid: session.uid, name: session.name, email: session.email };
  if (!callId) {
    return res.status(400).json({ error: 'Dados inválidos.' });
  }
  const now = new Date().toISOString();

  try {
    const result = await localStore.withLock((db) => {
      const existing = db.attendance_calls[callId];
      if (!existing) return { call: null, status: 200 };

      if (existing.activeOperatorUid && existing.activeOperatorUid !== operator.uid) {
        return {
          error: `ATTENDANCE_LOCKED:${existing.activeOperatorName || 'Outro membro'}`,
          status: 409,
        };
      }

      const nextPayload = {
        ...existing,
        id: callId,
        activeOperatorUid: null,
        activeOperatorName: null,
        activeOperatorEmail: null,
        activeOperatorStartedAt: null,
        callStatus: markFinished ? 'finalizada' : 'aberta',
        updatedByUid: operator.uid,
        updatedByName: operator.name,
        updatedAt: now,
      };
      db.attendance_calls[callId] = nextPayload;
      return { call: nextPayload, status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange('attendance_calls');
    return res.json({ call: result.call });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao liberar chamada.' });
  }
});

app.post('/api/attendance/save', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  const { call, options } = req.body || {};
  const operator = { uid: session.uid, name: session.name, email: session.email };
  if (!call?.id) {
    return res.status(400).json({ error: 'Dados inválidos ao salvar chamada.' });
  }
  const now = new Date().toISOString();

  try {
    const result = await localStore.withLock((db) => {
      const existing = db.attendance_calls[call.id] || null;
      if (existing?.activeOperatorUid && existing.activeOperatorUid !== operator.uid) {
        return {
          error: `ATTENDANCE_LOCKED:${existing.activeOperatorName || 'Outro membro'}`,
          status: 409,
        };
      }

      const shouldClaim =
        options?.autoClaimIfFree !== false &&
        (!existing || !existing.activeOperatorUid || existing.activeOperatorUid === operator.uid);

      const payload = {
        ...call,
        activeOperatorUid:
          call.activeOperatorUid !== undefined
            ? call.activeOperatorUid
            : shouldClaim
            ? operator.uid
            : existing?.activeOperatorUid ?? null,
        activeOperatorName:
          call.activeOperatorName !== undefined
            ? call.activeOperatorName
            : shouldClaim
            ? operator.name
            : existing?.activeOperatorName ?? null,
        activeOperatorEmail:
          call.activeOperatorEmail !== undefined
            ? call.activeOperatorEmail
            : shouldClaim
            ? operator.email || ''
            : existing?.activeOperatorEmail ?? null,
        activeOperatorStartedAt:
          call.activeOperatorStartedAt !== undefined
            ? call.activeOperatorStartedAt
            : shouldClaim
            ? existing?.activeOperatorStartedAt || now
            : existing?.activeOperatorStartedAt ?? null,
        callStatus:
          call.callStatus ||
          (shouldClaim ? 'em_andamento' : existing?.callStatus || 'aberta'),
        updatedByUid: operator.uid,
        updatedByName: operator.name,
        updatedAt: now,
        createdAt: existing?.createdAt || call.createdAt || now,
        createdByUid: existing?.createdByUid || call.createdByUid || operator.uid,
        createdByName: existing?.createdByName || call.createdByName || operator.name,
      };
      db.attendance_calls[call.id] = payload;
      return { call: payload, status: 200 };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    localStore.broadcastChange('attendance_calls');
    return res.json({ call: result.call });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao salvar chamada.' });
  }
});

app.post('/api/attendance/qr-checkin', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  const { callBase, member, department } = req.body || {};
  const operator = { uid: session.uid, name: session.name, email: session.email };
  if (!callBase?.id || !member?.id) {
    return res.status(400).json({ error: 'Dados inválidos no check-in QR.' });
  }
  const now = new Date().toISOString();

  try {
    const result = await localStore.withLock((db) => {
      const existing = db.attendance_calls[callBase.id] || null;
      if (existing?.activeOperatorUid && existing.activeOperatorUid !== operator.uid) {
        return {
          error: `ATTENDANCE_LOCKED:${existing.activeOperatorName || 'Outro membro'}`,
          status: 409,
        };
      }

      const baseRecords = existing?.records || callBase.records || {};
      const existingEntry = baseRecords[member.id];
      if (existingEntry?.status === 'presente') {
        return {
          outcome: 'already_present' as const,
          call: existing || callBase,
          entry: existingEntry,
          status: 200,
        };
      }

      const entry = {
        memberId: member.id,
        memberName: member.name,
        departmentId: member.departmentId,
        departmentName: department?.name || existingEntry?.departmentName || 'Geral',
        status: 'presente',
        markedByUid: operator.uid,
        markedByName: operator.name,
        markedAt: now,
      };

      const baseIncluded = existing?.includedMemberIds || callBase.includedMemberIds || [];
      const nextIncluded = baseIncluded.includes(member.id)
        ? baseIncluded
        : [...baseIncluded, member.id];

      const nextCall = {
        ...(existing || callBase),
        id: callBase.id,
        includedMemberIds: nextIncluded,
        records: {
          ...baseRecords,
          [member.id]: entry,
        },
        activeOperatorUid: operator.uid,
        activeOperatorName: operator.name,
        activeOperatorEmail: operator.email || '',
        activeOperatorStartedAt:
          existing?.activeOperatorUid === operator.uid && existing.activeOperatorStartedAt
            ? existing.activeOperatorStartedAt
            : now,
        callStatus: 'em_andamento',
        updatedByUid: operator.uid,
        updatedByName: operator.name,
        updatedAt: now,
        createdAt: existing?.createdAt || callBase.createdAt || now,
        createdByUid: existing?.createdByUid || callBase.createdByUid || operator.uid,
        createdByName: existing?.createdByName || callBase.createdByName || operator.name,
      };

      db.attendance_calls[callBase.id] = nextCall;
      return {
        outcome: 'checked_in_now' as const,
        call: nextCall,
        entry,
        status: 200,
      };
    });

    if ('error' in result) {
      return res.status(result.status).json({ error: result.error });
    }
    if (result.outcome === 'checked_in_now') {
      localStore.broadcastChange('attendance_calls');
    }
    return res.json({
      outcome: result.outcome,
      call: result.call,
      entry: result.entry,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao confirmar presença via QR.' });
  }
});

// ==========================================
// GOOGLE DRIVE OAUTH, RESUMABLE UPLOAD & RANGE STREAMING
// ==========================================
// Identity comes STRICTLY from the server-signed HttpOnly session cookie (x-ptb-uid / x-ptb-email are NEVER trusted).
function isCallerSuperAdmin(req: express.Request): { ok: boolean; uid: string; email: string } {
  const user = getAuthenticatedUser(req);
  if (!user) return { ok: false, uid: '', email: '' };
  return { ok: userIsSuperAdmin(user), uid: user.uid, email: user.email };
}

function isCallerTeamMember(req: express.Request): { ok: boolean; uid: string; email: string } {
  const user = getAuthenticatedUser(req);
  if (!user) return { ok: false, uid: '', email: '' };
  return { ok: true, uid: user.uid, email: user.email };
}

async function verifyCallerAuth(
  req: express.Request,
  requireSuperAdmin: boolean
): Promise<{ ok: boolean; uid: string; email: string }> {
  return requireSuperAdmin ? isCallerSuperAdmin(req) : isCallerTeamMember(req);
}

function encodeInlineOrAttach(filename: string, inline: boolean): string {
  const fallback = filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_') || 'arquivo';
  return `${inline ? 'inline' : 'attachment'}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(
    filename
  )}`;
}

async function streamRemoteFirebaseUrl(
  targetUrl: string,
  req: express.Request,
  res: express.Response,
  options: { inline: boolean; filename: string; mimeType?: string }
) {
  if (!isAllowedLegacyFirebaseUrl(targetUrl)) {
    return res.status(400).json({ error: 'URL de origem não permitida.' });
  }
  const rangeHeader = req.headers.range;
  const controller = new AbortController();
  res.on('close', () => {
    try {
      controller.abort();
    } catch {}
  });

  const upstreamRes = await fetch(targetUrl, {
    headers: rangeHeader ? { Range: String(rangeHeader) } : {},
    signal: controller.signal,
  });

  if (!upstreamRes.ok && upstreamRes.status !== 206) {
    return res.status(upstreamRes.status).json({
      error: `Falha ao ler origem legada (${upstreamRes.status}).`,
    });
  }

  const contentType =
    upstreamRes.headers.get('content-type') || options.mimeType || 'application/octet-stream';
  const contentLength = upstreamRes.headers.get('content-length');
  const contentRange = upstreamRes.headers.get('content-range');
  const acceptRanges = upstreamRes.headers.get('accept-ranges') || 'bytes';

  res.status(upstreamRes.status);
  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', acceptRanges);
  if (contentLength) res.setHeader('Content-Length', contentLength);
  if (contentRange) res.setHeader('Content-Range', contentRange);
  res.setHeader('Content-Disposition', encodeInlineOrAttach(options.filename, options.inline));

  if (!upstreamRes.body) {
    res.end();
    return;
  }
  const { Readable } = await import('stream');
  Readable.fromWeb(upstreamRes.body as any).pipe(res);
}

app.get('/api/drive/status', requireAuth, async (req, res) => {
  try {
    const status = await getPublicDriveStatus(req);
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao consultar status do Google Drive.' });
  }
});

app.get('/api/drive/oauth/url', requireAuth, (req, res) => {
  const caller = isCallerSuperAdmin(req);
  if (!caller.ok) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode conectar a conta do Google Drive.',
    });
  }
  try {
    const data = buildDriveOAuthUrl(req, { uid: caller.uid, email: caller.email });
    res.json(data);
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Falha ao gerar URL OAuth do Google Drive.' });
  }
});

function resolveAppOriginForPostMessage(req: express.Request): string {
  try {
    return new URL(getAppBaseUrl(req)).origin;
  } catch {
    return '';
  }
}

const driveOAuthCallbackHandler: express.RequestHandler = async (req, res) => {
  const appOrigin = resolveAppOriginForPostMessage(req);
  const safeOriginJson = JSON.stringify(appOrigin).replace(/</g, '\\u003c');

  try {
    const status = await handleDriveOAuthCallback(req);
    const safePayload = JSON.stringify({
      type: 'DRIVE_OAUTH_SUCCESS',
      accountEmail: status.accountEmail,
      accountName: status.accountName,
      folderId: status.folderId,
      folderName: status.folderName,
    }).replace(/</g, '\\u003c');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html lang="pt-BR">
  <head><meta charset="utf-8"><title>Google Drive Conectado</title></head>
  <body style="font-family:system-ui,sans-serif;background:#0a0a0a;color:#f5f5f5;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <div style="text-align:center;padding:24px;max-width:420px;">
      <h2 style="margin:0 0 8px;color:#fbbf24;">Google Drive conectado com sucesso</h2>
      <p style="font-size:14px;color:#a3a3a3;margin:0 0 16px;">Pasta configurada: <strong>PT-B Mídia</strong>. Esta janela fechará automaticamente.</p>
      <script>
        try {
          var targetOrigin = ${safeOriginJson};
          if (window.opener && targetOrigin) {
            window.opener.postMessage(${safePayload}, targetOrigin);
            setTimeout(function() { window.close(); }, 350);
          } else {
            window.location.href = '/';
          }
        } catch (e) {}
      </script>
    </div>
  </body>
</html>`);
  } catch (err: any) {
    const safeError = JSON.stringify({
      type: 'DRIVE_OAUTH_ERROR',
      error: err?.message || 'Falha na conexão com Google Drive.',
    }).replace(/</g, '\\u003c');

    res.status(400).setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html lang="pt-BR">
  <head><meta charset="utf-8"><title>Erro na conexão Google Drive</title></head>
  <body style="font-family:system-ui,sans-serif;background:#0a0a0a;color:#f5f5f5;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;">
    <div style="text-align:center;padding:24px;max-width:460px;">
      <h2 style="margin:0 0 8px;color:#f87171;">Não foi possível conectar o Google Drive</h2>
      <p style="font-size:13px;color:#d4d4d4;margin:0 0 16px;">${String(err?.message || 'Erro desconhecido').replace(/[<>&"]/g, '')}</p>
      <script>
        try {
          var targetOrigin = ${safeOriginJson};
          if (window.opener && targetOrigin) {
            window.opener.postMessage(${safeError}, targetOrigin);
          }
        } catch (e) {}
      </script>
    </div>
  </body>
</html>`);
  }
};

app.get(['/api/drive/oauth/callback', '/api/drive/oauth/callback/'], driveOAuthCallbackHandler);

app.post('/api/drive/disconnect', async (req, res) => {
  const caller = isCallerSuperAdmin(req);
  if (!caller.ok) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode desconectar o Google Drive.',
    });
  }
  try {
    await clearDriveTokenRecord();
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao desconectar Google Drive.' });
  }
});

app.post('/api/drive/upload/session', async (req, res) => {
  const caller = await verifyCallerAuth(req, false);
  if (!caller.ok) {
    return res.status(401).json({ error: 'Autenticação necessária para iniciar upload no Drive.' });
  }
  const { name, mimeType, size, isThumbnail, ptbFileId, parentDriveFolderId, folderChain } =
    req.body || {};
  if (!name || typeof size !== 'number' || size < 0) {
    return res.status(400).json({ error: 'Parâmetros inválidos para sessão de upload no Drive.' });
  }
  try {
    const origin = req.headers.origin ? String(req.headers.origin) : undefined;
    const session = await createDriveResumableSession({
      name: String(name),
      mimeType: String(mimeType || 'application/octet-stream'),
      size,
      origin,
      isThumbnail: Boolean(isThumbnail),
      ptbFileId: ptbFileId ? String(ptbFileId) : undefined,
      parentDriveFolderId: parentDriveFolderId ? String(parentDriveFolderId) : undefined,
      folderChain: Array.isArray(folderChain) ? folderChain : undefined,
    });
    res.json(session);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao criar sessão resumível no Google Drive.' });
  }
});

// Garantir cadeia completa de pastas no Drive (PT-B Mídia -> ancestrais -> pasta)
app.post('/api/drive/folders/ensure-chain', async (req, res) => {
  const caller = await verifyCallerAuth(req, false);
  if (!caller.ok) {
    return res.status(401).json({ error: 'Autenticação necessária para espelhar pastas no Drive.' });
  }
  const chain = req.body?.chain;
  if (!Array.isArray(chain) || chain.length === 0) {
    return res.status(400).json({ error: 'Cadeia de pastas inválida.' });
  }
  if (!(await isDriveServerConnected())) {
    return res.status(409).json({
      connected: false,
      error: 'Google Drive ainda não está conectado.',
    });
  }
  try {
    const result = await ensureDriveFolderChain(chain);
    res.json({ connected: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao criar/espelhar pasta no Google Drive.' });
  }
});

app.post('/api/drive/folders/:id/rename', async (req, res) => {
  const caller = await verifyCallerAuth(req, false);
  if (!caller.ok) {
    return res.status(401).json({ error: 'Autenticação necessária para renomear pasta no Drive.' });
  }
  if (!(await isDriveServerConnected())) {
    return res.status(409).json({ connected: false, error: 'Google Drive ainda não está conectado.' });
  }
  const { name, driveFolderId, chain } = req.body || {};
  if (!name || typeof name !== 'string') {
    return res.status(400).json({ error: 'Nome da pasta inválido.' });
  }
  try {
    const result = await renameDriveFolderItem({
      siteFolderId: req.params.id,
      driveFolderId: driveFolderId || null,
      name,
      chain: Array.isArray(chain) ? chain : undefined,
    });
    res.json({ connected: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao renomear pasta no Google Drive.' });
  }
});

app.post('/api/drive/folders/:id/move', async (req, res) => {
  const caller = await verifyCallerAuth(req, false);
  if (!caller.ok) {
    return res.status(401).json({ error: 'Autenticação necessária para mover pasta no Drive.' });
  }
  if (!(await isDriveServerConnected())) {
    return res.status(409).json({ connected: false, error: 'Google Drive ainda não está conectado.' });
  }
  const { driveFolderId, name, inTrash, targetParentChain } = req.body || {};
  try {
    const result = await moveDriveFolderItem({
      siteFolderId: req.params.id,
      driveFolderId: driveFolderId || null,
      name: String(name || 'Pasta'),
      inTrash: Boolean(inTrash),
      targetParentChain: Array.isArray(targetParentChain) ? targetParentChain : [],
    });
    res.json({ connected: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao mover pasta no Google Drive.' });
  }
});

app.post('/api/drive/folders/:id/trash', async (req, res) => {
  const caller = await verifyCallerAuth(req, false);
  if (!caller.ok) {
    return res.status(401).json({ error: 'Autenticação necessária para atualizar lixeira no Drive.' });
  }
  if (!(await isDriveServerConnected())) {
    return res.status(409).json({ connected: false, error: 'Google Drive ainda não está conectado.' });
  }
  const { driveFolderId, trashed, childFolders, childFiles, restoreChain } = req.body || {};
  try {
    const result = await setDriveFolderTrashedState({
      siteFolderId: req.params.id,
      driveFolderId: driveFolderId || null,
      trashed: Boolean(trashed),
      childFolders: Array.isArray(childFolders) ? childFolders : [],
      childFiles: Array.isArray(childFiles) ? childFiles : [],
      restoreChain: Array.isArray(restoreChain) ? restoreChain : [],
    });
    res.json({ connected: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao atualizar lixeira da pasta no Drive.' });
  }
});

app.post('/api/drive/files/:id/sync', async (req, res) => {
  const caller = await verifyCallerAuth(req, false);
  if (!caller.ok) {
    return res.status(401).json({ error: 'Autenticação necessária para sincronizar arquivo no Drive.' });
  }
  if (!(await isDriveServerConnected())) {
    return res.status(409).json({ connected: false, error: 'Google Drive ainda não está conectado.' });
  }
  const { driveFileId, action, name, folderChain } = req.body || {};
  if (!['rename', 'move', 'trash', 'restore'].includes(String(action))) {
    return res.status(400).json({ error: 'Ação de sincronização inválida.' });
  }
  try {
    const result = await syncDriveFileMutation({
      siteFileId: req.params.id,
      driveFileId: driveFileId || null,
      action,
      name: name !== undefined ? String(name) : undefined,
      folderChain: Array.isArray(folderChain) ? folderChain : undefined,
    });
    res.json({ connected: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao sincronizar arquivo no Google Drive.' });
  }
});

app.post('/api/drive/organize/folders-batch', async (req, res) => {
  const caller = await verifyCallerAuth(req, true);
  if (!caller.ok) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode organizar pastas e arquivos no Google Drive.',
    });
  }
  if (!(await isDriveServerConnected())) {
    return res.status(409).json({ connected: false, error: 'Google Drive ainda não está conectado.' });
  }
  const { folders, knownDriveFolderIds } = req.body || {};
  if (!Array.isArray(folders)) {
    return res.status(400).json({ error: 'Lista de pastas inválida.' });
  }
  try {
    const result = await organizeDriveFoldersBatch({
      folders,
      knownDriveFolderIds:
        knownDriveFolderIds && typeof knownDriveFolderIds === 'object' ? knownDriveFolderIds : {},
    });
    res.json({ connected: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao organizar lote de pastas no Drive.' });
  }
});

app.post('/api/drive/organize/files-batch', async (req, res) => {
  const caller = await verifyCallerAuth(req, true);
  if (!caller.ok) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode organizar pastas e arquivos no Google Drive.',
    });
  }
  if (!(await isDriveServerConnected())) {
    return res.status(409).json({ connected: false, error: 'Google Drive ainda não está conectado.' });
  }
  const { files } = req.body || {};
  if (!Array.isArray(files)) {
    return res.status(400).json({ error: 'Lista de arquivos inválida.' });
  }
  try {
    const result = await organizeDriveFilesBatch({ files });
    res.json({ connected: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao organizar lote de arquivos no Drive.' });
  }
});

// Optional chunk proxy strictly for small chunks (<= 4 MB) if browser direct PUT to Google Drive hits CORS restrictions
app.put(
  '/api/drive/upload/chunk-proxy',
  express.raw({ type: '*/*', limit: '4mb' }),
  async (req, res) => {
    const caller = isCallerTeamMember(req);
    if (!caller.ok) {
      return res.status(401).json({ error: 'Autenticação necessária.' });
    }
    const sessionUri = String(req.headers['x-drive-session-uri'] || '').trim();
    const contentRange = String(req.headers['x-content-range'] || '').trim();
    const contentType = String(req.headers['x-upload-content-type'] || 'application/octet-stream');

    let parsedSession: URL;
    try {
      parsedSession = new URL(sessionUri);
    } catch {
      return res.status(400).json({ error: 'Session URI inválida.' });
    }
    if (
      parsedSession.protocol !== 'https:' ||
      parsedSession.hostname.toLowerCase() !== 'www.googleapis.com' ||
      !parsedSession.pathname.startsWith('/upload/drive/')
    ) {
      return res.status(400).json({ error: 'Destino de sessão não permitido.' });
    }

    const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
    try {
      const headers: Record<string, string> = {
        'Content-Type': contentType,
        'Content-Length': String(buffer.length),
      };
      if (contentRange) {
        headers['Content-Range'] = contentRange;
      }
      const upstream = await fetch(parsedSession.toString(), {
        method: 'PUT',
        headers,
        body: buffer,
      });
      const text = await upstream.text();
      res.status(upstream.status);
      const rangeHeader = upstream.headers.get('range');
      if (rangeHeader) res.setHeader('X-Drive-Range', rangeHeader);
      if (text) {
        try {
          return res.json(JSON.parse(text));
        } catch {
          return res.send(text);
        }
      }
      return res.end();
    } catch (err: any) {
      return res.status(502).json({ error: err?.message || 'Erro no envio de parte para o Drive.' });
    }
  }
);

app.get('/api/drive/files/:driveFileId/verify', async (req, res) => {
  const caller = isCallerTeamMember(req);
  if (!caller.ok) {
    return res.status(401).json({ error: 'Autenticação necessária.' });
  }
  try {
    const meta = await getDriveFileMetadata(req.params.driveFileId);
    res.json(meta);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Erro ao verificar arquivo no Drive.' });
  }
});

app.get('/api/drive/stream/:driveFileId', async (req, res) => {
  const { driveFileId } = req.params;
  if (!driveFileId) {
    return res.status(400).json({ error: 'driveFileId inválido.' });
  }
  const user = getAuthenticatedUser(req);
  if (!user && !isFilePubliclyAccessible({ driveFileId })) {
    return res.status(401).json({ error: 'Autenticação necessária para acessar este arquivo.' });
  }
  const inline = req.query.download !== '1';
  const filename = String(req.query.name || driveFileId);
  try {
    await streamDriveFileToResponse(driveFileId, req, res, { inline, filename });
  } catch (err: any) {
    if (!res.headersSent) {
      res.status(502).json({ error: err?.message || 'Erro ao transmitir do Google Drive.' });
    }
  }
});

app.get('/api/drive/proxy-legacy', async (req, res) => {
  const caller = isCallerSuperAdmin(req);
  if (!caller.ok) {
    return res.status(403).json({
      error: 'Apenas o Super Administrador pode ler arquivos legados para migração.',
    });
  }
  const targetUrl = String(req.query.url || '').trim();
  if (!isAllowedLegacyFirebaseUrl(targetUrl)) {
    return res.status(400).json({ error: 'URL de origem legada não permitida.' });
  }
  try {
    await streamRemoteFirebaseUrl(targetUrl, req, res, {
      inline: true,
      filename: 'legacy_asset',
    });
  } catch (err: any) {
    if (!res.headersSent) {
      res.status(502).json({ error: err?.message || 'Falha ao ler origem legada.' });
    }
  }
});

app.post('/api/church-downloads/:id/increment', async (req, res) => {
  const { id } = req.params;
  try {
    await localStore.withLock((db) => {
      const existing = db.church_downloads[id];
      if (existing) {
        existing.downloadCount = (existing.downloadCount || 0) + 1;
        db.church_downloads[id] = existing;
      }
    });
    localStore.broadcastChange('church_downloads');
    res.json({ success: true });
  } catch {
    res.json({ success: false });
  }
});

async function resolveFileDocForServing(id: string): Promise<any | null> {
  const snap = localStore.readSnapshot();
  if (snap.files[id]) {
    return snap.files[id];
  }
  try {
    const db = getServerFirestore();
    const docSnap = await fbGetDoc(fbDoc(db, 'files', id));
    if (docSnap.exists()) {
      return { id: docSnap.id, ...(docSnap.data() as any) };
    }
  } catch {}
  return null;
}

// Streaming + Range + Attachment Download endpoint (/api/download)
// Requires login; only files explicitly marked public / linked on the public church page can be read without login.
app.get('/api/download', async (req, res) => {
  const user = getAuthenticatedUser(req);
  const fileId = String(req.query.id || '').trim();
  const driveFileIdParam = String(req.query.driveFileId || '').trim();
  const fileUrl = String(req.query.url || '').trim();
  const customName = String(req.query.name || '').trim();
  const inline = req.query.inline === '1';

  try {
    if (driveFileIdParam) {
      if (!user && !isFilePubliclyAccessible({ driveFileId: driveFileIdParam })) {
        return res.status(401).json({ error: 'Autenticação necessária para acessar este arquivo.' });
      }
      return await streamDriveFileToResponse(driveFileIdParam, req, res, {
        inline,
        filename: customName || driveFileIdParam,
      });
    }

    if (fileId) {
      const docRecord = await resolveFileDocForServing(fileId);
      if (!user && !isFilePubliclyAccessible({ fileId, fileDoc: docRecord })) {
        return res.status(401).json({ error: 'Autenticação necessária para acessar este arquivo.' });
      }
      if (docRecord?.driveFileId) {
        return await streamDriveFileToResponse(docRecord.driveFileId, req, res, {
          inline,
          filename: customName || docRecord.name || fileId,
          mimeType: docRecord.driveMimeType || docRecord.mimeType,
        });
      }
    }

    if (fileUrl.includes('/api/files/') && fileUrl.includes('/download')) {
      const match = fileUrl.match(/\/api\/files\/([^/?]+)\/download/);
      if (match?.[1]) {
        const docRecord = await resolveFileDocForServing(match[1]);
        if (!user && !isFilePubliclyAccessible({ fileId: match[1], fileDoc: docRecord })) {
          return res.status(401).json({ error: 'Autenticação necessária para acessar este arquivo.' });
        }
        if (docRecord?.driveFileId) {
          return await streamDriveFileToResponse(docRecord.driveFileId, req, res, {
            inline,
            filename: customName || docRecord.name || match[1],
            mimeType: docRecord.driveMimeType || docRecord.mimeType,
          });
        }
      }
    }

    if (fileUrl.startsWith('/api/drive/stream/')) {
      const idPart = fileUrl.replace('/api/drive/stream/', '').split('?')[0];
      if (idPart) {
        if (!user && !isFilePubliclyAccessible({ driveFileId: idPart })) {
          return res.status(401).json({ error: 'Autenticação necessária para acessar este arquivo.' });
        }
        return await streamDriveFileToResponse(idPart, req, res, {
          inline,
          filename: customName || idPart,
        });
      }
    }

    if (fileUrl.startsWith('/uploads/')) {
      const uploadName = path.basename(fileUrl);
      if (!user && !isFilePubliclyAccessible({ uploadFilename: uploadName })) {
        return res.status(401).json({ error: 'Autenticação necessária para acessar este arquivo.' });
      }
      const diskPath = path.resolve(UPLOADS_DIR, uploadName);
      if (diskPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(diskPath)) {
        return streamDiskFileWithRange(diskPath, req, res, {
          inline,
          filename: customName || path.basename(diskPath),
        });
      }
    }

    if (!user) {
      return res.status(401).json({ error: 'Autenticação necessária para acessar este arquivo.' });
    }

    if (isAllowedLegacyFirebaseUrl(fileUrl)) {
      return await streamRemoteFirebaseUrl(fileUrl, req, res, {
        inline,
        filename: customName || 'arquivo_original',
      });
    }

    if (fileUrl && /^https?:\/\//i.test(fileUrl)) {
      return res.redirect(fileUrl);
    }

    return res.status(404).send('Arquivo não encontrado.');
  } catch (err: any) {
    if (!res.headersSent) {
      return res.status(502).json({ error: err?.message || 'Erro ao baixar arquivo.' });
    }
  }
});

// Unified File Download & Range Streaming endpoint (/api/files/:id/download)
app.get('/api/files/:id/download', async (req, res) => {
  const user = getAuthenticatedUser(req);
  const { id } = req.params;
  const customName = String(req.query.name || '').trim();
  const inline =
    req.query.download === '1'
      ? false
      : req.query.inline === '1' || Boolean(req.headers.range) || true;

  try {
    const fileDoc = await resolveFileDocForServing(id);
    if (!user && !isFilePubliclyAccessible({ fileId: id, fileDoc })) {
      return res.status(401).json({ error: 'Autenticação necessária para acessar este arquivo.' });
    }

    // 1. Se já migrado ou enviado ao Google Drive, faz streaming com Range direto do Drive
    if (fileDoc?.driveFileId) {
      return await streamDriveFileToResponse(fileDoc.driveFileId, req, res, {
        inline,
        filename: customName || fileDoc.name || id,
        mimeType: fileDoc.driveMimeType || fileDoc.mimeType,
      });
    }

    // 2. Enquanto não tiver driveFileId, serve pela origem antiga (/uploads ou Firebase Storage)
    const legacySource = String(fileDoc?.legacyUrl || fileDoc?.downloadUrl || '');
    if (legacySource.startsWith('/uploads/')) {
      const diskPath = path.resolve(UPLOADS_DIR, path.basename(legacySource));
      if (diskPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(diskPath)) {
        return streamDiskFileWithRange(diskPath, req, res, {
          inline,
          filename: customName || fileDoc?.name || path.basename(diskPath),
          mimeType: fileDoc?.mimeType,
        });
      }
    }

    if (isAllowedLegacyFirebaseUrl(legacySource)) {
      return await streamRemoteFirebaseUrl(legacySource, req, res, {
        inline,
        filename: customName || fileDoc?.name || id,
        mimeType: fileDoc?.mimeType,
      });
    }

    // Fallback scan inside UPLOADS_DIR by ID
    try {
      const files = fs.readdirSync(UPLOADS_DIR);
      const match = files.find((f) => f.includes(id) || (customName && f.endsWith(customName)));
      if (match) {
        const diskPath = path.resolve(UPLOADS_DIR, match);
        if (diskPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(diskPath)) {
          return streamDiskFileWithRange(diskPath, req, res, {
            inline,
            filename: customName || fileDoc?.name || match,
            mimeType: fileDoc?.mimeType,
          });
        }
      }
    } catch {}

    return res.status(404).json({ error: 'Arquivo não encontrado no servidor.' });
  } catch (err: any) {
    if (!res.headersSent) {
      return res.status(502).json({ error: err?.message || 'Erro ao servir arquivo.' });
    }
  }
});

// Atomic counter endpoint for CONFRA FIRE #SomosFire2026 photo booth clicks
app.post('/api/photo-event/hit', async (req, res) => {
  const action = req.body?.action;
  const design = req.body?.design;
  const localOnly = Boolean(req.body?.localOnly);
  const docId = 'confrafire_2026';

  if (action !== 'start' && action !== 'download') {
    return res.status(400).json({ error: 'Ação inválida.' });
  }

  try {
    const now = new Date().toISOString();
    const updated = await localStore.withLock((db) => {
      const existing = db.confra_photo_events[docId] || {
        id: docId,
        eventName: 'CONFRA FIRE · #SomosFire2026',
        hashtag: '#SomosFire2026',
        status: 'aberto',
        startClicks: 0,
        downloadClicks: 0,
        design1Downloads: 0,
        design2Downloads: 0,
        updatedAt: now,
      };
      const next = {
        ...existing,
        id: docId,
        startClicks:
          action === 'start'
            ? (Number(existing.startClicks) || 0) + 1
            : Number(existing.startClicks) || 0,
        downloadClicks:
          action === 'download'
            ? (Number(existing.downloadClicks) || 0) + 1
            : Number(existing.downloadClicks) || 0,
        design1Downloads:
          action === 'download' && design === 'design1'
            ? (Number(existing.design1Downloads) || 0) + 1
            : Number(existing.design1Downloads) || 0,
        design2Downloads:
          action === 'download' && design === 'design2'
            ? (Number(existing.design2Downloads) || 0) + 1
            : Number(existing.design2Downloads) || 0,
        localOnly,
        updatedAt: now,
      };
      db.confra_photo_events[docId] = next;
      return next;
    });

    localStore.broadcastChange('confra_photo_events');
    return res.json({ item: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao registrar métrica.' });
  }
});

// ==========================================
// PUBLIC GOOGLE DRIVE GALLERY PROXY (ZERO QUOTA)
// Visitors view & download natively inside our site without opening Google Drive.
// ==========================================
app.get('/api/gallery/drive/list/:folderId', async (req, res) => {
  const folderId = String(req.params.folderId || '').trim();
  const forceRefresh = req.query.refresh === '1';
  try {
    const result = await listPublicDriveFolder(folderId, { forceRefresh });
    res.setHeader('Cache-Control', forceRefresh ? 'no-store' : 'public, max-age=120');
    return res.json({
      folderId,
      items: result.items,
      count: result.items.length,
      source: result.source,
      cached: result.cached,
    });
  } catch (err: any) {
    const status = Number(err?.statusCode) || 502;
    return res.status(status).json({
      error: err?.message || 'Não foi possível ler os arquivos desta pasta do Google Drive.',
    });
  }
});

app.get('/api/gallery/drive/thumb/:fileId', async (req, res) => {
  const fileId = String(req.params.fileId || '').trim();
  try {
    await streamPublicDriveThumbnail(fileId, res);
  } catch {
    if (!res.headersSent) res.status(502).end();
  }
});

app.get('/api/gallery/drive/media/:fileId', async (req, res) => {
  const fileId = String(req.params.fileId || '').trim();
  const download = req.query.download === '1';
  const filename = typeof req.query.name === 'string' ? req.query.name : undefined;
  try {
    await streamPublicDriveMedia(fileId, req, res, { download, filename });
  } catch (err: any) {
    if (!res.headersSent) {
      return res.status(502).json({
        error: err?.message || 'Não foi possível carregar o arquivo do Google Drive.',
      });
    }
  }
});

// ==========================================
// PUBLIC READ-ONLY MEDIA SCHEDULE ENDPOINT
// Exposes ONLY { date, eventName, time, arriveTime, items: [{ role, name }] }.
// Strictly excludes private tasks (isPrivate), notes, emails, phones, UIDs, descriptions, checklists, and internal metadata.
// ==========================================
const PUBLIC_ROLE_LABELS: Record<string, string> = {
  transmissao: 'Transmissão',
  som: 'Som',
  projecao: 'Projeção',
  fotografia: 'Fotografia',
  video: 'Vídeo',
  design_redes: 'Design & Redes',
  iluminacao: 'Iluminação',
  outro: 'Apoio',
};

function computeArriveTime(timeStr: string): string {
  const m = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '';
  const hours = Number(m[1]);
  const mins = Number(m[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(mins) || hours > 23 || mins > 59) return '';
  const total = (hours * 60 + mins - 45 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function defaultServiceNameForDate(dateStr: string): string {
  const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return 'Escala de Mídia';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const dow = d.getDay();
  if (dow === 0) return 'Culto de Celebração';
  if (dow === 3) return 'Culto de Ensino';
  if (dow === 6) return 'Culto de Jovens';
  return 'Escala de Mídia';
}

app.get('/api/public/schedule', async (req, res) => {
  try {
    let rawTasks: Record<string, any>[] = [];
    let rawEvents: Record<string, any>[] = [];
    let rawNotes: Record<string, any>[] = [];

    try {
      const db = getServerFirestore();
      const [tasksSnap, eventsSnap, notesSnap] = await Promise.all([
        withTimeoutPromise(fbGetDocs(fbCollection(db, 'team_tasks')), 6000),
        withTimeoutPromise(fbGetDocs(fbCollection(db, 'events')), 6000),
        withTimeoutPromise(fbGetDocs(fbCollection(db, 'team_notes')), 6000),
      ]);
      rawTasks = tasksSnap.docs.map((d) => d.data() || {});
      rawEvents = eventsSnap.docs.map((d) => d.data() || {});
      rawNotes = notesSnap.docs.map((d) => d.data() || {});
    } catch {
      const snap = localStore.readSnapshot();
      rawTasks = Object.values(snap.team_tasks || {}) as Record<string, any>[];
      rawEvents = Object.values(snap.events || {}) as Record<string, any>[];
      rawNotes = Object.values(snap.team_notes || {}) as Record<string, any>[];
    }

    const eventNameById = new Map<string, { name: string; time: string }>();
    for (const ev of rawEvents) {
      if (!ev || typeof ev !== 'object') continue;
      const evId = typeof ev.id === 'string' ? ev.id : '';
      const evName = typeof ev.name === 'string' ? ev.name.trim() : '';
      const evTime = typeof ev.time === 'string' ? ev.time.trim() : '';
      if (evId && evName) {
        eventNameById.set(evId, { name: evName, time: evTime });
      }
    }

    const grouped = new Map<
      string,
      {
        date: string;
        eventName: string;
        time: string;
        arriveTime: string;
        items: { role: string; name: string }[];
      }
    >();

    for (const task of rawTasks) {
      if (!task || typeof task !== 'object') continue;
      // STRICT: never expose private tasks publicly
      if (task.isPrivate === true || task.isPrivate === 'true') continue;

      const date = typeof task.dueDate === 'string' ? task.dueDate.trim().slice(0, 10) : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;

      const personName =
        typeof task.assignedToName === 'string' ? task.assignedToName.trim().slice(0, 80) : '';
      if (!personName) continue;

      const linkedEvent =
        typeof task.eventId === 'string' ? eventNameById.get(task.eventId) : undefined;
      const eventNameRaw =
        (typeof task.eventName === 'string' ? task.eventName.trim() : '') ||
        linkedEvent?.name ||
        defaultServiceNameForDate(date);
      const eventName = eventNameRaw.slice(0, 120);

      const timeRaw =
        (typeof task.dueTime === 'string' ? task.dueTime.trim() : '') ||
        linkedEvent?.time ||
        '';
      const time = /^\d{1,2}:\d{2}$/.test(timeRaw)
        ? timeRaw.padStart(5, '0')
        : '';

      const catKey = typeof task.category === 'string' ? task.category.trim().toLowerCase() : 'outro';
      const role = PUBLIC_ROLE_LABELS[catKey] || (typeof task.title === 'string' && task.title.trim() ? task.title.trim().slice(0, 50) : 'Apoio');

      const key = `${date}|${eventName.toLowerCase()}|${time}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          date,
          eventName,
          time,
          arriveTime: time ? computeArriveTime(time) : '',
          items: [],
        });
      }

      const bucket = grouped.get(key)!;
      const alreadyExists = bucket.items.some(
        (it) => it.role.toLowerCase() === role.toLowerCase() && it.name.toLowerCase() === personName.toLowerCase()
      );
      if (!alreadyExists) {
        bucket.items.push({ role, name: personName });
      }
    }

    const roleOrder = Object.values(PUBLIC_ROLE_LABELS);
    const services = Array.from(grouped.values())
      .map((s) => ({
        date: s.date,
        eventName: s.eventName,
        time: s.time,
        arriveTime: s.arriveTime,
        items: s.items.sort((a, b) => {
          const ia = roleOrder.indexOf(a.role);
          const ib = roleOrder.indexOf(b.role);
          const oa = ia === -1 ? 99 : ia;
          const ob = ib === -1 ? 99 : ib;
          return oa !== ob ? oa - ob : a.role.localeCompare(b.role, 'pt-BR');
        }),
      }))
      .sort((a, b) => `${a.date} ${a.time || '99:99'}`.localeCompare(`${b.date} ${b.time || '99:99'}`));

    // STRICT: expose ONLY general (non-private) notes, with zero author/target metadata
    const notes = rawNotes
      .filter((n) => n && typeof n === 'object' && n.isPrivate !== true && n.isPrivate !== 'true')
      .map((n) => ({
        title: typeof n.title === 'string' ? n.title.trim().slice(0, 120) : '',
        content: typeof n.content === 'string' ? n.content.trim().slice(0, 1200) : '',
        category: typeof n.category === 'string' ? n.category.trim().slice(0, 40) : 'Alinhamento',
        isPinned: Boolean(n.isPinned),
        updatedAt: typeof n.updatedAt === 'string' ? n.updatedAt : (typeof n.createdAt === 'string' ? n.createdAt : ''),
      }))
      .filter((n) => n.title && n.content)
      .sort((a, b) => {
        const pinDiff = Number(b.isPinned) - Number(a.isPinned);
        if (pinDiff !== 0) return pinDiff;
        return String(b.updatedAt).localeCompare(String(a.updatedAt));
      })
      .slice(0, 30);

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      updatedAt: new Date().toISOString(),
      services,
      notes,
    });
  } catch {
    return res.status(500).json({ error: 'Não foi possível carregar a escala pública.' });
  }
});

// ==========================================
// PUBLIC MULTI-ALBUM GALLERY ENDPOINTS
// ==========================================
const GALLERY_SAFE_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const GALLERY_SAFE_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;

function sanitizeServerGalleryFolders(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Array<{ id: string; name: string; folderId: string; url: string; createdAt: string }> = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rawId = String((item as any).folderId || '').trim();
    if (!GALLERY_SAFE_DRIVE_ID_RE.test(rawId) || seen.has(rawId)) continue;
    seen.add(rawId);
    out.push({
      id: String((item as any).id || `drv_${rawId.slice(0, 12)}`).slice(0, 80),
      name: String((item as any).name || 'Pasta PTB Mídia').trim().slice(0, 80) || 'Pasta PTB Mídia',
      folderId: rawId,
      url: `https://drive.google.com/drive/folders/${encodeURIComponent(rawId)}?usp=sharing`,
      createdAt: String((item as any).createdAt || new Date().toISOString()),
    });
  }
  return out;
}

function sanitizeServerGalleryAlbums(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Array<{
    id: string;
    slug: string;
    title: string;
    subtitle: string;
    responsible?: string;
    ownerUid?: string | null;
    createdByUid?: string | null;
    eventDate?: string;
    themeColor?: 'default' | 'soft-yellow' | 'ano-novo-2027';
    isDefault?: boolean;
    createdAt: string;
    driveFolders: Array<{ id: string; name: string; folderId: string; url: string; createdAt: string }>;
  }> = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const slug = String((item as any).slug || (item as any).id || '')
      .trim()
      .toLowerCase();
    if (!GALLERY_SAFE_SLUG_RE.test(slug) || seen.has(slug)) continue;
    seen.add(slug);
    const title = String((item as any).title || '').trim().slice(0, 120);
    if (!title) continue;
    const hasResponsibleKey = 'responsible' in (item as any);
    const responsible = hasResponsibleKey
      ? String((item as any).responsible ?? '').trim().slice(0, 120)
      : undefined;
    const hasOwnerUidKey = 'ownerUid' in (item as any);
    const rawOwnerUid = hasOwnerUidKey
      ? (item as any).ownerUid == null
        ? null
        : String((item as any).ownerUid).trim().slice(0, 128) || null
      : undefined;
    const hasCreatedByUidKey = 'createdByUid' in (item as any);
    const rawCreatedByUid = hasCreatedByUidKey
      ? (item as any).createdByUid == null
        ? null
        : String((item as any).createdByUid).trim().slice(0, 128) || null
      : undefined;
    const eventDateRaw = String((item as any).eventDate || '').trim();
    const eventDate = /^\d{4}-\d{2}-\d{2}$/.test(eventDateRaw) ? eventDateRaw : undefined;
    const rawTheme = (item as any).themeColor;
    const themeColor =
      rawTheme === 'ano-novo-2027'
        ? ('ano-novo-2027' as const)
        : rawTheme === 'soft-yellow'
        ? ('soft-yellow' as const)
        : rawTheme === 'default'
        ? ('default' as const)
        : undefined;
    out.push({
      id: slug,
      slug,
      title,
      subtitle: String((item as any).subtitle ?? '').trim().slice(0, 220),
      ...(responsible !== undefined ? { responsible } : {}),
      ...(rawOwnerUid !== undefined ? { ownerUid: rawOwnerUid } : {}),
      ...(rawCreatedByUid !== undefined ? { createdByUid: rawCreatedByUid } : {}),
      ...(eventDate ? { eventDate } : {}),
      ...(themeColor ? { themeColor } : {}),
      ...(Boolean((item as any).isDefault) ? { isDefault: true } : {}),
      createdAt: String((item as any).createdAt || new Date().toISOString()),
      driveFolders: sanitizeServerGalleryFolders((item as any).driveFolders),
    });
  }
  return out;
}

function mapStudioAlbumToPublicAlbum(sa: any) {
  return {
    id: String(sa.slug || sa.id),
    slug: String(sa.slug || sa.id),
    title: String(sa.title || 'Álbum'),
    subtitle: String(sa.description || ''),
    responsible: String(sa.ownerName || 'PTB Mídia'),
    ownerUid: sa.ownerUid || null,
    createdByUid: sa.ownerUid || null,
    eventDate: sa.eventDate,
    isStudioAlbum: true,
    status: sa.status,
    studio: sa.studio,
    createdAt: String(sa.createdAt || new Date().toISOString()),
    driveFolders: sanitizeServerGalleryFolders(sa.driveFolders),
  };
}

app.get('/api/gallery/albums', async (_req, res) => {
  try {
    const snap = localStore.readSnapshot();
    const localDoc = snap.settings?.public_gallery_albums as any;
    const localAlbums = sanitizeServerGalleryAlbums(localDoc?.albums);
    const localUpdatedAt = String(localDoc?.updatedAt || '');

    let firestoreAlbums: ReturnType<typeof sanitizeServerGalleryAlbums> = [];
    let firestoreUpdatedAt = '';
    let fbStudioPublished: any[] = [];
    try {
      const db = getServerFirestore();
      const [docSnap, studioSnap] = await Promise.all([
        withTimeoutPromise(fbGetDoc(fbDoc(db, 'settings', 'public_gallery_albums')), 10000),
        withTimeoutPromise(
          fbGetDocs(fbQuery(fbCollection(db, 'studio_albums'), fbWhere('status', '==', 'published'))),
          10000
        ).catch(() => null),
      ]);
      if (docSnap.exists()) {
        const fbData = docSnap.data() as any;
        firestoreAlbums = sanitizeServerGalleryAlbums(fbData?.albums);
        firestoreUpdatedAt = String(fbData?.updatedAt || '');
      }
      if (studioSnap) {
        fbStudioPublished = studioSnap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }));
      }
    } catch {
      // Fall back to localStore snapshot below
    }

    const useLocal =
      localAlbums.length > 0 &&
      (firestoreAlbums.length === 0 || localUpdatedAt > firestoreUpdatedAt);
    const baseLegacyAlbums = (useLocal ? localAlbums : firestoreAlbums).filter(
      (a: any) => !a?.isStudioAlbum
    );
    const baseUpdatedAt = useLocal ? localUpdatedAt : firestoreUpdatedAt;

    // Merge published studio albums (never expose drafts, paused, admin_disabled or admin_canceled)
    const localStudioAll = snap.studio_albums || {};
    const publishedStudioMap = new Map<string, any>();

    for (const fbAlbum of fbStudioPublished) {
      if (fbAlbum?.status === 'published' && !localStudioAll[fbAlbum.id]) {
        publishedStudioMap.set(String(fbAlbum.slug || fbAlbum.id), fbAlbum);
      }
    }
    for (const localAlbum of Object.values(localStudioAll) as any[]) {
      if (localAlbum && localAlbum.status === 'published') {
        publishedStudioMap.set(String(localAlbum.slug || localAlbum.id), localAlbum);
      }
    }

    const publishedStudioPublic = Array.from(publishedStudioMap.values()).map(mapStudioAlbumToPublicAlbum);
    const mergedAlbums = [...baseLegacyAlbums, ...publishedStudioPublic];
    const maxStudioUpdated = Array.from(publishedStudioMap.values()).reduce((max, a) => {
      const u = String(a?.updatedAt || '');
      return u > max ? u : max;
    }, '');
    const updatedAt = maxStudioUpdated > baseUpdatedAt ? maxStudioUpdated : baseUpdatedAt;

    res.setHeader('Cache-Control', 'no-store');
    return res.json({ albums: mergedAlbums, updatedAt });
  } catch {
    return res.status(500).json({ error: 'Não foi possível carregar os álbuns.' });
  }
});

app.get('/api/gallery/album-state/:slug', (req, res) => {
  const slug = String(req.params.slug || '').trim().toLowerCase();
  if (!slug || !GALLERY_SAFE_SLUG_RE.test(slug)) {
    return res.status(404).json({ available: false, message: 'Este álbum não está público.' });
  }
  if (RESERVED_STATIC_ALBUM_SLUGS.has(slug)) {
    return res.json({ available: true, slug });
  }
  const snap = localStore.readSnapshot();
  const legacyList = sanitizeServerGalleryAlbums((snap.settings?.public_gallery_albums as any)?.albums);
  if (legacyList.some((a) => a.slug === slug)) {
    return res.json({ available: true, slug });
  }
  const studioMatch = Object.values(snap.studio_albums || {}).find(
    (a: any) => String(a?.slug || '').toLowerCase() === slug
  ) as any;
  if (studioMatch && studioMatch.status === 'published') {
    return res.json({ available: true, slug });
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.json({
    available: false,
    message: 'Este álbum não está público.',
  });
});

app.put('/api/gallery/albums', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (session.role === 'secretaria') {
    return res.status(403).json({
      error: 'Apenas integrantes da equipe de mídia podem gerenciar os álbuns públicos.',
    });
  }
  const cleanAlbums = sanitizeServerGalleryAlbums(req.body?.albums);
  if (cleanAlbums.length === 0) {
    return res.status(400).json({ error: 'Informe ao menos um álbum válido.' });
  }
  const rawUpdatedAt = String(req.body?.updatedAt || '').trim();
  const payload = {
    id: 'public_gallery_albums',
    albums: cleanAlbums,
    updatedAt: rawUpdatedAt || new Date().toISOString(),
  };
  try {
    const db = getServerFirestore();
    await withTimeoutPromise(
      fbSetDoc(fbDoc(db, 'settings', 'public_gallery_albums'), payload, { merge: false }),
      10000
    );
  } catch {
    // Continue and persist in localStore fallback
  }
  await localStore.withLock((ldb) => {
    if (!ldb.settings) ldb.settings = {};
    ldb.settings.public_gallery_albums = payload;
  });
  localStore.broadcastChange('settings');
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ albums: cleanAlbums, updatedAt: payload.updatedAt });
});

// Basic health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'online',
    platform: 'PT-B Mídia',
    infrastructure: 'Servidor Dedicado PT-B Mídia',
    timestamp: new Date().toISOString(),
  });
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[PT-B Mídia Server] Running on http://localhost:${PORT}`);
  });
}

startServer();

