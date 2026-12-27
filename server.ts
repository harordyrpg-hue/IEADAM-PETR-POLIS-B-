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
} from 'firebase/firestore';
import {
  localStore,
  ALLOWED_COLLECTIONS,
  hashPassword,
  verifyPassword,
  sanitizeUser,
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
  PUBLIC_CREATE_COLLECTIONS,
  SessionPayload,
  checkCollectionPermission,
  checkLoginRateLimit,
  clearLoginFailures,
  clearSessionCookie,
  getClientIp,
  hashScryptPassword,
  isSuperAdminEmail,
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
  const safe = sanitizePublicUser(raw, docId);
  const passwordSetOnce = Boolean(raw?.passwordSetOnce);
  const mustChangePassword =
    typeof raw?.mustChangePassword === 'boolean' ? raw.mustChangePassword : !passwordSetOnce;
  return {
    ...safe,
    passwordSetOnce,
    mustChangePassword: passwordSetOnce ? false : mustChangePassword,
  };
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

    if (localFound && localFound.passwordHash) {
      if (localFound.status === 'blocked') {
        return res.status(403).json({
          error: 'Sua conta foi suspensa temporariamente pelo Administrador.',
        });
      }

      const check = verifyAnyPassword(cleanPass, localFound.passwordHash);
      if (!check.valid) {
        recordLoginFailure(cleanEmail, clientIp);
        return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      }

      clearLoginFailures(cleanEmail);
      const safeUser = await localStore.withLock((db) => {
        const current = db.users[localFound.uid] || localFound;
        if (check.needsUpgrade) {
          current.passwordHash = hashScryptPassword(cleanPass);
          current.updatedAt = new Date().toISOString();
          db.users[current.uid] = current;
        }
        return sanitizePublicUser(current, current.uid);
      });

      const token = signSessionToken(safeUser);
      setSessionCookie(req, res, token);
      return res.json({ user: safeUser });
    }

    // 2. Check Cloud Firestore (supports legacy v1 SHA-256 hashes, scrypt hashes, and first-login initial passwords)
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

      const passwordAlreadyDefinedOnce = Boolean(record.passwordSetOnce && record.passwordHash);
      let needsUpgrade = false;

      if (passwordAlreadyDefinedOnce) {
        const check = verifyAnyPassword(cleanPass, record.passwordHash);
        if (!check.valid) {
          recordLoginFailure(cleanEmail, clientIp);
          return res.status(401).json({
            error:
              'Senha incorreta. Após o primeiro acesso, utilize apenas a senha definitiva que você cadastrou.',
          });
        }
        needsUpgrade = check.needsUpgrade;
      } else {
        const hasCustomInitial = Boolean(record.initialPasswordHash);
        const validInitial = hasCustomInitial
          ? verifyAnyPassword(cleanPass, record.initialPasswordHash).valid
          : cleanPass === '12345';

        if (!validInitial) {
          recordLoginFailure(cleanEmail, clientIp);
          return res.status(401).json({
            error: hasCustomInitial
              ? 'Senha provisória incorreta. Use a senha inicial informada pelo Administrador ou 12345 se resetada.'
              : 'No primeiro acesso, entre utilizando seu e-mail e a senha provisória 12345.',
          });
        }
      }

      clearLoginFailures(cleanEmail);

      // Automatically upgrade legacy browser hash (v1: SHA-256) to server scrypt
      if (needsUpgrade) {
        const upgradedHash = hashScryptPassword(cleanPass);
        const now = new Date().toISOString();
        for (const m of matched) {
          await fbSetDoc(
            fbDoc(db, 'users', m.id),
            { passwordHash: upgradedHash, updatedAt: now },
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

      const envSuper = isSuperAdminEmail(cleanEmail);
      const safeUser = sanitizeFirestoreUser(
        {
          ...effectiveRecord,
          email: cleanEmail,
          ...(envSuper
            ? {
                role: 'super_admin',
                roleLabel: 'Super Administrador',
                canManageChurchPage: true,
                canManageFinances: true,
              }
            : {}),
          passwordSetOnce: passwordAlreadyDefinedOnce,
          mustChangePassword: !passwordAlreadyDefinedOnce,
        },
        canonical.id
      );

      // Sync verified scrypt hash to localStore only if user exists locally without a hash
      if (localFound && !localFound.passwordHash && passwordAlreadyDefinedOnce) {
        await localStore.withLock((ldb) => {
          const cur = ldb.users[localFound.uid];
          if (cur && !cur.passwordHash) {
            cur.passwordHash = hashScryptPassword(cleanPass);
            cur.updatedAt = new Date().toISOString();
            ldb.users[localFound.uid] = cur;
          }
        }).catch(() => {});
      }

      const token = signSessionToken(safeUser);
      setSessionCookie(req, res, token);
      return res.json({ user: safeUser });
    }

    // 3. Local pre-configured account with no password hash anywhere yet (e.g., first local setup)
    if (localFound && !localFound.passwordHash) {
      if (localFound.status === 'blocked') {
        return res.status(403).json({
          error: 'Sua conta foi suspensa temporariamente pelo Administrador.',
        });
      }
      if (cleanPass.length < 5) {
        recordLoginFailure(cleanEmail, clientIp);
        return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
      }
      clearLoginFailures(cleanEmail);
      const safeUser = await localStore.withLock((db) => {
        const cur = db.users[localFound.uid] || localFound;
        if (!cur.passwordHash) {
          cur.passwordHash = hashScryptPassword(cleanPass);
          cur.updatedAt = new Date().toISOString();
          db.users[cur.uid] = cur;
        }
        return sanitizePublicUser(cur, cur.uid);
      });
      const token = signSessionToken(safeUser);
      setSessionCookie(req, res, token);
      return res.json({ user: safeUser });
    }

    recordLoginFailure(cleanEmail, clientIp);
    return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
  } catch (err: any) {
    console.error('[Auth Login Error]', err);
    return res.status(500).json({ error: 'Falha na autenticação. Tente novamente.' });
  }
}

app.post('/api/auth/login', handleUnifiedServerLogin);
app.post('/api/firestore-auth/login', handleUnifiedServerLogin);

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
          mustChangePassword: Boolean(session.mustChangePassword),
          status: 'active',
        },
        session.uid
      );
  return res.json({ user: safeUser });
});

// Exchange a verified Firebase Google Auth ID token for a server-signed HttpOnly session cookie
app.post('/api/auth/google-session', async (req, res) => {
  const idToken = String(req.body?.idToken || '').trim();
  if (!idToken) {
    return res.status(400).json({ error: 'Token do Google ausente.' });
  }
  try {
    const cfg = getServerFirebaseConfig();
    if (!cfg?.apiKey) {
      return res.status(500).json({ error: 'Configuração de autenticação indisponível.' });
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
      return res.status(401).json({ error: 'Token do Google inválido ou expirado.' });
    }
    const lookup = (await verifyRes.json()) as any;
    const fbUser = lookup?.users?.[0];
    const cleanEmail = String(fbUser?.email || '').trim().toLowerCase();
    const fbUid = String(fbUser?.localId || '').trim();
    if (!cleanEmail || !fbUid || fbUser?.emailVerified === false) {
      return res.status(401).json({ error: 'Conta Google não verificada.' });
    }

    const snap = localStore.readSnapshot();
    let matchedUser: any =
      snap.users?.[fbUid] ||
      Object.values(snap.users || {}).find(
        (u: any) => String(u?.email || '').toLowerCase().trim() === cleanEmail
      ) ||
      null;

    if (!matchedUser) {
      try {
        const fsRes = await lookupFirestoreUserByEmail(cleanEmail);
        if (fsRes.canonical) {
          matchedUser = sanitizeFirestoreUser(fsRes.canonical.data, fsRes.canonical.id);
        }
      } catch {}
    }

    if (!matchedUser && isSuperAdminEmail(cleanEmail)) {
      const now = new Date().toISOString();
      matchedUser = {
        uid: fbUid,
        id: fbUid,
        name: String(fbUser.displayName || cleanEmail),
        email: cleanEmail,
        role: 'super_admin',
        roleLabel: 'Super Administrador',
        avatar: String(fbUser.photoUrl || ''),
        status: 'active',
        canManageChurchPage: true,
        canManageFinances: true,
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

    const safeUser = sanitizePublicUser(matchedUser, matchedUser.uid || fbUid);
    const token = signSessionToken(safeUser);
    setSessionCookie(req, res, token);
    return res.json({ user: safeUser });
  } catch (err: any) {
    console.error('[Google Session Error]', err);
    return res.status(500).json({ error: 'Erro ao validar sessão do Google.' });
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
  if (cleanPass.length < 6) {
    return res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
  }

  try {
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

app.post('/api/auth/reset-password', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsAdmin(session)) {
    return res.status(403).json({ error: 'Apenas administradores podem redefinir senhas.' });
  }
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const newPassword = String(req.body?.newPassword || '').trim();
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
      if (newPassword) {
        if (newPassword.length < 6) {
          return { error: 'A nova senha deve ter pelo menos 6 caracteres.', status: 400 };
        }
        found.passwordHash = hashScryptPassword(newPassword);
        found.updatedAt = new Date().toISOString();
        db.users[found.uid] = found;
        return { ok: true, message: 'Senha atualizada com sucesso.' };
      }
      delete found.passwordHash;
      found.updatedAt = new Date().toISOString();
      db.users[found.uid] = found;
      return {
        ok: true,
        message: 'Acesso redefinido. Você já pode entrar definindo sua nova senha.',
      };
    });

    if ('error' in result) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Erro ao redefinir senha.' });
  }
});

app.post('/api/auth/users', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  if (!userIsAdmin(session)) {
    return res.status(403).json({ error: 'Apenas administradores podem cadastrar membros.' });
  }
  const { name, email, initialPassword, role, avatar } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !name) {
    return res.status(400).json({ error: 'Nome e e-mail são obrigatórios.' });
  }
  const pass = String(initialPassword || '12345').trim();
  if (pass.length < 5) {
    return res.status(400).json({ error: 'A senha inicial deve ter pelo menos 5 caracteres.' });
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
      const hashedInitial = hashScryptPassword(pass);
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
        passwordHash: hashedInitial,
        initialPasswordHash: hashedInitial,
        mustChangePassword: true,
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

app.post('/api/firestore-auth/set-password', requireAuth, async (req, res) => {
  const session = (req as any).authUser as SessionPayload;
  const cleanEmail = session.email;
  const uid = session.uid;
  const newPassword = String(req.body?.newPassword || '').trim();

  if (newPassword.length < 5) {
    return res.status(400).json({ error: 'A senha definitiva deve ter no mínimo 5 caracteres.' });
  }
  if (newPassword === '12345') {
    return res.status(400).json({
      error: 'Por segurança, escolha uma senha diferente da senha provisória 12345.',
    });
  }

  try {
    const { db, matched, canonical } = await lookupFirestoreUserByEmail(cleanEmail);

    if (canonical?.data?.passwordSetOnce) {
      return res.status(409).json({
        error: 'Sua senha definitiva já foi definida anteriormente e não pode ser alterada novamente.',
      });
    }

    const now = new Date().toISOString();
    const hashed = hashScryptPassword(newPassword);
    const targetIds = new Set<string>(matched.map((m) => m.id));
    if (uid) targetIds.add(uid);

    for (const targetId of targetIds) {
      await fbSetDoc(
        fbDoc(db, 'users', targetId),
        {
          passwordHash: hashed,
          initialPasswordHash: fbDeleteField(),
          passwordSetOnce: true,
          mustChangePassword: false,
          passwordUpdatedAt: now,
          updatedAt: now,
        },
        { merge: true }
      );
    }

    // Mirror upgraded scrypt hash to localStore if user exists there
    await localStore.withLock((ldb) => {
      const localFound = Object.values(ldb.users || {}).find(
        (u: any) => String(u?.email || '').toLowerCase().trim() === cleanEmail
      ) as StoredUserRecord | undefined;
      if (localFound) {
        localFound.passwordHash = hashed;
        delete (localFound as any).initialPasswordHash;
        localFound.updatedAt = now;
        ldb.users[localFound.uid] = localFound;
      }
    }).catch(() => {});

    const baseUser = canonical
      ? sanitizeFirestoreUser(canonical.data, canonical.id)
      : { uid, id: uid, email: cleanEmail, name: session.name, role: session.role, roleLabel: session.roleLabel, canManageChurchPage: session.canManageChurchPage, canManageFinances: session.canManageFinances };

    const updatedUser = {
      ...baseUser,
      passwordSetOnce: true,
      mustChangePassword: false,
      passwordUpdatedAt: now,
      updatedAt: now,
    };

    const nextToken = signSessionToken(updatedUser);
    setSessionCookie(req, res, nextToken);
    return res.json({ user: updatedUser });
  } catch (err: any) {
    console.error('[Firestore Set Password Error]', err);
    return res.status(500).json({ error: err?.message || 'Erro ao salvar senha definitiva.' });
  }
});

// ==========================================
// GENERIC PERSISTENT DATABASE ENDPOINTS (WITH RBAC)
// ==========================================
app.get('/api/db/:col', (req, res) => {
  const { col } = req.params;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ error: `Coleção inválida: ${col}` });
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

      if (col === 'users') {
        delete payload.passwordHash;
        delete payload.initialPasswordHash;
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
      if (col === 'users' && existing) {
        if (existing.passwordHash) next.passwordHash = existing.passwordHash;
        if (existing.initialPasswordHash) next.initialPasswordHash = existing.initialPasswordHash;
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
        delete updates.passwordHash;
        delete updates.initialPasswordHash;
        if (updates.role === 'super_admin' && !userIsSuperAdmin(user)) {
          return {
            error: 'Apenas o Super Administrador pode conceder permissão de Super Administrador.',
            status: 403,
          };
        }
      }
      const next = { ...existing, ...updates };
      if (col === 'users') {
        if (existing.passwordHash) next.passwordHash = existing.passwordHash;
        if (existing.initialPasswordHash) next.initialPasswordHash = existing.initialPasswordHash;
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
  const user = (req as any).authUser as SessionPayload;
  const perm = checkCollectionPermission(col, 'write', user);
  if (!perm.ok) {
    return res.status(perm.status).json({ error: perm.error });
  }

  try {
    let removedFileUrl = '';
    await localStore.withLock((db) => {
      const existing = db[col][id];
      if (col === 'files' && existing?.downloadUrl?.startsWith('/uploads/')) {
        removedFileUrl = existing.downloadUrl;
      }
      delete db[col][id];
    });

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

    await localStore.withLock((db) => {
      for (const op of ops) {
        const { type, col, id, data, merge } = op;
        touched.add(col);
        const safeData = data && typeof data === 'object' ? { ...data } : {};
        if (col === 'users') {
          delete safeData.passwordHash;
          delete safeData.initialPasswordHash;
        }
        if (type === 'set') {
          const existing = db[col][id] || {};
          const next = merge ? { ...existing, ...safeData } : { ...safeData };
          if (col === 'users') {
            if (existing.passwordHash) next.passwordHash = existing.passwordHash;
            if (existing.initialPasswordHash) next.initialPasswordHash = existing.initialPasswordHash;
          }
          db[col][id] = next;
        } else if (type === 'update') {
          if (db[col][id]) {
            const existing = db[col][id];
            const next = { ...existing, ...safeData };
            if (col === 'users') {
              if (existing.passwordHash) next.passwordHash = existing.passwordHash;
              if (existing.initialPasswordHash) next.initialPasswordHash = existing.initialPasswordHash;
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
  if (!ALLOWED_COLLECTIONS.has(col) || col === 'users' || col === 'admins') {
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

