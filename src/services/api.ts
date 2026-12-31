import JSZip from 'jszip';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  writeBatch,
  runTransaction,
  increment,
  deleteField,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { deleteApp } from 'firebase/app';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  EmailAuthProvider,
  linkWithCredential,
  updatePassword,
  reauthenticateWithCredential,
} from 'firebase/auth';
import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import {
  db,
  auth,
  storage,
  createSecondaryAuthApp,
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  FIREBASE_STORAGE_BUCKET,
  FIREBASE_AUTH_DOMAIN,
  OperationType,
  handleFirestoreError,
  isQuotaError,
} from './firebase.js';
import {
  User,
  UserRole,
  FileRecord,
  Folder,
  ChurchEvent,
  ShareLink,
  Activity,
  StorageStats,
  SystemSettings,
  MediaCategory,
  ChurchProfile,
  ChurchAnnouncement,
  ChurchPublicEvent,
  ChurchArticle,
  ChurchAlbum,
  ChurchDownload,
  TeamTask,
  TeamNote,
  FinancialTransaction,
  FinancialBill,
  FinancialPaymentMethod,
  FinancialReceipt,
  PublicRegistrationEvent,
  EventRegistration,
  EventCashboxMovement,
  EventRegistrationsSummary,
  AttendanceDepartmentKind,
  AttendanceDepartment,
  AttendanceMember,
  AttendanceEntry,
  AttendanceCall,
  TeamTaskStatus,
  BaptismFormSettings,
  BaptismFormStatus,
  BaptismRegistration,
  BaptismRegistrationStatus,
  ConfraFireFormStatus,
  ConfraFirePaymentStatus,
  ConfraFireSettings,
  ConfraFireRegistration,
  MediaSurveyFormStatus,
  MediaSurveySettings,
  MediaSurveyResponse,
  ConfraPhotoEventStatus,
  ConfraPhotoDesignId,
  ConfraPhotoEventState,
  ChristmasAnimationStatus,
  ChristmasAvatarGender,
  ChristmasAnimationSettings,
  ChristmasAnimationViewRecord,
  LojaFireProductType,
  LojaFireOrderStatus,
  LojaFireOrderPhoto,
  LojaFireOrder,
  ConfraGalleryMoment,
  ConfraGalleryFaceVector,
  ConfraGalleryPhoto,
  ConfraGalleryPhotoFile,
  FutureSurveyQuestion,
  FutureSurveySettings,
  FutureSurveyAnswer,
  FutureSurveyResponse,
  MediaDriveItemKind,
  MediaDrive,
  MediaDriveItem,
  AlbumStatus,
  StudioAlbumRecord,
} from '../types.js';
import { MIDIA_FIRE_PIX_KEY } from '../utils/midiaFireBridge.js';
import { createFileThumbnail } from '../utils/thumbnail.js';
import {
  buildFolderAncestorChain,
  buildThumbnailFileName,
  dataUrlToBlob,
  ensureDriveFolderChainRemote,
  fetchDriveStatus,
  moveDriveFolderRemote,
  renameDriveFolderRemote,
  syncDriveFileRemote,
  trashDriveFolderRemote,
  uploadBlobToDriveResumable,
} from './driveService.js';

async function persistResolvedDriveFolders(
  resolvedFolders: Record<string, string> | undefined,
  knownFolders: Folder[]
): Promise<void> {
  if (!resolvedFolders || typeof resolvedFolders !== 'object') return;
  const now = new Date().toISOString();
  let updatedAny = false;
  for (const [folderId, driveFolderId] of Object.entries(resolvedFolders)) {
    if (!folderId || !driveFolderId) continue;
    const match = knownFolders.find((f) => f.id === folderId);
    if (!match || match.driveFolderId !== driveFolderId || match.driveSyncPending) {
      await updateDocById('folders', folderId, {
        driveFolderId,
        driveSyncPending: false,
        driveSyncedAt: now,
        updatedAt: now,
      }).catch(() => {});
      updatedAny = true;
    }
  }
  if (updatedAny) {
    for (const [folderId, driveFolderId] of Object.entries(resolvedFolders)) {
      if (!folderId || !driveFolderId) continue;
      patchInCachedList<Folder>('folders_snapshot', folderId, {
        driveFolderId,
        driveSyncPending: false,
        driveSyncedAt: now,
        updatedAt: now,
      });
    }
  }
}

// ==========================================
// UTILITY HELPERS
// ==========================================
export function detectMediaCategory(fileName: string, mimeType: string): MediaCategory {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';

  const photoExts = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'tiff', 'tif', 'raw', 'cr2', 'nef', 'arw', 'dng', 'heic'];
  const videoExts = ['mp4', 'mov', 'avi', 'mkv', 'webm', 'wmv', 'flv', 'm4v', 'prores'];
  const audioExts = ['mp3', 'wav', 'aac', 'flac', 'm4a', 'ogg', 'wma', 'aiff'];
  const docExts = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'csv'];
  const archiveExts = ['zip', 'rar', '7z', 'tar', 'gz'];

  const lowerName = fileName.toLowerCase();
  if (
    lowerName.includes('cartaz') ||
    lowerName.includes('banner') ||
    lowerName.includes('stories') ||
    lowerName.includes('post') ||
    lowerName.includes('flyer') ||
    lowerName.includes('arte') ||
    ['psd', 'ai', 'cdr', 'fig', 'sketch'].includes(ext)
  ) {
    return 'art';
  }

  if (photoExts.includes(ext) || mimeType.startsWith('image/')) return 'photo';
  if (videoExts.includes(ext) || mimeType.startsWith('video/')) return 'video';
  if (audioExts.includes(ext) || mimeType.startsWith('audio/')) return 'audio';
  if (docExts.includes(ext) || mimeType.includes('pdf') || mimeType.includes('document')) return 'document';
  if (archiveExts.includes(ext) || mimeType.includes('zip') || mimeType.includes('compressed')) return 'archive';

  return 'other';
}

export function formatMediaDuration(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const totalSec = Math.round(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export async function getMediaTechnicalInfo(file: File): Promise<{
  resolution: string | null;
  duration: string | null;
}> {
  const mime = (file.type || '').toLowerCase();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (
    mime.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'].includes(ext)
  ) {
    const res = await new Promise<string | null>((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const w = img.naturalWidth || 0;
        const h = img.naturalHeight || 0;
        URL.revokeObjectURL(url);
        resolve(w > 0 && h > 0 ? `${w}×${h}` : null);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
    return { resolution: res, duration: null };
  }

  if (
    mime.startsWith('video/') ||
    ['mp4', 'mov', 'webm', 'm4v', 'avi', 'mkv'].includes(ext)
  ) {
    return await new Promise((resolve) => {
      const video = document.createElement('video');
      const url = URL.createObjectURL(file);
      let settled = false;
      const done = (resolution: string | null, duration: string | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        video.removeAttribute('src');
        video.load();
        resolve({ resolution, duration });
      };
      const timer = setTimeout(() => done(null, null), 6000);
      video.preload = 'metadata';
      video.muted = true;
      video.onloadedmetadata = () => {
        const w = video.videoWidth || 0;
        const h = video.videoHeight || 0;
        done(w > 0 && h > 0 ? `${w}×${h}` : null, formatMediaDuration(video.duration));
      };
      video.onerror = () => done(null, null);
      video.src = url;
    });
  }

  if (
    mime.startsWith('audio/') ||
    ['mp3', 'wav', 'aac', 'flac', 'm4a', 'ogg'].includes(ext)
  ) {
    return await new Promise((resolve) => {
      const audio = document.createElement('audio');
      const url = URL.createObjectURL(file);
      let settled = false;
      const done = (duration: string | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        URL.revokeObjectURL(url);
        audio.removeAttribute('src');
        audio.load();
        resolve({ resolution: null, duration });
      };
      const timer = setTimeout(() => done(null), 5000);
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => done(formatMediaDuration(audio.duration));
      audio.onerror = () => done(null);
      audio.src = url;
    });
  }

  return { resolution: null, duration: null };
}

export async function getImageResolution(file: File): Promise<string | null> {
  if (!file.type.startsWith('image/')) return null;
  const info = await getMediaTechnicalInfo(file);
  return info.resolution;
}

export function removeUndefinedValues<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map(removeUndefinedValues) as unknown as T;
  }
  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj as Record<string, any>)) {
    if (value !== undefined) {
      clean[key] = removeUndefinedValues(value);
    }
  }
  return clean as T;
}

// ==========================================
// FIREBASE ERROR & QUOTA SUBSCRIPTION HUB
// ==========================================
export const QUOTA_ALERT_MESSAGE =
  'Cota diária do Firestore atingida; as alterações estão sendo salvas no servidor';

const quotaErrorListeners = new Set<(message: string) => void>();
let quotaAlertShownThisSession = false;

export function hasFirestoreQuotaExceeded(): boolean {
  return quotaAlertShownThisSession;
}

export function onFirestoreQuotaAlert(cb: (message: string) => void): () => void {
  quotaErrorListeners.add(cb);
  return () => quotaErrorListeners.delete(cb);
}

export function notifyQuotaIfNeeded(error: unknown): boolean {
  if (!isQuotaError(error)) return false;
  if (quotaAlertShownThisSession) return false;
  quotaAlertShownThisSession = true;
  quotaErrorListeners.forEach((cb) => {
    try {
      cb(QUOTA_ALERT_MESSAGE);
    } catch {}
  });
  return true;
}

function translateAuthError(error: any): string {
  const code = error?.code || '';
  const msg = error?.message || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'E-mail ou senha incorretos. Se ainda não definiu sua senha no Firebase ou esqueceu, clique em "Esqueci minha senha".';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Este e-mail já está cadastrado no Firebase.';
  }
  if (code === 'auth/weak-password') {
    return 'A senha deve ter pelo menos 6 caracteres.';
  }
  if (code === 'auth/invalid-email') {
    return 'Formato de e-mail inválido.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Muitas tentativas seguidas. Aguarde alguns minutos ou clique em "Esqueci minha senha".';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : '';
    return `Domínio não autorizado no Firebase Authentication${host ? ` (${host})` : ''}. Adicione este domínio em Authentication → Configurações → Domínios autorizados.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Login por E-mail/Senha não está ativado no Firebase Console (Authentication → Sign-in method → E-mail/senha).';
  }
  if (code === 'auth/user-disabled') {
    return 'Esta conta foi desativada no Firebase Authentication.';
  }
  if (code === 'auth/requires-recent-login') {
    return 'Por segurança, saia e entre novamente antes de alterar sua senha.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Este e-mail já está cadastrado. Entre com E-mail e Senha ou clique em "Esqueci minha senha".';
  }
  if (code === 'auth/network-request-failed') {
    return 'Falha de conexão com o Firebase. Verifique sua internet.';
  }
  if (code === 'auth/internal-error') {
    return 'Erro interno na autenticação do Firebase. Tente abrir o sistema em uma nova aba ou usar E-mail e Senha.';
  }
  if (isQuotaError(error)) {
    return 'Cota do Firebase excedida temporariamente (RESOURCE_EXHAUSTED).';
  }
  return code ? `${msg || 'Erro de autenticação no Firebase.'} (${code})` : (msg || 'Erro de autenticação no Firebase.');
}

// ==========================================
// CLIENT READ-THROUGH CACHE (REDUCES FIRESTORE READS & QUOTA IMPACT)
// ==========================================
export const READ_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes fresh cache across sessions
const memoryReadCache = new Map<string, { ts: number; data: any }>();

function compactCacheDataForLocalStorage(data: any): any {
  if (Array.isArray(data)) {
    return data.map((item) => compactCacheDataForLocalStorage(item));
  }
  if (data && typeof data === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(data)) {
      if (typeof v === 'string' && v.startsWith('data:') && v.length > 2048) {
        out[k] = null;
      } else if (k === 'items' && Array.isArray(v)) {
        out[k] = v.map((item) => compactCacheDataForLocalStorage(item));
      } else {
        out[k] = v;
      }
    }
    return out;
  }
  return data;
}

export function getCachedEntry<T>(key: string, allowStale = false): T | null {
  const mem = memoryReadCache.get(key);
  if (mem && (allowStale || Date.now() - mem.ts < READ_CACHE_TTL_MS)) {
    return mem.data as T;
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`ptb_cache_${key}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.ts === 'number' && 'data' in parsed) {
          if (allowStale || Date.now() - parsed.ts < READ_CACHE_TTL_MS) {
            memoryReadCache.set(key, parsed);
            return parsed.data as T;
          }
        }
      }
    }
  } catch {}
  return null;
}

export function setCachedEntry<T>(key: string, data: T): void {
  const entry = { ts: Date.now(), data };
  memoryReadCache.set(key, entry);
  try {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(`ptb_cache_${key}`, JSON.stringify(entry));
      } catch {
        // Fallback if inline data: URLs exceed localStorage 5MB quota
        const compactEntry = { ts: entry.ts, data: compactCacheDataForLocalStorage(data) };
        localStorage.setItem(`ptb_cache_${key}`, JSON.stringify(compactEntry));
      }
    }
  } catch {}
}

function invalidateCachedEntry(key: string): void {
  memoryReadCache.delete(key);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`ptb_cache_${key}`);
    }
  } catch {}
}

function upsertInCachedList<T extends { id?: string }>(cacheKey: string, item: T, prepend = true): void {
  const existing = getCachedEntry<T[]>(cacheKey, true);
  if (!Array.isArray(existing)) return;
  const filtered = existing.filter((x) => x?.id !== item?.id);
  const next = prepend ? [item, ...filtered] : [...filtered, item];
  setCachedEntry(cacheKey, next);
}

function patchInCachedList<T extends { id?: string }>(cacheKey: string, id: string, updates: Partial<T>): void {
  const existing = getCachedEntry<T[]>(cacheKey, true);
  if (!Array.isArray(existing)) return;
  const next = existing.map((x) => (x?.id === id ? { ...x, ...updates } : x));
  setCachedEntry(cacheKey, next);
}

function removeFromCachedList<T extends { id?: string }>(cacheKey: string, id: string): void {
  const existing = getCachedEntry<T[]>(cacheKey, true);
  if (!Array.isArray(existing)) return;
  setCachedEntry(
    cacheKey,
    existing.filter((x) => x?.id !== id)
  );
}

function upsertInCachedPage<T extends { id?: string }>(cacheKey: string, item: T, maxItems = 50): void {
  const page = getCachedEntry<{ items: T[]; hasMore: boolean; nextCursor: string | null }>(cacheKey, true);
  if (!page || !Array.isArray(page.items)) return;
  const nextItems = [item, ...page.items.filter((x) => x?.id !== item?.id)].slice(0, maxItems);
  setCachedEntry(cacheKey, { ...page, items: nextItems });
}

function patchInCachedPage<T extends { id?: string }>(cacheKey: string, id: string, updates: Partial<T>): void {
  const page = getCachedEntry<{ items: T[]; hasMore: boolean; nextCursor: string | null }>(cacheKey, true);
  if (!page || !Array.isArray(page.items)) return;
  setCachedEntry(cacheKey, {
    ...page,
    items: page.items.map((x) => (x?.id === id ? { ...x, ...updates } : x)),
  });
}

function removeFromCachedPage<T extends { id?: string }>(cacheKey: string, id: string): void {
  const page = getCachedEntry<{ items: T[]; hasMore: boolean; nextCursor: string | null }>(cacheKey, true);
  if (!page || !Array.isArray(page.items)) return;
  setCachedEntry(cacheKey, {
    ...page,
    items: page.items.filter((x) => x?.id !== id),
  });
}

function findInCachedFiles(id: string): FileRecord | null {
  const page = getCachedEntry<{ items: FileRecord[] }>('files_page_50', true);
  const fromPage = page?.items?.find((f) => f.id === id);
  if (fromPage) return fromPage;
  const snap = getCachedEntry<FileRecord[]>('files_snapshot', true);
  return snap?.find((f) => f.id === id) || null;
}

function findInCachedFolders(id: string): Folder | null {
  const snap = getCachedEntry<Folder[]>('folders_snapshot', true);
  return snap?.find((f) => f.id === id) || null;
}

// ==========================================
// BUILT-IN APP SERVER FALLBACK & MIRROR SYNC (/api/db + SSE)
// ==========================================
const MIRRORED_COLLECTIONS = new Set([
  'files',
  'folders',
  'events',
  'shares',
  'activities',
  'settings',
  'church_settings',
  'church_announcements',
  'church_events',
  'church_articles',
  'church_albums',
  'church_downloads',
  'team_tasks',
  'team_notes',
  'financial_records',
  'financial_bills',
  'public_events',
  'event_registrations',
  'attendance_departments',
  'attendance_members',
  'attendance_calls',
  'baptism_settings',
  'baptism_registrations',
  'confra_settings',
  'confra_registrations',
  'media_survey_settings',
  'media_survey_responses',
  'future_projects_survey_settings',
  'future_projects_survey_responses',
  'confra_photo_events',
  'christmas_animation_settings',
  'christmas_animation_views',
  'loja_fire_orders',
  'loja_fire_order_photos',
  'confra_gallery_photos',
  'confra_gallery_photo_files',
]);

async function fetchServerCollection<T>(col: string): Promise<T[]> {
  if (!MIRRORED_COLLECTIONS.has(col)) return [];
  try {
    const res = await fetch(`/api/db/${encodeURIComponent(col)}`, {
      credentials: 'same-origin',
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.items) ? (data.items as T[]) : [];
  } catch {
    return [];
  }
}

async function fetchServerDoc<T>(col: string, id: string): Promise<T | null> {
  if (!MIRRORED_COLLECTIONS.has(col)) return null;
  try {
    const res = await fetch(`/api/db/${encodeURIComponent(col)}/${encodeURIComponent(id)}`, {
      credentials: 'same-origin',
    });
    if (!res.ok) return null;
    const data = await res.json();
    return (data?.item as T) || null;
  } catch {
    return null;
  }
}

async function putServerDoc(col: string, id: string, data: any, merge = false): Promise<void> {
  if (!MIRRORED_COLLECTIONS.has(col)) return;
  try {
    await fetch(`/api/db/${encodeURIComponent(col)}/${encodeURIComponent(id)}?merge=${merge ? 'true' : 'false'}`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  } catch {}
}

async function patchServerDoc(col: string, id: string, updates: any): Promise<void> {
  if (!MIRRORED_COLLECTIONS.has(col)) return;
  try {
    const res = await fetch(`/api/db/${encodeURIComponent(col)}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    if (res.status === 404) {
      await putServerDoc(col, id, { ...updates, id }, true);
    }
  } catch {}
}

async function deleteServerDoc(col: string, id: string): Promise<void> {
  if (!MIRRORED_COLLECTIONS.has(col)) return;
  try {
    await fetch(`/api/db/${encodeURIComponent(col)}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    });
  } catch {}
}

async function batchServerOps(
  ops: { type: 'set' | 'update' | 'delete'; col: string; id: string; data?: any; merge?: boolean }[]
): Promise<void> {
  const mirroredOps = ops.filter((op) => MIRRORED_COLLECTIONS.has(op.col));
  if (mirroredOps.length === 0) return;
  try {
    await fetch('/api/db/batch', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ops: mirroredOps }),
    });
  } catch {}
}

function mirrorServerCollection(col: string, items: any[]): void {
  if (!MIRRORED_COLLECTIONS.has(col) || items.length === 0) return;
  fetch(`/api/db/${encodeURIComponent(col)}/mirror`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  }).catch(() => {});
}

// In-session delete tombstones so items permanently deleted during a Firestore quota window stay hidden
const deletedLocalIds = new Map<string, Set<string>>();

function markDeletedLocalId(col: string, id: string) {
  if (!col || !id) return;
  let set = deletedLocalIds.get(col);
  if (!set) {
    set = new Set();
    deletedLocalIds.set(col, set);
  }
  set.add(id);
}

function unmarkDeletedLocalId(col: string, id: string) {
  deletedLocalIds.get(col)?.delete(id);
}

function mergeFirestoreAndLocal<T>(col: string, firestoreItems: T[], serverItems: any[]): T[] {
  const deletedSet = deletedLocalIds.get(col);
  const map = new Map<string, any>();
  for (const item of firestoreItems as any[]) {
    const key = item?.id || item?.firestoreDocId;
    if (!key || deletedSet?.has(key)) continue;
    map.set(key, item);
  }
  for (const srv of serverItems) {
    const key = srv?.id || srv?.firestoreDocId;
    if (!key || deletedSet?.has(key)) continue;
    const existing = map.get(key);
    if (!existing) {
      if (srv.localOnly) {
        map.set(key, srv);
      }
    } else if (srv.localOnly) {
      const srvTime = new Date(srv.updatedAt || srv.createdAt || 0).getTime();
      const fbTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
      if (srvTime >= fbTime) {
        map.set(key, srv);
      }
    }
  }
  return Array.from(map.values()) as T[];
}

// Shared SSE EventSource hub so all collections sync in real time even during Firestore quota limits
let sharedEventSource: EventSource | null = null;
const sseColListeners = new Map<string, Set<() => void>>();

function ensureSseConnection() {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
  if (sharedEventSource) return;
  try {
    sharedEventSource = new EventSource('/api/realtime');
    sharedEventSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data || '{}');
        const cols: string[] = Array.isArray(parsed.collections) ? parsed.collections : [];
        for (const col of cols) {
          const listeners = sseColListeners.get(col);
          if (listeners) {
            listeners.forEach((cb) => {
              try {
                cb();
              } catch {}
            });
          }
        }
      } catch {}
    };
    sharedEventSource.onerror = () => {
      // Browser EventSource reconnects automatically
    };
  } catch {}
}

function registerSseCollectionListener(col: string, cb: () => void): () => void {
  ensureSseConnection();
  let set = sseColListeners.get(col);
  if (!set) {
    set = new Set();
    sseColListeners.set(col, set);
  }
  set.add(cb);
  return () => {
    set?.delete(cb);
  };
}

// ==========================================
// FIRESTORE COLLECTION HELPERS (WITH SERVER FALLBACK)
// ==========================================
async function listCol<T>(col: string): Promise<T[]> {
  try {
    const snap = await getDocs(collection(db, col));
    const fbItems = snap.docs.map((d) => ({
      ...(d.data() as any),
      id: (d.data() as any)?.id || d.id,
      firestoreDocId: d.id,
    })) as T[];
    if (MIRRORED_COLLECTIONS.has(col)) {
      const serverItems = await fetchServerCollection<any>(col);
      mirrorServerCollection(col, fbItems as any[]);
      return mergeFirestoreAndLocal<T>(col, fbItems, serverItems);
    }
    return fbItems;
  } catch (error) {
    if (isQuotaError(error) && MIRRORED_COLLECTIONS.has(col)) {
      notifyQuotaIfNeeded(error);
      return await fetchServerCollection<T>(col);
    }
    notifyQuotaIfNeeded(error);
    handleFirestoreError(error, OperationType.LIST, col);
  }
}

async function listColCached<T>(col: string, cacheKey: string, forceRefresh = false): Promise<T[]> {
  if (!forceRefresh) {
    const fresh = getCachedEntry<T[]>(cacheKey, false);
    if (fresh) return fresh;
  }
  try {
    const snap = await getDocs(collection(db, col));
    const fbItems = snap.docs.map((d) => ({
      ...(d.data() as any),
      id: (d.data() as any)?.id || d.id,
      firestoreDocId: d.id,
    })) as T[];
    let finalItems = fbItems;
    if (MIRRORED_COLLECTIONS.has(col)) {
      const serverItems = await fetchServerCollection<any>(col);
      mirrorServerCollection(col, fbItems as any[]);
      finalItems = mergeFirestoreAndLocal<T>(col, fbItems, serverItems);
    }
    setCachedEntry(cacheKey, finalItems);
    return finalItems;
  } catch (error) {
    if (isQuotaError(error)) {
      notifyQuotaIfNeeded(error);
      if (MIRRORED_COLLECTIONS.has(col)) {
        const serverItems = await fetchServerCollection<T>(col);
        if (serverItems.length > 0) {
          setCachedEntry(cacheKey, serverItems);
          return serverItems;
        }
      }
      const stale = getCachedEntry<T[]>(cacheKey, true);
      return stale || [];
    }
    handleFirestoreError(error, OperationType.LIST, col);
  }
}

const cursorSnapshots = new Map<string, QueryDocumentSnapshot<DocumentData>>();

export interface PaginatedResult<T> {
  items: T[];
  hasMore: boolean;
  nextCursor: string | null;
}

async function listColPage<T extends { id?: string; createdAt?: string }>(
  col: string,
  options: { pageSize?: number; cursor?: string | null; cacheKey?: string; forceRefresh?: boolean } = {}
): Promise<PaginatedResult<T>> {
  const pageSize = Math.max(1, Math.min(100, options.pageSize || 50));
  const cursor = options.cursor || null;
  const cacheKey = options.cacheKey;
  const forceRefresh = Boolean(options.forceRefresh);

  if (!cursor && !forceRefresh && cacheKey) {
    const cached = getCachedEntry<PaginatedResult<T>>(cacheKey, false);
    if (cached && Array.isArray(cached.items)) {
      return cached;
    }
  }

  const normalizeItems = (docs: any[]): T[] => {
    const deletedSet = deletedLocalIds.get(col);
    return docs.filter((item) => {
      const key = item?.id || item?.firestoreDocId;
      return !key || !deletedSet?.has(key);
    }) as T[];
  };

  try {
    const cursorSnap = cursor ? cursorSnapshots.get(`${col}:${cursor}`) : undefined;
    const constraints: any[] = [orderBy('createdAt', 'desc'), limit(pageSize + 1)];
    if (cursorSnap) {
      constraints.splice(1, 0, startAfter(cursorSnap));
    }

    const q = query(collection(db, col), ...constraints);
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const slicedDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;

    const fbItems = slicedDocs.map((d) => ({
      ...(d.data() as any),
      id: (d.data() as any)?.id || d.id,
      firestoreDocId: d.id,
    })) as T[];

    let nextCursor: string | null = null;
    if (hasMore && slicedDocs.length > 0) {
      const lastDoc = slicedDocs[slicedDocs.length - 1];
      nextCursor = lastDoc.id;
      cursorSnapshots.set(`${col}:${nextCursor}`, lastDoc);
    }

    let finalItems = normalizeItems(fbItems);
    if (MIRRORED_COLLECTIONS.has(col)) {
      mirrorServerCollection(col, fbItems as any[]);
      if (!cursor) {
        const serverItems = await fetchServerCollection<any>(col);
        const localOnlyItems = serverItems.filter((s) => s?.localOnly);
        if (localOnlyItems.length > 0) {
          finalItems = mergeFirestoreAndLocal<T>(col, finalItems, localOnlyItems);
        }
      }
    }

    const result: PaginatedResult<T> = {
      items: finalItems,
      hasMore,
      nextCursor,
    };

    if (!cursor && cacheKey) {
      setCachedEntry(cacheKey, result);
    }
    return result;
  } catch (error) {
    if (isQuotaError(error)) {
      notifyQuotaIfNeeded(error);
      if (MIRRORED_COLLECTIONS.has(col)) {
        const serverItems = await fetchServerCollection<T>(col);
        if (serverItems.length > 0) {
          const sorted = [...normalizeItems(serverItems)].sort(
            (a, b) =>
              new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          );
          const startIdx = cursor ? Math.max(0, sorted.findIndex((i) => i.id === cursor) + 1) : 0;
          const slice = sorted.slice(startIdx, startIdx + pageSize);
          const hasMore = startIdx + pageSize < sorted.length;
          const nextCursor = hasMore && slice.length > 0 ? slice[slice.length - 1].id || null : null;
          const result = { items: slice, hasMore, nextCursor };
          if (!cursor && cacheKey) {
            setCachedEntry(cacheKey, result);
          }
          return result;
        }
      }
      if (!cursor && cacheKey) {
        const stale = getCachedEntry<PaginatedResult<T>>(cacheKey, true);
        if (stale) return stale;
      }
      return { items: [], hasMore: false, nextCursor: null };
    }
    handleFirestoreError(error, OperationType.LIST, col);
  }
}

async function getDocById<T>(col: string, id: string): Promise<T | null> {
  try {
    const refDoc = doc(db, col, id);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      if (MIRRORED_COLLECTIONS.has(col)) {
        const srv = await fetchServerDoc<any>(col, id);
        if (srv?.localOnly) return srv as T;
      }
      return null;
    }
    const data = snap.data() as any;
    const result = {
      ...data,
      id: data?.id || snap.id,
      firestoreDocId: snap.id,
    } as T;
    if (MIRRORED_COLLECTIONS.has(col)) {
      putServerDoc(col, id, result, true).catch(() => {});
    }
    return result;
  } catch (error) {
    if (isQuotaError(error) && MIRRORED_COLLECTIONS.has(col)) {
      notifyQuotaIfNeeded(error);
      return await fetchServerDoc<T>(col, id);
    }
    notifyQuotaIfNeeded(error);
    handleFirestoreError(error, OperationType.GET, `${col}/${id}`);
  }
}

async function getDocByIdCached<T>(col: string, id: string, cacheKey: string): Promise<T | null> {
  const fresh = getCachedEntry<T | null>(cacheKey, false);
  if (fresh !== null) return fresh;
  try {
    const refDoc = doc(db, col, id);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      if (MIRRORED_COLLECTIONS.has(col)) {
        const srv = await fetchServerDoc<any>(col, id);
        if (srv?.localOnly) {
          setCachedEntry(cacheKey, srv);
          return srv as T;
        }
      }
      return null;
    }
    const data = snap.data() as any;
    const result = {
      ...data,
      id: data?.id || snap.id,
      firestoreDocId: snap.id,
    } as T;
    if (MIRRORED_COLLECTIONS.has(col)) {
      putServerDoc(col, id, result, true).catch(() => {});
    }
    setCachedEntry(cacheKey, result);
    return result;
  } catch (error) {
    if (isQuotaError(error)) {
      notifyQuotaIfNeeded(error);
      if (MIRRORED_COLLECTIONS.has(col)) {
        const srv = await fetchServerDoc<T>(col, id);
        if (srv) {
          setCachedEntry(cacheKey, srv);
          return srv;
        }
      }
      return getCachedEntry<T>(cacheKey, true);
    }
    handleFirestoreError(error, OperationType.GET, `${col}/${id}`);
  }
}

async function setDocById<T>(col: string, id: string, data: T, merge = false): Promise<T> {
  const clean = removeUndefinedValues(data);
  const result = { ...(clean as any), id: (clean as any)?.id || id } as T;
  unmarkDeletedLocalId(col, id);
  try {
    await setDoc(doc(db, col, id), clean as any, { merge });
    if (MIRRORED_COLLECTIONS.has(col)) {
      await putServerDoc(col, id, { ...result, localOnly: false }, merge);
    }
    return result;
  } catch (error) {
    if (isQuotaError(error) && MIRRORED_COLLECTIONS.has(col)) {
      notifyQuotaIfNeeded(error);
      const localRecord = { ...result, localOnly: true } as T;
      await putServerDoc(col, id, localRecord, merge);
      return localRecord;
    }
    notifyQuotaIfNeeded(error);
    handleFirestoreError(error, OperationType.WRITE, `${col}/${id}`);
  }
}

async function updateDocById(col: string, id: string, updates: Record<string, any>): Promise<void> {
  const clean = removeUndefinedValues(updates);
  try {
    await updateDoc(doc(db, col, id), clean as any);
    if (MIRRORED_COLLECTIONS.has(col)) {
      await patchServerDoc(col, id, { ...clean, localOnly: false });
    }
  } catch (error) {
    if (isQuotaError(error) && MIRRORED_COLLECTIONS.has(col)) {
      notifyQuotaIfNeeded(error);
      await patchServerDoc(col, id, { ...clean, localOnly: true });
      return;
    }
    notifyQuotaIfNeeded(error);
    handleFirestoreError(error, OperationType.UPDATE, `${col}/${id}`);
  }
}

async function deleteDocById(col: string, id: string): Promise<void> {
  markDeletedLocalId(col, id);
  try {
    await deleteDoc(doc(db, col, id));
    if (MIRRORED_COLLECTIONS.has(col)) {
      await deleteServerDoc(col, id);
    }
    unmarkDeletedLocalId(col, id);
  } catch (error) {
    if (isQuotaError(error) && MIRRORED_COLLECTIONS.has(col)) {
      notifyQuotaIfNeeded(error);
      await deleteServerDoc(col, id);
      return;
    }
    notifyQuotaIfNeeded(error);
    handleFirestoreError(error, OperationType.DELETE, `${col}/${id}`);
  }
}

async function batchWrite(
  ops: { type: 'set' | 'update' | 'delete'; col: string; id: string; data?: any; merge?: boolean }[]
): Promise<void> {
  if (ops.length === 0) return;
  const CHUNK_LIMIT = 400;
  for (const op of ops) {
    if (op.type === 'delete') markDeletedLocalId(op.col, op.id);
    else if (op.type === 'set') unmarkDeletedLocalId(op.col, op.id);
  }
  try {
    for (let i = 0; i < ops.length; i += CHUNK_LIMIT) {
      const slice = ops.slice(i, i + CHUNK_LIMIT);
      const batch = writeBatch(db);
      for (const op of slice) {
        const refDoc = doc(db, op.col, op.id);
        if (op.type === 'set') {
          const clean = removeUndefinedValues(op.data || {});
          batch.set(refDoc, clean, { merge: Boolean(op.merge) });
        } else if (op.type === 'update') {
          const clean = removeUndefinedValues(op.data || {});
          batch.update(refDoc, clean);
        } else if (op.type === 'delete') {
          batch.delete(refDoc);
        }
      }
      await batch.commit();
    }
    for (const op of ops) {
      if (op.type === 'delete') unmarkDeletedLocalId(op.col, op.id);
    }
    await batchServerOps(
      ops.map((op) =>
        op.type === 'delete'
          ? op
          : { ...op, data: { ...removeUndefinedValues(op.data || {}), localOnly: false } }
      )
    );
  } catch (error) {
    if (isQuotaError(error) && ops.some((o) => MIRRORED_COLLECTIONS.has(o.col))) {
      notifyQuotaIfNeeded(error);
      await batchServerOps(
        ops.map((op) =>
          op.type === 'delete'
            ? op
            : { ...op, data: { ...removeUndefinedValues(op.data || {}), localOnly: true } }
        )
      );
      return;
    }
    notifyQuotaIfNeeded(error);
    handleFirestoreError(error, OperationType.WRITE, 'batchWrite');
  }
}

function subscribeCollection<T>(
  col: string,
  transform: (items: T[]) => void
): () => void {
  let latestFirestoreItems: T[] | null = null;
  let latestServerItems: any[] = [];
  let hasServerSnapshot = false;

  const filterServerOnly = (items: any[]): T[] => {
    const deletedSet = deletedLocalIds.get(col);
    if (!deletedSet || deletedSet.size === 0) return items as T[];
    return items.filter((item) => {
      const key = item?.id || item?.firestoreDocId;
      return !key || !deletedSet.has(key);
    }) as T[];
  };

  const emitCombined = () => {
    if (latestFirestoreItems !== null) {
      transform(mergeFirestoreAndLocal<T>(col, latestFirestoreItems, latestServerItems));
    } else if (hasServerSnapshot || latestServerItems.length > 0) {
      transform(filterServerOnly(latestServerItems));
    }
  };

  if (MIRRORED_COLLECTIONS.has(col)) {
    fetchServerCollection<any>(col).then((srvItems) => {
      latestServerItems = srvItems;
      if (srvItems.length > 0) {
        hasServerSnapshot = true;
      }
      emitCombined();
    });
  }

  const unsubSse = MIRRORED_COLLECTIONS.has(col)
    ? registerSseCollectionListener(col, async () => {
        latestServerItems = await fetchServerCollection<any>(col);
        hasServerSnapshot = true;
        emitCombined();
      })
    : () => {};

  const unsubFb = onSnapshot(
    collection(db, col),
    async (snapshot) => {
      const items = snapshot.docs.map((d) => {
        const data = d.data() as any;
        return {
          ...data,
          id: data?.id || d.id,
          firestoreDocId: d.id,
        } as T;
      });
      latestFirestoreItems = items;
      if (MIRRORED_COLLECTIONS.has(col)) {
        mirrorServerCollection(col, items as any[]);
        if (latestServerItems.length === 0) {
          latestServerItems = await fetchServerCollection<any>(col);
        }
      }
      emitCombined();
    },
    async (error) => {
      notifyQuotaIfNeeded(error);
      console.warn(`Firestore onSnapshot warning on ${col}:`, error?.message || error);
      if (MIRRORED_COLLECTIONS.has(col)) {
        try {
          latestServerItems = await fetchServerCollection<any>(col);
          hasServerSnapshot = true;
          emitCombined();
        } catch {}
      }
    }
  );

  return () => {
    unsubSse();
    unsubFb();
  };
}

// ==========================================
// STORAGE & CHUNKED BINARY UPLOAD FALLBACK
// ==========================================
const CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB raw binary slices
const JSON_CHUNK_SIZE_BYTES = 700 * 1024; // 700 KB raw (~933 KB JSON, strictly under 1 MB nginx limit)
const resolvedChunkCache = new Map<string, string>();

async function apiFetchJson<T = any>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });
  const text = await res.text();
  let parsed: any = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    if (text && text.trim().startsWith('<')) {
      throw new Error(`[${url} · HTTP ${res.status}] Resposta HTML inesperada do servidor/proxy.`);
    }
    parsed = { error: text };
  }
  if (!res.ok) {
    throw new Error(parsed?.error || `[${url} · HTTP ${res.status}] Erro no servidor.`);
  }
  return parsed as T;
}

function parseUploadError(status: number, responseText: string, endpoint: string): string {
  const trimmed = (responseText || '').trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed?.error) return `[${endpoint} · HTTP ${status}] ${String(parsed.error)}`;
  } catch {}
  if (trimmed.startsWith('<')) {
    return `[${endpoint} · HTTP ${status}] Resposta HTML do servidor/proxy (sessão ou limite de tamanho).`;
  }
  return `[${endpoint} · HTTP ${status}]${trimmed ? ` ${trimmed.slice(0, 80)}` : ' Falha no servidor.'}`;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Falha ao ler arquivo em base64.'));
    };
    reader.onerror = () => reject(new Error('Erro ao converter arquivo em base64.'));
    reader.readAsDataURL(blob);
  });
}

async function blobToBase64(blob: Blob): Promise<string> {
  const dataUrl = await blobToDataUrl(blob);
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

function parseXhrJsonSuccess(
  xhr: XMLHttpRequest,
  endpoint: string
): { downloadUrl: string; filename: string; size?: number } {
  const trimmed = (xhr.responseText || '').trim();
  if (trimmed.startsWith('<')) {
    throw new Error(
      `[${endpoint} · HTTP ${xhr.status}] Proxy retornou HTML em vez de JSON.`
    );
  }
  const parsed = JSON.parse(trimmed);
  if (!parsed?.downloadUrl) {
    throw new Error(`[${endpoint}] Resposta inválida do servidor ao salvar o arquivo.`);
  }
  return parsed;
}

function uploadMultipartToServer(
  blob: Blob,
  filename: string,
  mimeType: string,
  onProgress?: (percent: number, speedText?: string) => void
): Promise<{ downloadUrl: string; filename: string; size?: number }> {
  const endpoint = '/api/upload/multipart';
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    const formData = new FormData();
    const namedBlob =
      blob instanceof File ? blob : new File([blob], filename, { type: mimeType || blob.type || 'application/octet-stream' });
    formData.append('filename', filename);
    formData.append('file', namedBlob, filename);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    xhr.timeout = 180000;

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        const percent = Math.min(99, Math.round((e.loaded / Math.max(1, e.total)) * 100));
        const elapsed = Math.max(0.1, (Date.now() - startTime) / 1000);
        const speedMb = e.loaded / (1024 * 1024) / elapsed;
        onProgress(percent, `${speedMb.toFixed(1)} MB/s`);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(parseXhrJsonSuccess(xhr, endpoint));
        } catch (err: any) {
          reject(err);
        }
      } else {
        reject(new Error(parseUploadError(xhr.status, xhr.responseText, endpoint)));
      }
    };
    xhr.onerror = () => reject(new Error(`[${endpoint}] Erro de conexão.`));
    xhr.ontimeout = () => reject(new Error(`[${endpoint}] Tempo limite excedido.`));
    xhr.send(formData);
  });
}

function uploadRawToServer(
  blob: Blob,
  filename: string,
  onProgress?: (percent: number, speedText?: string) => void
): Promise<{ downloadUrl: string; filename: string; size?: number }> {
  const endpoint = '/api/upload';
  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    xhr.setRequestHeader('x-filename', encodeURIComponent(filename));
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.timeout = 180000;

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        const percent = Math.min(99, Math.round((e.loaded / Math.max(1, e.total)) * 100));
        const elapsed = Math.max(0.1, (Date.now() - startTime) / 1000);
        const speedMb = e.loaded / (1024 * 1024) / elapsed;
        onProgress(percent, `${speedMb.toFixed(1)} MB/s`);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(parseXhrJsonSuccess(xhr, endpoint));
        } catch (err: any) {
          reject(err);
        }
      } else {
        reject(new Error(parseUploadError(xhr.status, xhr.responseText, endpoint)));
      }
    };
    xhr.onerror = () => reject(new Error(`[${endpoint}] Erro de conexão.`));
    xhr.ontimeout = () => reject(new Error(`[${endpoint}] Tempo limite excedido.`));
    xhr.send(blob);
  });
}

async function uploadBase64ToServer(
  blob: Blob,
  filename: string,
  mimeType: string,
  onProgress?: (percent: number, speedText?: string) => void
): Promise<{ downloadUrl: string; filename: string; size?: number }> {
  if (onProgress) onProgress(35, 'Enviando...');
  const dataBase64 = await blobToBase64(blob);
  const res = await apiFetchJson<{ downloadUrl: string; filename: string; size?: number }>(
    '/api/upload/base64',
    {
      method: 'POST',
      body: JSON.stringify({
        filename,
        mimeType: mimeType || blob.type || 'application/octet-stream',
        dataBase64,
      }),
    }
  );
  if (!res?.downloadUrl) {
    throw new Error('[/api/upload/base64] Resposta inválida do servidor.');
  }
  if (onProgress) onProgress(99, 'Concluindo...');
  return res;
}

async function uploadFileViaJsonChunks(
  file: Blob,
  filename: string,
  mimeType: string,
  onProgress?: (percent: number, speedText?: string) => void
): Promise<{ downloadUrl: string; filename: string; size?: number }> {
  const totalChunks = Math.max(1, Math.ceil(file.size / JSON_CHUNK_SIZE_BYTES));
  const initRes = await apiFetchJson<{ uploadId: string }>('/api/upload/init', {
    method: 'POST',
    body: JSON.stringify({
      filename,
      totalSize: file.size,
      totalChunks,
      mimeType: mimeType || 'application/octet-stream',
    }),
  });

  const startTime = Date.now();
  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
    const start = chunkIndex * JSON_CHUNK_SIZE_BYTES;
    const end = Math.min(file.size, start + JSON_CHUNK_SIZE_BYTES);
    const slice = file.slice(start, end);
    const dataBase64 = await blobToBase64(slice);

    let lastChunkErr: any = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await apiFetchJson('/api/upload/chunk-json', {
          method: 'POST',
          body: JSON.stringify({
            uploadId: initRes.uploadId,
            chunkIndex,
            dataBase64,
          }),
        });
        lastChunkErr = null;
        break;
      } catch (err: any) {
        lastChunkErr = err;
        await new Promise((r) => setTimeout(r, 400));
      }
    }
    if (lastChunkErr) throw lastChunkErr;

    if (onProgress) {
      const percent = Math.min(98, Math.round((end / Math.max(1, file.size)) * 100));
      const elapsed = Math.max(0.1, (Date.now() - startTime) / 1000);
      const speedMb = end / (1024 * 1024) / elapsed;
      onProgress(percent, `${speedMb.toFixed(1)} MB/s`);
    }
  }

  if (onProgress) onProgress(99, 'Finalizando...');
  const finalRes = await apiFetchJson<{ downloadUrl: string; filename: string; size?: number }>(
    '/api/upload/complete',
    {
      method: 'POST',
      body: JSON.stringify({
        uploadId: initRes.uploadId,
        filename,
        totalChunks,
      }),
    }
  );
  if (!finalRes?.downloadUrl) {
    throw new Error('[/api/upload/complete] Resposta inválida do servidor.');
  }
  return finalRes;
}

async function uploadSingleToServerFallback(
  blob: Blob,
  filename: string,
  mimeType: string,
  onProgress?: (percent: number, speedText?: string) => void
): Promise<{ downloadUrl: string; filename: string; size?: number }> {
  const errors: string[] = [];

  try {
    return await uploadMultipartToServer(blob, filename, mimeType, onProgress);
  } catch (err: any) {
    errors.push(String(err?.message || 'multipart erro'));
  }

  try {
    return await uploadRawToServer(blob, filename, onProgress);
  } catch (err: any) {
    errors.push(String(err?.message || 'raw erro'));
  }

  if (blob.size <= JSON_CHUNK_SIZE_BYTES) {
    try {
      return await uploadBase64ToServer(blob, filename, mimeType, onProgress);
    } catch (err: any) {
      errors.push(String(err?.message || 'base64 erro'));
    }
  }

  throw new Error(errors.join(' | '));
}

async function uploadBinaryToServerFallback(
  file: Blob,
  filename: string,
  mimeType: string,
  onProgress?: (percent: number, speedText?: string) => void
): Promise<{ downloadUrl: string; filename: string; size?: number }> {
  const errors: string[] = [];

  // Small/medium files: try standard multipart -> raw -> base64 first
  if (file.size <= 3.5 * 1024 * 1024) {
    try {
      return await uploadSingleToServerFallback(file, filename, mimeType, onProgress);
    } catch (err: any) {
      errors.push(String(err?.message || 'upload direto falhou'));
    }
    // Fall through to sub-1MB chunked JSON uploader (bypasses strict 1MB proxy limits)
    try {
      return await uploadFileViaJsonChunks(file, filename, mimeType, onProgress);
    } catch (err: any) {
      errors.push(String(err?.message || 'chunk-json falhou'));
      throw new Error(errors.join(' | '));
    }
  }

  // Larger files (videos / huge photos): try 2 MB raw binary chunks first
  try {
    const totalChunks = Math.ceil(file.size / CHUNK_SIZE_BYTES);
    const initRes = await apiFetchJson<{ uploadId: string }>('/api/upload/init', {
      method: 'POST',
      body: JSON.stringify({
        filename,
        totalSize: file.size,
        totalChunks,
        mimeType: mimeType || 'application/octet-stream',
      }),
    });

    const startTime = Date.now();
    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
      const start = chunkIndex * CHUNK_SIZE_BYTES;
      const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
      const slice = file.slice(start, end);

      const sendChunk = () =>
        new Promise<void>((resolve, reject) => {
          const endpoint = '/api/upload/chunk';
          const xhr = new XMLHttpRequest();
          xhr.open('POST', endpoint, true);
          xhr.setRequestHeader('x-upload-id', initRes.uploadId);
          xhr.setRequestHeader('x-chunk-index', String(chunkIndex));
          xhr.setRequestHeader('Content-Type', 'application/octet-stream');
          xhr.timeout = 180000;

          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable && onProgress) {
              const totalLoaded = start + e.loaded;
              const percent = Math.min(98, Math.round((totalLoaded / file.size) * 100));
              const elapsed = Math.max(0.1, (Date.now() - startTime) / 1000);
              const speedMb = totalLoaded / (1024 * 1024) / elapsed;
              onProgress(percent, `${speedMb.toFixed(1)} MB/s`);
            }
          };

          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve();
            } else {
              reject(new Error(parseUploadError(xhr.status, xhr.responseText, endpoint)));
            }
          };
          xhr.onerror = () => reject(new Error(`[${endpoint}] Erro de conexão.`));
          xhr.ontimeout = () => reject(new Error(`[${endpoint}] Tempo limite excedido.`));
          xhr.send(slice);
        });

      await sendChunk();
    }

    if (onProgress) onProgress(99, 'Finalizando...');
    const finalRes = await apiFetchJson<{ downloadUrl: string; filename: string; size?: number }>(
      '/api/upload/complete',
      {
        method: 'POST',
        body: JSON.stringify({
          uploadId: initRes.uploadId,
          filename,
          totalChunks,
        }),
      }
    );
    if (!finalRes?.downloadUrl) {
      throw new Error('[/api/upload/complete] Resposta inválida do servidor.');
    }
    return finalRes;
  } catch (err: any) {
    errors.push(String(err?.message || 'chunk binário falhou'));
  }

  // Fallback for large files/videos: sub-1MB chunked JSON base64
  try {
    return await uploadFileViaJsonChunks(file, filename, mimeType, onProgress);
  } catch (err: any) {
    errors.push(String(err?.message || 'chunk-json falhou'));
    throw new Error(errors.join(' | '));
  }
}

async function uploadToFirebaseStorage(
  blob: Blob,
  storagePath: string,
  mimeType: string,
  onProgress?: (percent: number, speedText?: string) => void
): Promise<string> {
  if (!auth.currentUser) {
    return Promise.reject(new Error('Sessão Firebase Auth inativa; usando envio direto para o servidor.'));
  }

  return new Promise((resolve, reject) => {
    const storageRef = ref(storage, storagePath);
    const task = uploadBytesResumable(storageRef, blob, {
      contentType: mimeType || 'application/octet-stream',
    });

    const startTime = Date.now();
    let settled = false;

    // Abort stall if Firebase Storage CORS or provisioning blocks the preflight for >7s with 0 bytes transferred
    const stallTimer = setTimeout(() => {
      if (!settled && task.snapshot.bytesTransferred === 0) {
        settled = true;
        try {
          task.cancel();
        } catch {}
        reject(new Error('Firebase Storage indisponível ou bloqueado por CORS.'));
      }
    }, 7000);

    task.on(
      'state_changed',
      (snapshot) => {
        if (snapshot.bytesTransferred > 0) {
          clearTimeout(stallTimer);
        }
        if (onProgress && snapshot.totalBytes > 0) {
          const percent = Math.min(99, Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          const elapsed = Math.max(0.1, (Date.now() - startTime) / 1000);
          const speedMb = snapshot.bytesTransferred / (1024 * 1024) / elapsed;
          onProgress(percent, `${speedMb.toFixed(1)} MB/s`);
        }
      },
      (err) => {
        clearTimeout(stallTimer);
        if (!settled) {
          settled = true;
          reject(err);
        }
      },
      async () => {
        clearTimeout(stallTimer);
        if (settled) return;
        settled = true;
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

async function resolveChunkedFirestoreBlob(chunkUri: string, fallbackMime = 'application/octet-stream'): Promise<Blob | null> {
  const fileId = chunkUri.replace('chunked://', '').trim();
  if (!fileId) return null;

  try {
    // 1. Check single document file_data/{fileId}
    const singleSnap = await getDoc(doc(db, 'file_data', fileId));
    if (singleSnap.exists()) {
      const data = singleSnap.data() as any;
      if (data?.dataUrl && typeof data.dataUrl === 'string' && data.dataUrl.startsWith('data:')) {
        const res = await fetch(data.dataUrl);
        return await res.blob();
      }
      if (data?.base64) {
        const byteChars = atob(data.base64);
        const byteNumbers = new Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i);
        return new Blob([new Uint8Array(byteNumbers)], { type: data.mimeType || fallbackMime });
      }
    }

    // 2. Query chunked docs in file_chunks where fileId == fileId
    const q = query(collection(db, 'file_chunks'), where('fileId', '==', fileId));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const parts = snap.docs
        .map((d) => d.data() as any)
        .sort((a, b) => (a.index ?? a.chunkIndex ?? 0) - (b.index ?? b.chunkIndex ?? 0));
      const fullBase64 = parts.map((p) => p.data || p.chunk || '').join('');
      if (fullBase64.startsWith('data:')) {
        const res = await fetch(fullBase64);
        return await res.blob();
      }
      const byteChars = atob(fullBase64);
      const byteNumbers = new Uint8Array(byteChars.length);
      for (let i = 0; i < byteChars.length; i++) byteNumbers[i] = byteChars.charCodeAt(i);
      return new Blob([byteNumbers], { type: parts[0]?.mimeType || fallbackMime });
    }
  } catch (err) {
    console.warn(`Could not resolve chunked Firestore file ${fileId}:`, err);
  }
  return null;
}

// ==========================================
// PRE-CONFIGURED TEAM / SESSION HELPERS
// ==========================================
// Authentication, password verification, password hashing, and super admin
// allowlisting (SUPER_ADMIN_EMAILS) are enforced strictly on the server.
const ELINES_SECRETARIA_EMAIL = 'elinesaraujo46@gmail.com';

type StoredUserRecord = User & {
  firestoreDocId?: string;
  passwordHash?: string;
  initialPasswordHash?: string;
  secretariaRoleAssigned?: boolean;
};

function sanitizeUserRecord(raw: StoredUserRecord): User {
  const {
    passwordHash: _ph,
    initialPasswordHash: _iph,
    firestoreDocId: _fid,
    secretariaRoleAssigned: _sra,
    ...rest
  } = raw;
  const firstAccessPending = Boolean(raw.firstAccessPending);
  return {
    ...rest,
    uid: raw.uid || raw.id || raw.firestoreDocId || '',
    id: raw.id || raw.uid || raw.firestoreDocId || '',
    firstAccessPending,
    passwordSetOnce: !firstAccessPending,
    mustChangePassword: false,
  };
}

async function applyElinesSecretariaMigration(
  record: StoredUserRecord,
  targetIds: string[]
): Promise<StoredUserRecord> {
  const clean = (record.email || '').trim().toLowerCase();
  if (
    clean === ELINES_SECRETARIA_EMAIL &&
    !record.secretariaRoleAssigned &&
    record.role !== 'secretaria'
  ) {
    const now = new Date().toISOString();
    const migrated: StoredUserRecord = {
      ...record,
      role: 'secretaria',
      roleLabel: 'Secretaria',
      canManageChurchPage: false,
      canManageFinances: true,
      secretariaRoleAssigned: true,
      updatedAt: now,
    };
    const uniqueIds = Array.from(new Set(targetIds.filter(Boolean)));
    await Promise.all(
      uniqueIds.map((docId) =>
        setDocById(
          'users',
          docId,
          {
            role: 'secretaria',
            roleLabel: 'Secretaria',
            canManageChurchPage: false,
            canManageFinances: true,
            secretariaRoleAssigned: true,
            updatedAt: now,
          },
          true
        ).catch(() => {})
      )
    );
    return migrated;
  }
  return record;
}

function pickCanonicalUserDoc(docs: { id: string; data: StoredUserRecord }[]): { id: string; data: StoredUserRecord } | null {
  if (docs.length === 0) return null;
  const nonLegacy = docs.find((d) => !d.id.startsWith('admin_') && !d.id.startsWith('user_'));
  return nonLegacy || docs[0];
}

async function findUserDocsByEmail(cleanEmail: string): Promise<{ id: string; data: StoredUserRecord }[]> {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs
    .filter((d) => ((d.data() as any)?.email || '').toLowerCase().trim() === cleanEmail)
    .map((d) => ({ id: d.id, data: d.data() as StoredUserRecord }));
}

// Hardcoded super admin privilege grants were removed from client code.
// Authoritative super admin emails come strictly from server env var SUPER_ADMIN_EMAILS.

function buildInitialRoster(now: string) {
  const groups = [
    {
      id: 'dept_pastores',
      name: 'Pastores',
      kind: 'ministerio' as AttendanceDepartmentKind,
      order: 1,
      roleTitle: 'Corpo Pastoral',
      members: ['Pr. Sobreiro', 'Pra. Fatima'],
    },
    {
      id: 'dept_diaconos',
      name: 'Diáconos',
      kind: 'ministerio' as AttendanceDepartmentKind,
      order: 2,
      roleTitle: 'Corpo Diaconal',
      members: [
        'Dc. Benedito',
        'Dca. Katia',
        'Dc. Charles',
        'Dca. Ivone',
        'Dca. Líder Sebastiana',
        'Dca. Líder Kélia',
        'Dca. Líder Cícera',
        'Dc. Líder Erick',
        'Dca. Líder Ingrid',
      ],
    },
    {
      id: 'dept_lideres',
      name: 'Líderes',
      kind: 'equipe' as AttendanceDepartmentKind,
      order: 3,
      roleTitle: 'Liderança',
      members: [
        'Líder Dulce',
        'Líder Lene',
        'Líder Jane',
        'Líder Francirema',
        'Líder Keylah',
        'Líder Felipe',
        'Líder Natã',
        'Líder Elines',
        'Líder Emilly',
        'Líder Isabele Cristina',
        'Líder Rayssa',
        'Líder Eldrinei',
        'Líder Eduardo Kyrk',
        'Líder Hudson',
      ],
    },
    {
      id: 'dept_louvor',
      name: 'Membros do louvor',
      kind: 'ministerio' as AttendanceDepartmentKind,
      order: 4,
      roleTitle: 'Ministério de Louvor',
      members: [
        'Diego',
        'Hildete',
        'Stelio',
        'Micilene',
        'Gabriele',
        'João Felipe',
        'W. Felipe',
        'Israel',
        'Angélica',
        'José',
        'Vinicius',
        'Eduardo Mateus',
        'Djanira',
      ],
    },
  ];

  const departments: AttendanceDepartment[] = [];
  const members: AttendanceMember[] = [];

  for (const g of groups) {
    departments.push({
      id: g.id,
      name: g.name,
      kind: g.kind,
      order: g.order,
      createdByUid: 'admin_pedro_martins',
      createdByName: 'Pedro Martins',
      createdAt: now,
      updatedAt: now,
    });

    g.members.forEach((memberName, idx) => {
      const memberId = `mem_${g.id}_${idx + 1}`;
      const memberCode = `PTB-MEM-${g.id.replace('dept_', '').toUpperCase()}-${String(idx + 1).padStart(2, '0')}`;
      members.push({
        id: memberId,
        departmentId: g.id,
        name: memberName,
        memberCode,
        roleTitle: g.roleTitle,
        congregation: 'IEADAM Petrópolis B',
        area: 'Sede / Geral',
        createdByUid: 'admin_pedro_martins',
        createdByName: 'Pedro Martins',
        createdAt: now,
        updatedAt: now,
      });
    });
  }

  return { departments, members };
}

let memorySessionUser: User | null = null;

function persistSessionUser(user: User) {
  memorySessionUser = user;
  try {
    localStorage.setItem('ptb_session_user', JSON.stringify(user));
  } catch {}
  try {
    sessionStorage.setItem('ptb_session_user', JSON.stringify(user));
  } catch {}
}

function clearSessionUser() {
  memorySessionUser = null;
  try {
    localStorage.removeItem('ptb_session_user');
  } catch {}
  try {
    sessionStorage.removeItem('ptb_session_user');
  } catch {}
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`TIMEOUT:${label}`));
    }, ms);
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

// ==========================================
// MAIN API OBJECT (FIREBASE + STORAGE FALLBACK)
// ==========================================
export const api = {
  // ==========================================
  // 1. FIREBASE AUTHENTICATION & PROFILE
  // ==========================================
  getCurrentSessionUser(): User | null {
    if (memorySessionUser) return memorySessionUser;
    try {
      const stored = localStorage.getItem('ptb_session_user');
      if (stored) {
        memorySessionUser = JSON.parse(stored) as User;
        return memorySessionUser;
      }
    } catch {}
    try {
      const sStored = sessionStorage.getItem('ptb_session_user');
      if (sStored) {
        memorySessionUser = JSON.parse(sStored) as User;
        return memorySessionUser;
      }
    } catch {}
    return null;
  },

  async getServerSessionUser(): Promise<User | null> {
    try {
      const res = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        if (res.status === 401) {
          return null;
        }
        return null;
      }
      const data = await res.json().catch(() => ({}));
      if (data?.user) {
        const sanitized = sanitizeUserRecord(data.user as StoredUserRecord);
        persistSessionUser(sanitized);
        return sanitized;
      }
      return null;
    } catch {
      return null;
    }
  },

  getEffectiveUser(): { uid: string; displayName: string; email: string; user?: User } {
    const fbUser = auth.currentUser;
    const session = api.getCurrentSessionUser();
    if (fbUser) {
      return {
        uid: fbUser.uid,
        displayName: session?.name || fbUser.displayName || fbUser.email || 'Usuário',
        email: fbUser.email || session?.email || '',
        user: session || undefined,
      };
    }
    if (session) {
      return {
        uid: session.uid,
        displayName: session.name || session.email || 'Usuário',
        email: session.email || '',
        user: session,
      };
    }
    return {
      uid: 'system_guest',
      displayName: 'Equipe PT-B',
      email: '',
    };
  },

  async resolveOrProvisionUserProfile(
    uid: string,
    email: string,
    displayName?: string,
    photoUrl?: string
  ): Promise<User> {
    const cleanEmail = email.trim().toLowerCase();
    const fbUid = auth.currentUser?.uid || uid;

    const ensureAuthMetadata = async (docId: string, user: User) => {
      const updates: Record<string, any> = {};
      if (fbUid && user.authUid !== fbUid) {
        updates.authUid = fbUid;
      }
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = new Date().toISOString();
        await setDocById('users', docId, { ...user, ...updates }, true).catch(() => {});
      }
      if (user.role === 'super_admin' && fbUid) {
        await setDocById(
          'admins',
          fbUid,
          { uid: fbUid, userDocUid: docId, email: user.email, updatedAt: new Date().toISOString() },
          true
        ).catch(() => {});
      }
    };

    // 1. Direct lookup by Firebase Auth UID / Document ID
    const direct = await getDocById<StoredUserRecord>('users', uid).catch(() => null);
    if (direct) {
      const migratedDirect = await applyElinesSecretariaMigration(direct, [uid]);
      const normalized = sanitizeUserRecord({
        ...migratedDirect,
        uid,
        id: uid,
        authUid: fbUid || migratedDirect.authUid,
        name: migratedDirect.name || displayName || cleanEmail || 'Membro',
        email: migratedDirect.email || cleanEmail,
        avatar: migratedDirect.avatar || photoUrl || '',
      });
      await ensureAuthMetadata(uid, normalized);
      persistSessionUser(normalized);
      return normalized;
    }

    // 2. Lookup across users collection by email (preferring canonical UID docs over legacy admin_/user_ docs)
    if (cleanEmail) {
      try {
        const matchedDocs = await findUserDocsByEmail(cleanEmail);
        const canonical = pickCanonicalUserDoc(matchedDocs);
        if (canonical) {
          const data = await applyElinesSecretariaMigration(
            canonical.data,
            matchedDocs.map((m) => m.id)
          );
          const targetUid = canonical.id || uid;
          const sanitized = sanitizeUserRecord({
            ...data,
            uid: targetUid,
            id: targetUid,
            authUid: fbUid || data.authUid,
            name: data.name || displayName || cleanEmail,
            email: cleanEmail,
            avatar: data.avatar || photoUrl || '',
            updatedAt: new Date().toISOString(),
          });
          await setDocById('users', targetUid, { ...sanitized }, true).catch(() => {});
          await ensureAuthMetadata(targetUid, sanitized);
          persistSessionUser(sanitized);
          return sanitized;
        }
      } catch (err) {
        console.warn('Email lookup in users failed:', err);
      }
    }

    throw new Error('Conta não cadastrada na equipe PT-B Mídia. Solicite acesso ao Super Administrador.');
  },

  async refreshSessionUser(uid: string, email: string): Promise<User | null> {
    const cleanEmail = email.trim().toLowerCase();
    try {
      let record: StoredUserRecord | null = null;
      let targetId = uid;

      if (uid) {
        record = await getDocById<StoredUserRecord>('users', uid).catch(() => null);
      }
      if (!record && cleanEmail) {
        const docs = await findUserDocsByEmail(cleanEmail);
        const canonical = pickCanonicalUserDoc(docs);
        if (canonical) {
          record = canonical.data;
          targetId = canonical.id;
        }
      }
      if (!record) return null;

      const migratedRecord = await applyElinesSecretariaMigration(record, [targetId]);
      const sanitized = sanitizeUserRecord({
        ...migratedRecord,
        uid: migratedRecord.uid || targetId,
        id: migratedRecord.id || targetId,
      });
      persistSessionUser(sanitized);
      return sanitized;
    } catch {
      return null;
    }
  },

  async loginWithEmail(email: string, pass: string): Promise<User> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !pass) {
      throw new Error('Informe seu e-mail e sua senha.');
    }

    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, pass);
      const fbUser = cred.user;
      const idToken = await fbUser.getIdToken();

      // Sync HttpOnly cookie with Express server (if available; gracefully skipped on static hosting like Vercel)
      let serverUser: User | null = null;
      try {
        const res = await fetch('/api/auth/firebase-session', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
        if (res.status === 403 || res.status === 401) {
          const payload = await res.json().catch(() => ({}));
          await signOut(auth).catch(() => {});
          clearSessionUser();
          throw new Error(
            payload?.error || 'Conta não autorizada na equipe PT-B Mídia. Procure o Super Administrador.'
          );
        }
        if (res.ok) {
          const payload = await res.json().catch(() => ({}));
          if (payload?.user) {
            serverUser = sanitizeUserRecord(payload.user as StoredUserRecord);
          }
        }
      } catch (serverErr: any) {
        if (
          serverErr?.message?.includes('não autorizada') ||
          serverErr?.message?.includes('não cadastrada') ||
          serverErr?.message?.includes('suspensa')
        ) {
          throw serverErr;
        }
      }

      // Resolve authoritative profile & role from Firestore (fallback to verified server session)
      let profile: User | null = null;
      try {
        profile = await api.resolveOrProvisionUserProfile(
          fbUser.uid,
          fbUser.email || cleanEmail,
          fbUser.displayName || undefined,
          fbUser.photoURL || undefined
        );
      } catch (profileErr: any) {
        if (serverUser) {
          profile = serverUser;
        } else {
          await signOut(auth).catch(() => {});
          clearSessionUser();
          throw profileErr;
        }
      }

      if (profile.status === 'blocked') {
        await api.logout();
        throw new Error('Sua conta foi suspensa temporariamente pelo Administrador.');
      }

      persistSessionUser(profile);
      return profile;
    } catch (err: any) {
      if (err?.code?.startsWith('auth/')) {
        throw new Error(translateAuthError(err));
      }
      throw new Error(err?.message || 'Falha ao entrar. Verifique seu e-mail e senha.');
    }
  },

  async sendPasswordReset(email: string): Promise<void> {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Informe um e-mail válido.');
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
    } catch (err: any) {
      throw new Error(translateAuthError(err));
    }
  },

  async updateOwnPassword(currentPassword: string, newPassword: string): Promise<void> {
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.email) {
      throw new Error('Você precisa estar conectado com sua conta do Firebase para alterar a senha.');
    }
    if (!currentPassword) {
      throw new Error('Informe sua senha atual.');
    }
    if (!newPassword || newPassword.length < 6) {
      throw new Error('A nova senha deve ter no mínimo 6 caracteres.');
    }
    try {
      const credential = EmailAuthProvider.credential(fbUser.email, currentPassword);
      await reauthenticateWithCredential(fbUser, credential);
      await updatePassword(fbUser, newPassword);
    } catch (err: any) {
      throw new Error(translateAuthError(err));
    }
  },

  async registerWithEmail(name: string, email: string, pass: string): Promise<User> {
    const cleanEmail = email.trim().toLowerCase();
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, pass);
      const profile = await api.resolveOrProvisionUserProfile(
        cred.user.uid,
        cleanEmail,
        name.trim()
      );
      persistSessionUser(profile);
      return profile;
    } catch (err: any) {
      if (err?.code?.startsWith('auth/')) {
        throw new Error(translateAuthError(err));
      }
      throw err;
    }
  },

  async logout(): Promise<void> {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    }).catch(() => {});
    clearSessionUser();
    await signOut(auth).catch(() => {});
  },

  async resetPassword(email: string): Promise<void> {
    await api.sendPasswordReset(email);
  },

  onAuthStateChanged(callback: (user: User | null) => void) {
    return firebaseOnAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        clearSessionUser();
        callback(null);
        return;
      }

      try {
        // Ensure Express server cookie stays synchronized with the logged-in Firebase user
        try {
          const idToken = await fbUser.getIdToken();
          const res = await fetch('/api/auth/firebase-session', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken }),
          });
          if (res.status === 403 || res.status === 401) {
            await signOut(auth).catch(() => {});
            clearSessionUser();
            callback(null);
            return;
          }
        } catch {}

        const profile = await api.resolveOrProvisionUserProfile(
          fbUser.uid,
          fbUser.email || '',
          fbUser.displayName || undefined,
          fbUser.photoURL || undefined
        );
        if (profile.status === 'blocked') {
          await api.logout();
          callback(null);
          return;
        }
        persistSessionUser(profile);
        callback(profile);
      } catch (err) {
        console.warn('Falha ao sincronizar perfil no Firebase:', err);
        const existing = api.getCurrentSessionUser();
        callback(existing && existing.status !== 'blocked' ? existing : null);
      }
    });
  },

  async getUserProfile(uid: string, fallbackEmail: string = ''): Promise<User> {
    const fbUser = auth.currentUser;
    const effectiveEmail = fallbackEmail.trim().toLowerCase() || fbUser?.email?.toLowerCase() || '';
    return await api.resolveOrProvisionUserProfile(
      uid,
      effectiveEmail,
      fbUser?.displayName || undefined,
      fbUser?.photoURL || undefined
    );
  },

  // ==========================================
  // 2. USER MANAGEMENT (FIREBASE AUTH + FIRESTORE)
  // ==========================================
  async getUsers(forceRefresh = false): Promise<User[]> {
    try {
      // Read directly from Firestore first so all team members & roles are always authoritative
      const list = await listColCached<StoredUserRecord>('users', 'users_snapshot', forceRefresh);
      let sourceList = list;

      if (!sourceList || sourceList.length === 0) {
        const serverRes = await fetch('/api/db/users', { credentials: 'same-origin' }).catch(() => null);
        if (serverRes?.ok) {
          const payload = await serverRes.json().catch(() => ({}));
          if (Array.isArray(payload?.items) && payload.items.length > 0) {
            sourceList = payload.items;
          }
        }
      }

      const byKey = new Map<string, { user: User; isLegacy: boolean; hasUidId: boolean }>();
      for (const raw of sourceList) {
        const docId = raw.firestoreDocId || raw.id || raw.uid || '';
        const migrated = await applyElinesSecretariaMigration(raw, docId ? [docId] : []);
        const item = sanitizeUserRecord(migrated);
        const key = (item.email || item.uid).toLowerCase().trim();
        if (!key) continue;
        const isLegacy = docId.startsWith('admin_') || docId.startsWith('user_');
        const hasUidId = Boolean(docId && item.uid && docId === item.uid && !isLegacy);
        const existing = byKey.get(key);
        if (
          !existing ||
          (existing.isLegacy && !isLegacy) ||
          (!existing.hasUidId && hasUidId)
        ) {
          byKey.set(key, { user: item, isLegacy, hasUidId });
        }
      }
      return Array.from(byKey.values()).map((entry) => entry.user);
    } catch (error) {
      console.warn('Could not list users:', error);
      const current = api.getCurrentSessionUser();
      return current ? [current] : [];
    }
  },

  async createTeamUser(data: {
    name: string;
    email: string;
    role: UserRole;
    password?: string;
    avatar?: string;
  }): Promise<{ user: User; createdInAuth: boolean; resetEmailSent: boolean }> {
    const cleanEmail = data.email.trim().toLowerCase();
    const cleanName = data.name.trim();
    const cleanPassword = String(data.password || '').trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Informe um e-mail válido para o novo membro.');
    }
    if (!cleanName) {
      throw new Error('Informe o nome completo do novo membro.');
    }
    if (cleanPassword && cleanPassword.length < 6) {
      throw new Error('A senha inicial deve ter no mínimo 6 caracteres.');
    }

    const roleLabels: Record<UserRole, string> = {
      super_admin: 'Super Administrador',
      media_admin: 'Administrador de Mídia',
      media_member: 'Membro da Mídia',
      secretaria: 'Secretaria',
    };

    const existingDocs = await findUserDocsByEmail(cleanEmail).catch(() => []);
    const existingCanonical = pickCanonicalUserDoc(existingDocs);
    let resolvedUid = existingCanonical?.id || `member_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    let createdInAuth = false;
    let resetEmailSent = false;

    // If admin provided an initial password, create the account directly in Firebase Auth using a secondary app so admin stays signed in
    if (cleanPassword) {
      const secondaryAppName = `ptb_create_user_${Date.now()}`;
      const secondaryApp = createSecondaryAuthApp(secondaryAppName);
      try {
        const { getAuth } = await import('firebase/auth');
        const secondaryAuth = getAuth(secondaryApp);
        const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, cleanPassword);
        resolvedUid = cred.user.uid;
        createdInAuth = true;
        await signOut(secondaryAuth).catch(() => {});
      } catch (err: any) {
        if (err?.code === 'auth/email-already-in-use') {
          // User already exists in Firebase Auth — keep existing UID if known and just register/update role in Firestore
          createdInAuth = false;
        } else {
          throw new Error(translateAuthError(err));
        }
      } finally {
        await deleteApp(secondaryApp).catch(() => {});
      }
    } else {
      // No password entered -> send a Firebase password setup/reset link best-effort
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        resetEmailSent = true;
      } catch {
        resetEmailSent = false;
      }
    }

    const now = new Date().toISOString();
    const profilePayload: Record<string, any> = {
      uid: resolvedUid,
      id: resolvedUid,
      name: cleanName,
      email: cleanEmail,
      role: data.role,
      roleLabel: roleLabels[data.role],
      avatar: data.avatar || existingCanonical?.data?.avatar || '',
      status: 'active',
      canManageChurchPage: data.role === 'super_admin' || data.role === 'media_admin',
      canManageFinances:
        data.role === 'super_admin' || data.role === 'media_admin' || data.role === 'secretaria',
      secretariaRoleAssigned: true,
      firstAccessPending: false,
      passwordSetOnce: true,
      mustChangePassword: false,
      createdAt: existingCanonical?.data?.createdAt || now,
      updatedAt: now,
    };

    // Save strictly to Firestore (never storing passwords or password hashes!)
    await setDocById('users', resolvedUid, profilePayload, true);
    if (data.role === 'super_admin') {
      await setDocById('admins', resolvedUid, { uid: resolvedUid, email: cleanEmail, updatedAt: now }, true).catch(() => {});
    }
    // Mirror to Express server best-effort
    await putServerDoc('users', resolvedUid, profilePayload, true).catch(() => {});
    invalidateCachedEntry('users_snapshot');

    return {
      user: sanitizeUserRecord(profilePayload as StoredUserRecord),
      createdInAuth,
      resetEmailSent,
    };
  },

  async resetTeamUserPassword(_uid: string, email?: string): Promise<void> {
    if (!email) {
      throw new Error('E-mail do membro não encontrado.');
    }
    await api.sendPasswordReset(email);
  },

  async updateUserRole(uid: string, role: UserRole): Promise<void> {
    const roleLabels: Record<UserRole, string> = {
      super_admin: 'Super Administrador',
      media_admin: 'Administrador de Mídia',
      media_member: 'Membro da Mídia',
      secretaria: 'Secretaria',
    };
    const now = new Date().toISOString();
    const docData = await getDocById<StoredUserRecord>('users', uid).catch(() => null);
    const matched = docData?.email
      ? await findUserDocsByEmail(docData.email.trim().toLowerCase()).catch(() => [])
      : [];
    const targetIds = new Set<string>([uid, ...matched.map((m) => m.id)]);

    for (const targetId of targetIds) {
      await updateDocById('users', targetId, {
        role,
        roleLabel: roleLabels[role],
        canManageChurchPage: role === 'super_admin' || role === 'media_admin',
        canManageFinances:
          role === 'super_admin' || role === 'media_admin' || role === 'secretaria',
        secretariaRoleAssigned: true,
        updatedAt: now,
      }).catch(() => {});
    }

    if (role === 'super_admin') {
      await setDocById('admins', uid, { uid, updatedAt: now }, true);
    } else {
      await deleteDocById('admins', uid).catch(() => {});
    }
    invalidateCachedEntry('users_snapshot');
  },

  async setUserStatus(uid: string, status: 'active' | 'blocked'): Promise<void> {
    const now = new Date().toISOString();
    const docData = await getDocById<StoredUserRecord>('users', uid).catch(() => null);
    const matched = docData?.email
      ? await findUserDocsByEmail(docData.email.trim().toLowerCase()).catch(() => [])
      : [];
    const targetIds = new Set<string>([uid, ...matched.map((m) => m.id)]);

    for (const targetId of targetIds) {
      await updateDocById('users', targetId, {
        status,
        updatedAt: now,
      }).catch(() => {});
    }
    invalidateCachedEntry('users_snapshot');
  },

  async updateUserChurchPermission(uid: string, canManageChurchPage: boolean): Promise<void> {
    const now = new Date().toISOString();
    const docData = await getDocById<StoredUserRecord>('users', uid).catch(() => null);
    const matched = docData?.email
      ? await findUserDocsByEmail(docData.email.trim().toLowerCase()).catch(() => [])
      : [];
    const targetIds = new Set<string>([uid, ...matched.map((m) => m.id)]);

    for (const targetId of targetIds) {
      await updateDocById('users', targetId, {
        canManageChurchPage,
        updatedAt: now,
      }).catch(() => {});
    }
    invalidateCachedEntry('users_snapshot');
  },

  async deleteTeamUser(uid: string): Promise<void> {
    const docData = await getDocById<StoredUserRecord>('users', uid).catch(() => null);
    if (docData?.role === 'super_admin' && docData?.status !== 'blocked') {
      const allUsers = await api.getUsers(true).catch(() => []);
      const activeSuperAdmins = allUsers.filter(
        (u) => u.role === 'super_admin' && u.status !== 'blocked'
      );
      if (activeSuperAdmins.length <= 1) {
        throw new Error('Não é possível remover o último Super Administrador ativo.');
      }
    }
    const matched = docData?.email
      ? await findUserDocsByEmail(docData.email.trim().toLowerCase()).catch(() => [])
      : [];
    const targetIds = new Set<string>([uid, ...matched.map((m) => m.id)]);

    for (const targetId of targetIds) {
      await deleteDocById('users', targetId).catch(() => {});
      await deleteDocById('admins', targetId).catch(() => {});
      await deleteServerDoc('users', targetId).catch(() => {});
    }
    invalidateCachedEntry('users_snapshot');
  },

  async createUser(data: { name: string; email: string; role: UserRole; password?: string; avatar?: string; status?: 'active' | 'blocked' }): Promise<User> {
    const result = await api.createTeamUser({
      name: data.name,
      email: data.email,
      role: data.role,
      password: data.password,
      avatar: data.avatar,
    });
    return result.user;
  },

  async updateUser(uid: string, updates: Partial<User>): Promise<void> {
    if (updates.role) {
      await api.updateUserRole(uid, updates.role);
    }
    if (updates.status) {
      await api.setUserStatus(uid, updates.status);
    }
    if (updates.name || updates.avatar) {
      const now = new Date().toISOString();
      const docData = await getDocById<StoredUserRecord>('users', uid).catch(() => null);
      const matched = docData?.email
        ? await findUserDocsByEmail(docData.email.trim().toLowerCase()).catch(() => [])
        : [];
      const targetIds = new Set<string>([uid, ...matched.map((m) => m.id)]);
      for (const targetId of targetIds) {
        await updateDocById('users', targetId, {
          ...(updates.name ? { name: updates.name } : {}),
          ...(updates.avatar ? { avatar: updates.avatar } : {}),
          updatedAt: now,
        }).catch(() => {});
      }
    }
  },

  async uploadAvatar(file: File): Promise<string> {
    try {
      return await uploadToFirebaseStorage(
        file,
        `avatars/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_')}`,
        file.type || 'image/jpeg'
      );
    } catch (fbErr) {
      console.warn('Avatar upload via Firebase Storage fallback:', fbErr);
    }

    try {
      const res = await uploadBinaryToServerFallback(
        file,
        `avatar_${Date.now()}_${file.name}`,
        file.type || 'image/jpeg'
      );
      if (res?.downloadUrl) return res.downloadUrl;
    } catch (err) {
      console.warn('Upload de avatar via API falhou, usando canvas fallback:', err);
    }

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxDim = 360;
          let w = img.width;
          let h = img.height;
          if (w > h) {
            if (w > maxDim) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            }
          } else {
            if (h > maxDim) {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.88));
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    });
  },

  async deleteUser(uid: string): Promise<void> {
    return api.deleteTeamUser(uid);
  },

  // ==========================================
  // 3. FIREBASE STORAGE & FIRESTORE FILES
  // ==========================================
  async uploadFile(
    file: File,
    options: { folderId?: string | null; eventId?: string | null; tags?: string[] } = {},
    onProgress?: (progress: number, speedText?: string) => void
  ): Promise<FileRecord> {
    if (!options.eventId) {
      throw new Error('Novos envios de arquivos para o drive do site estão desativados.');
    }
    const currentUser = api.getEffectiveUser();

    const fileId = `file_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const category = detectMediaCategory(file.name, file.type);
    const technicalInfo = await getMediaTechnicalInfo(file);
    const resolution = technicalInfo.resolution;
    const duration =
      technicalInfo.duration || (category === 'video' ? 'Original' : category === 'audio' ? 'Master' : null);

    let generatedThumb: string | null = null;
    try {
      generatedThumb = await createFileThumbnail(file);
    } catch (thumbErr) {
      console.warn('Thumbnail generation note:', thumbErr);
    }

    const safeFileName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_');
    let storagePath = `media/${fileId}_${safeFileName}`;
    let downloadUrl = '';
    let engineLabel = 'Firebase Storage';
    let driveFileId: string | null = null;
    let driveMimeType: string | null = null;
    let driveSize: number | null = null;
    let thumbnailDriveFileId: string | null = null;
    let resolvedSize = file.size;
    let resolvedMime = file.type || 'application/octet-stream';
    let resolvedName = file.name;

    let driveConnected = false;
    try {
      const driveStatus = await fetchDriveStatus();
      driveConnected = Boolean(driveStatus?.connected);
    } catch {}

    if (driveConnected) {
      let allFoldersForChain: Folder[] = [];
      let folderChain = [] as ReturnType<typeof buildFolderAncestorChain>;
      if (options.folderId) {
        allFoldersForChain = await listColCached<Folder>('folders', 'folders_snapshot').catch(
          () => []
        );
        if (!allFoldersForChain.some((f) => f.id === options.folderId)) {
          invalidateCachedEntry('folders_snapshot');
          allFoldersForChain = await listColCached<Folder>('folders', 'folders_snapshot').catch(
            () => []
          );
        }
        folderChain = buildFolderAncestorChain(options.folderId, allFoldersForChain);
      }

      const driveRes = await uploadBlobToDriveResumable(
        file,
        {
          name: file.name,
          mimeType: resolvedMime,
          ptbFileId: fileId,
          folderChain,
          caller: { uid: currentUser.uid, email: currentUser.email },
        },
        onProgress
      );
      if (driveRes.resolvedFolders) {
        await persistResolvedDriveFolders(driveRes.resolvedFolders, allFoldersForChain);
      }
      if (!driveRes.driveFileId || driveRes.size !== file.size) {
        throw new Error(
          `Envio ao Google Drive marcado como falho: tamanho divergente (original ${file.size} bytes, Drive ${driveRes.size ?? -1} bytes).`
        );
      }
      driveFileId = driveRes.driveFileId;
      driveMimeType = driveRes.mimeType || resolvedMime;
      driveSize = driveRes.size;
      resolvedSize = driveSize;
      resolvedMime = driveMimeType;
      resolvedName = driveRes.name || file.name;
      storagePath = `gdrive://${driveFileId}`;
      downloadUrl = `/api/files/${fileId}/download`;
      engineLabel = 'Google Drive (PT-B Mídia)';
    } else {
      try {
        downloadUrl = await uploadToFirebaseStorage(
          file,
          storagePath,
          resolvedMime,
          onProgress
        );
      } catch (storageErr) {
        console.warn('Firebase Storage falhou (usando fallback local em partes):', storageErr);
        const serverRes = await uploadBinaryToServerFallback(
          file,
          file.name,
          resolvedMime,
          onProgress
        );
        downloadUrl = serverRes.downloadUrl;
        storagePath = `/uploads/${serverRes.filename}`;
        engineLabel = 'Servidor Fallback + Firestore';
      }
    }

    if (onProgress) onProgress(100, 'Concluído');

    let finalThumb: string | null = generatedThumb;
    if (driveConnected && generatedThumb && generatedThumb.startsWith('data:')) {
      try {
        const thumbBlob = dataUrlToBlob(generatedThumb, 'image/jpeg');
        const thumbRes = await uploadBlobToDriveResumable(thumbBlob, {
          name: buildThumbnailFileName(fileId, file.name, thumbBlob.type || 'image/jpeg'),
          mimeType: thumbBlob.type || 'image/jpeg',
          isThumbnail: true,
          caller: { uid: currentUser.uid, email: currentUser.email },
        });
        if (thumbRes.size !== thumbBlob.size) {
          throw new Error(
            `Tamanho da miniatura divergiu no Drive (${thumbRes.size} vs ${thumbBlob.size} bytes).`
          );
        }
        thumbnailDriveFileId = thumbRes.driveFileId;
        finalThumb = `/api/drive/stream/${thumbRes.driveFileId}`;
      } catch (thumbErr) {
        console.warn('Miniatura não enviada para a pasta de miniaturas no Drive:', thumbErr);
      }
    }

    if (!finalThumb) {
      if (driveFileId && (category === 'photo' || category === 'art')) {
        finalThumb = `/api/files/${fileId}/download?inline=1`;
      } else if (downloadUrl.startsWith('data:image/')) {
        finalThumb = downloadUrl;
      } else if (
        (downloadUrl.startsWith('http') || downloadUrl.startsWith('/uploads/')) &&
        (category === 'photo' || category === 'art')
      ) {
        finalThumb = downloadUrl;
      }
    }

    const newRecord: FileRecord = {
      id: fileId,
      name: resolvedName,
      originalName: file.name,
      extension: ext,
      mimeType: resolvedMime,
      size: resolvedSize,
      type: category,
      storagePath,
      storageKey: storagePath,
      downloadUrl,
      thumbnailUrl: finalThumb || null,
      ...(driveFileId
        ? {
            driveFileId,
            driveMimeType,
            driveSize,
            migratedToDriveAt: new Date().toISOString(),
          }
        : {}),
      ...(thumbnailDriveFileId ? { thumbnailDriveFileId } : {}),
      folderId: options.folderId || null,
      eventId: options.eventId || null,
      ownerUid: currentUser.uid,
      ownerName: currentUser.displayName || currentUser.email || 'Membro da Mídia',
      userName: currentUser.displayName || currentUser.email || 'Membro da Mídia',
      isFavorite: false,
      inTrash: false,
      trashedAt: null,
      tags: options.tags && options.tags.length > 0 ? options.tags : ['recente', category],
      resolution: resolution || null,
      duration,
      metadata: {
        uploadedAt: new Date().toISOString(),
        engine: engineLabel,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await setDocById('files', fileId, newRecord);
    upsertInCachedPage('files_page_50', newRecord, 50);
    upsertInCachedList('files_snapshot', newRecord, true);

    await api.addActivity({
      userId: currentUser.uid,
      userName: currentUser.displayName || currentUser.email || 'Membro da Mídia',
      action: 'upload',
      actionLabel: `Upload de ${category === 'photo' ? 'foto' : category === 'video' ? 'vídeo' : category === 'art' ? 'arte gráfica' : category === 'audio' ? 'áudio' : 'documento'} original`,
      targetType: 'file',
      targetName: file.name,
      details: `${(file.size / (1024 * 1024)).toFixed(2)} MB · ${engineLabel}`,
    });

    return newRecord;
  },

  async getFilesPage(options: {
    pageSize?: number;
    cursor?: string | null;
    forceRefresh?: boolean;
  } = {}): Promise<PaginatedResult<FileRecord>> {
    const page = await listColPage<FileRecord>('files', {
      pageSize: options.pageSize || 50,
      cursor: options.cursor || null,
      cacheKey: 'files_page_50',
      forceRefresh: options.forceRefresh,
    });
    return {
      ...page,
      items: page.items.map((f) => ({
        ...f,
        id: f.id,
        storageKey: f.storagePath,
        userName: f.ownerName,
      })),
    };
  },

  async getAllFilesForAdmin(forceRefresh = false): Promise<FileRecord[]> {
    const items = await listColCached<FileRecord>('files', 'files_snapshot', forceRefresh);
    return items.map((f) => ({
      ...f,
      id: f.id,
      storageKey: f.storagePath,
      userName: f.ownerName,
    }));
  },

  subscribeAllFiles(callback: (files: FileRecord[]) => void): () => void {
    return subscribeCollection<FileRecord>('files', (items) => {
      const mapped = items.map((f) => ({
        ...f,
        id: f.id,
        storageKey: f.storagePath,
        userName: f.ownerName,
      }));
      setCachedEntry('files_snapshot', mapped);
      callback(mapped);
    });
  },

  subscribeAllFolders(callback: (folders: Folder[]) => void): () => void {
    return subscribeCollection<Folder>('folders', (items) => {
      setCachedEntry('folders_snapshot', items);
      callback(items);
    });
  },

  subscribeAllEvents(callback: (events: ChurchEvent[]) => void): () => void {
    return subscribeCollection<ChurchEvent>('events', (items) => {
      setCachedEntry('events_snapshot', items);
      callback(items);
    });
  },

  async getFiles(params: {
    type?: string;
    folderId?: string | null;
    eventId?: string | null;
    isFavorite?: boolean;
    inTrash?: boolean;
    tag?: string;
    search?: string;
    sort?: string;
    order?: 'asc' | 'desc';
  } = {}): Promise<FileRecord[]> {
    try {
      let list = (await listColCached<FileRecord>('files', 'files_snapshot')).map((f) => ({
        ...f,
        storageKey: f.storagePath,
        userName: f.ownerName,
      }));

      if (params.inTrash === true) {
        list = list.filter((f) => f.inTrash === true);
      } else {
        list = list.filter((f) => !f.inTrash);
      }

      if (params.type && params.type !== 'all') {
        list = list.filter((f) => f.type === params.type);
      }

      if (params.folderId !== undefined) {
        if (params.folderId === 'root' || params.folderId === null) {
          list = list.filter((f) => !f.folderId);
        } else if (params.folderId !== 'all') {
          list = list.filter((f) => f.folderId === params.folderId);
        }
      }

      if (params.eventId && params.eventId !== 'all') {
        list = list.filter((f) => f.eventId === params.eventId);
      }

      if (params.isFavorite === true) {
        list = list.filter((f) => f.isFavorite === true);
      }

      if (params.tag) {
        const t = params.tag.toLowerCase();
        list = list.filter((f) => f.tags && f.tags.map((x) => x.toLowerCase()).includes(t));
      }

      if (params.search) {
        const q = params.search.toLowerCase();
        list = list.filter(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            (f.ownerName || '').toLowerCase().includes(q) ||
            (f.tags && f.tags.some((t) => t.toLowerCase().includes(q))) ||
            (f.extension || '').toLowerCase().includes(q)
        );
      }

      const sortKey = params.sort || 'date';
      const isAsc = params.order === 'asc';
      list.sort((a, b) => {
        if (sortKey === 'name') return (isAsc ? 1 : -1) * a.name.localeCompare(b.name);
        if (sortKey === 'size') return (isAsc ? 1 : -1) * (a.size - b.size);
        if (sortKey === 'type') return (isAsc ? 1 : -1) * a.type.localeCompare(b.type);
        return (isAsc ? 1 : -1) * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      });

      return list;
    } catch (error) {
      console.warn('Could not list files:', error);
      return [];
    }
  },

  async updateFile(id: string, updates: Partial<FileRecord>): Promise<FileRecord> {
    const currentUser = api.getEffectiveUser();
    const cachedPrev = findInCachedFiles(id);
    const needsRemotePrev =
      !cachedPrev && (updates.name !== undefined || updates.folderId !== undefined);
    const prevFile = cachedPrev || (needsRemotePrev ? await getDocById<FileRecord>('files', id).catch(() => null) : null);
    const now = new Date().toISOString();

    await updateDocById('files', id, {
      ...updates,
      updatedAt: now,
    });
    patchInCachedPage<FileRecord>('files_page_50', id, { ...updates, updatedAt: now });
    patchInCachedList<FileRecord>('files_snapshot', id, { ...updates, updatedAt: now });

    const nameChanged =
      updates.name !== undefined && prevFile && updates.name !== prevFile.name;
    const folderChanged =
      updates.folderId !== undefined && prevFile && updates.folderId !== prevFile.folderId;

    let syncedDriveFileId = updates.driveFileId ?? prevFile?.driveFileId;

    if (prevFile && (nameChanged || folderChanged)) {
      try {
        const allFolders = folderChanged
          ? await listColCached<Folder>('folders', 'folders_snapshot').catch(() => [])
          : [];
        const targetFolderId =
          updates.folderId !== undefined ? updates.folderId : prevFile.folderId;
        const folderChain = targetFolderId
          ? buildFolderAncestorChain(targetFolderId, allFolders)
          : [];

        const syncRes = await syncDriveFileRemote(
          {
            siteFileId: id,
            driveFileId: updates.driveFileId ?? prevFile.driveFileId,
            action: folderChanged ? 'move' : 'rename',
            ...(nameChanged ? { name: updates.name } : {}),
            ...(folderChanged ? { folderChain } : {}),
          },
          { uid: currentUser.uid, email: currentUser.email }
        );
        if (syncRes.connected && syncRes.resolvedFolders) {
          await persistResolvedDriveFolders(syncRes.resolvedFolders, allFolders);
        }
        if (syncRes.connected && syncRes.driveFileId && !prevFile.driveFileId) {
          syncedDriveFileId = syncRes.driveFileId;
          await updateDocById('files', id, { driveFileId: syncRes.driveFileId }).catch(() => {});
          patchInCachedPage<FileRecord>('files_page_50', id, { driveFileId: syncRes.driveFileId });
          patchInCachedList<FileRecord>('files_snapshot', id, { driveFileId: syncRes.driveFileId });
        }
      } catch (err) {
        console.warn('Aviso ao espelhar alteração de arquivo no Drive:', err);
      }

      if (folderChanged) {
        const targetFolder = updates.folderId ? findInCachedFolders(updates.folderId) : null;
        await api.addActivity({
          userId: currentUser.uid,
          userName: currentUser.displayName,
          action: 'move',
          actionLabel: 'Moveu arquivo de pasta',
          targetType: 'file',
          targetName: updates.name || prevFile.name,
          details: targetFolder ? `Destino: ${targetFolder.name}` : 'Destino: Raiz',
        });
      }
    }

    const updatedBase = prevFile
      ? ({ ...prevFile, ...updates, ...(syncedDriveFileId ? { driveFileId: syncedDriveFileId } : {}), updatedAt: now } as FileRecord)
      : await getDocById<FileRecord>('files', id);
    if (!updatedBase) throw new Error('Arquivo não encontrado');
    return {
      ...updatedBase,
      storageKey: updatedBase.storagePath,
      userName: updatedBase.ownerName,
    };
  },

  async trashFile(id: string, permanent: boolean = false): Promise<void> {
    const currentUser = api.getEffectiveUser();
    const file = findInCachedFiles(id) || (await getDocById<FileRecord>('files', id));
    if (!file) return;

    // Regra rígida: nunca excluir definitivamente no Google Drive (sempre apenas trashed=true)
    await syncDriveFileRemote(
      {
        siteFileId: id,
        driveFileId: file.driveFileId,
        action: 'trash',
      },
      { uid: currentUser.uid, email: currentUser.email }
    ).catch((err) => {
      console.warn('Aviso ao enviar arquivo para lixeira do Drive:', err);
    });

    if (permanent) {
      if (
        file.storagePath &&
        !file.storagePath.startsWith('/uploads/') &&
        !file.storagePath.startsWith('gdrive://') &&
        !file.storagePath.startsWith('chunked://')
      ) {
        try {
          await deleteObject(ref(storage, file.storagePath));
        } catch {}
      }
      await deleteDocById('file_data', id).catch(() => {});
      await deleteDocById('files', id);
      removeFromCachedPage<FileRecord>('files_page_50', id);
      removeFromCachedList<FileRecord>('files_snapshot', id);
      await api.addActivity({
        userId: currentUser.uid,
        userName: currentUser.displayName,
        action: 'delete',
        actionLabel: 'Excluiu arquivo permanentemente',
        targetType: 'file',
        targetName: file.name,
        details: 'Arquivo removido do catálogo (preservado na lixeira do Drive)',
      });
    } else {
      const now = new Date().toISOString();
      await updateDocById('files', id, {
        inTrash: true,
        trashedAt: now,
        updatedAt: now,
      });
      patchInCachedPage<FileRecord>('files_page_50', id, {
        inTrash: true,
        trashedAt: now,
        updatedAt: now,
      });
      patchInCachedList<FileRecord>('files_snapshot', id, {
        inTrash: true,
        trashedAt: now,
        updatedAt: now,
      });
      await api.addActivity({
        userId: currentUser.uid,
        userName: currentUser.displayName,
        action: 'delete',
        actionLabel: 'Moveu arquivo para a Lixeira',
        targetType: 'file',
        targetName: file.name,
        details: 'Preservado com segurança na lixeira',
      });
    }
  },

  async restoreFile(id: string): Promise<void> {
    const currentUser = api.getEffectiveUser();
    const file = findInCachedFiles(id) || (await getDocById<FileRecord>('files', id));
    const now = new Date().toISOString();

    await updateDocById('files', id, {
      inTrash: false,
      trashedAt: null,
      updatedAt: now,
    });
    patchInCachedPage<FileRecord>('files_page_50', id, {
      inTrash: false,
      trashedAt: null,
      updatedAt: now,
    });
    patchInCachedList<FileRecord>('files_snapshot', id, {
      inTrash: false,
      trashedAt: null,
      updatedAt: now,
    });

    let allFolders: Folder[] = [];
    if (file?.folderId) {
      allFolders = await listColCached<Folder>('folders', 'folders_snapshot').catch(() => []);
      const folder = allFolders.find((f) => f.id === file.folderId) || null;
      if (folder?.inTrash) {
        await updateDocById('folders', file.folderId, {
          inTrash: false,
          trashedAt: null,
          updatedAt: now,
        }).catch(() => {});
        patchInCachedList<Folder>('folders_snapshot', file.folderId, {
          inTrash: false,
          trashedAt: null,
          updatedAt: now,
        });
      }
    }

    if (file) {
      const folderChain = file.folderId
        ? buildFolderAncestorChain(file.folderId, allFolders)
        : [];
      const syncRes = await syncDriveFileRemote(
        {
          siteFileId: id,
          driveFileId: file.driveFileId,
          action: 'restore',
          folderChain,
        },
        { uid: currentUser.uid, email: currentUser.email }
      ).catch(() => ({ connected: false as const }));
      if (syncRes.connected && 'resolvedFolders' in syncRes && syncRes.resolvedFolders) {
        await persistResolvedDriveFolders(syncRes.resolvedFolders, allFolders);
      }
    }
  },

  async batchFiles(action: string, fileIds: string[], targetFolderId?: string): Promise<void> {
    for (const id of fileIds) {
      if (action === 'trash') await api.trashFile(id, false);
      if (action === 'restore') await api.restoreFile(id);
      if (action === 'delete_permanent') await api.trashFile(id, true);
      if (action === 'favorite') await api.updateFile(id, { isFavorite: true });
      if (action === 'move') await api.updateFile(id, { folderId: targetFolderId || null });
    }
  },

  // ==========================================
  // 4. FOLDERS
  // ==========================================
  async getFolders(inTrash = false, forceRefresh = false): Promise<Folder[]> {
    try {
      const list = await listColCached<Folder>('folders', 'folders_snapshot', forceRefresh);
      return list.filter((f) => (inTrash ? f.inTrash === true : !f.inTrash));
    } catch (error) {
      console.warn('Could not list folders:', error);
      return [];
    }
  },

  async getAllFolders(forceRefresh = false): Promise<Folder[]> {
    try {
      return await listColCached<Folder>('folders', 'folders_snapshot', forceRefresh);
    } catch (error) {
      console.warn('Could not list all folders:', error);
      return [];
    }
  },

  async createFolder(name: string, parentId: string | null = null, color = '#D97706'): Promise<Folder> {
    const currentUser = api.getEffectiveUser();
    const folderId = `fld_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();
    const folder: Folder = {
      id: folderId,
      name: name.trim(),
      parentId: parentId || null,
      color,
      ownerUid: currentUser.uid,
      isFavorite: false,
      inTrash: false,
      driveFolderId: null,
      driveSyncPending: true,
      driveSyncedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    try {
      const allFolders = await listColCached<Folder>('folders', 'folders_snapshot').catch(() => []);
      const chain = buildFolderAncestorChain(null, allFolders, folder);
      const syncRes = await ensureDriveFolderChainRemote(chain, {
        uid: currentUser.uid,
        email: currentUser.email,
      });
      if (syncRes.connected) {
        const createdDriveId =
          syncRes.leafDriveFolderId || syncRes.resolvedFolders?.[folderId] || null;
        if (createdDriveId) {
          folder.driveFolderId = createdDriveId;
          folder.driveSyncPending = false;
          folder.driveSyncedAt = new Date().toISOString();
        }
        if (syncRes.resolvedFolders) {
          await persistResolvedDriveFolders(syncRes.resolvedFolders, allFolders);
        }
      }
    } catch (err) {
      console.warn('Drive desconectado ou indisponível ao criar pasta (marcada como driveSyncPending):', err);
    }

    await setDocById('folders', folderId, folder);
    upsertInCachedList<Folder>('folders_snapshot', folder, true);
    return folder;
  },

  async updateFolder(id: string, updates: Partial<Folder>): Promise<void> {
    const currentUser = api.getEffectiveUser();
    const prevFolder = findInCachedFolders(id) || (await getDocById<Folder>('folders', id).catch(() => null));
    const now = new Date().toISOString();
    const nextUpdates: Partial<Folder> = {
      ...updates,
      updatedAt: now,
    };

    const nameChanged =
      updates.name !== undefined && prevFolder && updates.name.trim() !== prevFolder.name;
    const parentChanged =
      updates.parentId !== undefined && prevFolder && updates.parentId !== prevFolder.parentId;

    await updateDocById('folders', id, nextUpdates);
    patchInCachedList<Folder>('folders_snapshot', id, nextUpdates);

    if (prevFolder && (nameChanged || parentChanged)) {
      try {
        const allFolders = await listColCached<Folder>('folders', 'folders_snapshot').catch(
          () => []
        );
        const caller = { uid: currentUser.uid, email: currentUser.email };

        if (parentChanged) {
          const targetParentChain = updates.parentId
            ? buildFolderAncestorChain(updates.parentId, allFolders)
            : [];
          const moveRes = await moveDriveFolderRemote(
            {
              siteFolderId: id,
              driveFolderId: updates.driveFolderId ?? prevFolder.driveFolderId,
              name: (updates.name ?? prevFolder.name).trim(),
              inTrash: updates.inTrash ?? prevFolder.inTrash,
              targetParentChain,
            },
            caller
          );
          if (moveRes.connected && moveRes.driveFolderId) {
            await persistResolvedDriveFolders(
              { ...(moveRes.resolvedFolders || {}), [id]: moveRes.driveFolderId },
              [...allFolders, { ...prevFolder, ...nextUpdates, id }]
            );
          } else {
            await updateDocById('folders', id, { driveSyncPending: true }).catch(() => {});
            patchInCachedList<Folder>('folders_snapshot', id, { driveSyncPending: true });
          }

          await api.addActivity({
            userId: currentUser.uid,
            userName: currentUser.displayName,
            action: 'move',
            actionLabel: 'Moveu pasta',
            targetType: 'folder',
            targetName: (updates.name ?? prevFolder.name).trim(),
            details: updates.parentId ? 'Movida para subpasta' : 'Movida para a raiz',
          });
        } else if (nameChanged) {
          const nextName = (updates.name || prevFolder.name).trim();
          const chain = buildFolderAncestorChain(id, allFolders, {
            ...prevFolder,
            name: nextName,
          });
          const renameRes = await renameDriveFolderRemote(
            {
              siteFolderId: id,
              driveFolderId: updates.driveFolderId ?? prevFolder.driveFolderId,
              name: nextName,
              chain,
            },
            caller
          );
          if (renameRes.connected && renameRes.driveFolderId) {
            await persistResolvedDriveFolders(
              { ...(renameRes.resolvedFolders || {}), [id]: renameRes.driveFolderId },
              [...allFolders, { ...prevFolder, ...nextUpdates, id }]
            );
          } else {
            await updateDocById('folders', id, { driveSyncPending: true }).catch(() => {});
            patchInCachedList<Folder>('folders_snapshot', id, { driveSyncPending: true });
          }
        }
      } catch (err) {
        console.warn('Aviso ao sincronizar alteração de pasta no Drive:', err);
        await updateDocById('folders', id, { driveSyncPending: true }).catch(() => {});
        patchInCachedList<Folder>('folders_snapshot', id, { driveSyncPending: true });
      }
    }
  },

  async deleteFolder(id: string, permanent: boolean = false): Promise<void> {
    const currentUser = api.getEffectiveUser();
    const folder = findInCachedFolders(id) || (await getDocById<Folder>('folders', id).catch(() => null));
    const folderName = folder?.name || 'Pasta';

    const cachedPageFiles = getCachedEntry<PaginatedResult<FileRecord>>('files_page_50', true)?.items || [];
    const cachedAllFiles = getCachedEntry<FileRecord[]>('files_snapshot', true);
    const allFiles = cachedAllFiles || cachedPageFiles;
    const allFolders = await listColCached<Folder>('folders', 'folders_snapshot');

    // Coleta toda a subárvore de subpastas e arquivos contidos
    const subtreeFolderIds = new Set<string>([id]);
    let added = true;
    while (added) {
      added = false;
      for (const f of allFolders) {
        if (f.parentId && subtreeFolderIds.has(f.parentId) && !subtreeFolderIds.has(f.id)) {
          subtreeFolderIds.add(f.id);
          added = true;
        }
      }
    }
    const childFolders = allFolders.filter((f) => f.id !== id && subtreeFolderIds.has(f.id));
    const childFiles = allFiles.filter((f) => f.folderId && subtreeFolderIds.has(f.folderId));

    // Regra rígida: nunca excluir definitivamente no Drive; sempre usar lixeira (trashed=true)
    await trashDriveFolderRemote(
      {
        siteFolderId: id,
        driveFolderId: folder?.driveFolderId || null,
        trashed: true,
        childFolders: childFolders.map((cf) => ({ id: cf.id, driveFolderId: cf.driveFolderId || null })),
        childFiles: childFiles.map((f) => ({ id: f.id, driveFileId: f.driveFileId || null })),
      },
      { uid: currentUser.uid, email: currentUser.email }
    ).catch((err) => {
      console.warn('Aviso ao mover pasta para lixeira do Drive:', err);
    });

    if (permanent) {
      const ops: { type: 'delete'; col: string; id: string }[] = [
        ...childFiles.map((f) => ({ type: 'delete' as const, col: 'files', id: f.id })),
        ...childFolders.map((f) => ({ type: 'delete' as const, col: 'folders', id: f.id })),
        { type: 'delete', col: 'folders', id },
      ];
      await batchWrite(ops);
      removeFromCachedList<Folder>('folders_snapshot', id);
      childFolders.forEach((cf) => removeFromCachedList<Folder>('folders_snapshot', cf.id));
      childFiles.forEach((f) => {
        removeFromCachedPage<FileRecord>('files_page_50', f.id);
        removeFromCachedList<FileRecord>('files_snapshot', f.id);
      });
      await api.addActivity({
        userId: currentUser.uid,
        userName: currentUser.displayName,
        action: 'delete',
        actionLabel: 'Excluiu pasta permanentemente',
        targetType: 'folder',
        targetName: folderName,
        details: 'Pasta removida do catálogo (preservada na lixeira do Drive)',
      });
    } else {
      const now = new Date().toISOString();
      const ops: { type: 'update'; col: string; id: string; data: any }[] = [
        { type: 'update', col: 'folders', id, data: { inTrash: true, trashedAt: now, updatedAt: now } },
        ...childFiles.map((f) => ({
          type: 'update' as const,
          col: 'files',
          id: f.id,
          data: { inTrash: true, trashedAt: now, updatedAt: now },
        })),
        ...childFolders.map((f) => ({
          type: 'update' as const,
          col: 'folders',
          id: f.id,
          data: { inTrash: true, trashedAt: now, updatedAt: now },
        })),
      ];
      await batchWrite(ops);
      patchInCachedList<Folder>('folders_snapshot', id, { inTrash: true, trashedAt: now, updatedAt: now });
      childFolders.forEach((cf) =>
        patchInCachedList<Folder>('folders_snapshot', cf.id, { inTrash: true, trashedAt: now, updatedAt: now })
      );
      childFiles.forEach((f) => {
        patchInCachedPage<FileRecord>('files_page_50', f.id, { inTrash: true, trashedAt: now, updatedAt: now });
        patchInCachedList<FileRecord>('files_snapshot', f.id, { inTrash: true, trashedAt: now, updatedAt: now });
      });
      await api.addActivity({
        userId: currentUser.uid,
        userName: currentUser.displayName,
        action: 'delete',
        actionLabel: 'Moveu pasta para a Lixeira',
        targetType: 'folder',
        targetName: folderName,
        details: 'Preservada com segurança na lixeira',
      });
    }
  },

  async restoreFolder(id: string): Promise<void> {
    const currentUser = api.getEffectiveUser();
    const folder = findInCachedFolders(id) || (await getDocById<Folder>('folders', id).catch(() => null));
    const now = new Date().toISOString();

    const cachedPageFiles = getCachedEntry<PaginatedResult<FileRecord>>('files_page_50', true)?.items || [];
    const cachedAllFiles = getCachedEntry<FileRecord[]>('files_snapshot', true);
    const allFiles = cachedAllFiles || cachedPageFiles;
    const allFolders = await listColCached<Folder>('folders', 'folders_snapshot');

    const subtreeFolderIds = new Set<string>([id]);
    let added = true;
    while (added) {
      added = false;
      for (const f of allFolders) {
        if (f.parentId && subtreeFolderIds.has(f.parentId) && !subtreeFolderIds.has(f.id)) {
          subtreeFolderIds.add(f.id);
          added = true;
        }
      }
    }
    const childFolders = allFolders.filter((f) => f.id !== id && subtreeFolderIds.has(f.id));
    const childFiles = allFiles.filter((f) => f.folderId && subtreeFolderIds.has(f.folderId));

    const ops: { type: 'update'; col: string; id: string; data: any }[] = [
      { type: 'update', col: 'folders', id, data: { inTrash: false, trashedAt: null, updatedAt: now } },
      ...childFolders.map((cf) => ({
        type: 'update' as const,
        col: 'folders',
        id: cf.id,
        data: { inTrash: false, trashedAt: null, updatedAt: now },
      })),
      ...childFiles.map((f) => ({
        type: 'update' as const,
        col: 'files',
        id: f.id,
        data: { inTrash: false, trashedAt: null, updatedAt: now },
      })),
    ];

    if (folder?.parentId) {
      const parent = allFolders.find((f) => f.id === folder.parentId) || null;
      if (parent?.inTrash) {
        ops.push({
          type: 'update',
          col: 'folders',
          id: folder.parentId,
          data: { inTrash: false, trashedAt: null, updatedAt: now },
        });
      }
    }

    await batchWrite(ops);
    patchInCachedList<Folder>('folders_snapshot', id, { inTrash: false, trashedAt: null, updatedAt: now });
    childFolders.forEach((cf) =>
      patchInCachedList<Folder>('folders_snapshot', cf.id, { inTrash: false, trashedAt: null, updatedAt: now })
    );
    childFiles.forEach((f) => {
      patchInCachedPage<FileRecord>('files_page_50', f.id, { inTrash: false, trashedAt: null, updatedAt: now });
      patchInCachedList<FileRecord>('files_snapshot', f.id, { inTrash: false, trashedAt: null, updatedAt: now });
    });
    if (folder?.parentId) {
      patchInCachedList<Folder>('folders_snapshot', folder.parentId, { inTrash: false, trashedAt: null, updatedAt: now });
    }

    if (folder) {
      const restoreChain = buildFolderAncestorChain(id, allFolders, { ...folder, inTrash: false });
      const syncRes = await trashDriveFolderRemote(
        {
          siteFolderId: id,
          driveFolderId: folder.driveFolderId || null,
          trashed: false,
          childFolders: childFolders.map((cf) => ({
            id: cf.id,
            driveFolderId: cf.driveFolderId || null,
          })),
          childFiles: childFiles.map((f) => ({
            id: f.id,
            driveFileId: f.driveFileId || null,
          })),
          restoreChain,
        },
        { uid: currentUser.uid, email: currentUser.email }
      ).catch(() => ({ connected: false as const }));
      if (syncRes.connected && 'resolvedFolders' in syncRes && syncRes.resolvedFolders) {
        await persistResolvedDriveFolders(syncRes.resolvedFolders, allFolders);
      }
    }
  },

  // ==========================================
  // 5. CHURCH EVENTS
  // ==========================================
  async getEvents(forceRefresh = false, liveFiles?: FileRecord[]): Promise<ChurchEvent[]> {
    try {
      const events = await listColCached<ChurchEvent>('events', 'events_snapshot', forceRefresh);
      const files =
        liveFiles ||
        getCachedEntry<PaginatedResult<FileRecord>>('files_page_50', true)?.items ||
        [];
      const allFiles = files.filter((f) => !f.inTrash);

      return events.map((evt) => {
        const eventFiles = allFiles.filter((f) => f.eventId === evt.id);
        return {
          ...evt,
          stats: {
            totalFiles: eventFiles.length,
            photos: eventFiles.filter((f) => f.type === 'photo').length,
            videos: eventFiles.filter((f) => f.type === 'video').length,
            arts: eventFiles.filter((f) => f.type === 'art').length,
            audios: eventFiles.filter((f) => f.type === 'audio').length,
            docs: eventFiles.filter((f) => f.type === 'document').length,
            totalBytes: eventFiles.reduce((acc, f) => acc + (f.size || 0), 0),
          },
        };
      });
    } catch (error) {
      console.warn('Could not list events:', error);
      return [];
    }
  },

  async getEvent(id: string): Promise<{ event: ChurchEvent; files: FileRecord[] }> {
    const event = await getDocById<ChurchEvent>('events', id);
    if (!event) throw new Error('Evento não encontrado');
    const files = await api.getFiles({ eventId: id, inTrash: false });
    return { event, files };
  },

  async createEvent(data: Partial<ChurchEvent>): Promise<ChurchEvent> {
    const currentUser = api.getEffectiveUser();
    const eventId = `evt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newEvent: ChurchEvent = {
      id: eventId,
      name: data.name || '',
      description: data.description || '',
      date: data.date || new Date().toISOString().split('T')[0],
      time: data.time || '',
      location: data.location || '',
      isFestive: Boolean(data.isFestive),
      notes: data.notes || '',
      category: data.category || 'Culto de Domingo',
      coverUrl: data.coverUrl || '/assets/images/church_worship_stage_1790831714044.jpg',
      responsibles: data.responsibles || [currentUser.displayName || 'Mídia'],
      ownerUid: currentUser.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await setDocById('events', eventId, newEvent);
    upsertInCachedList<ChurchEvent>('events_snapshot', newEvent, true);
    return newEvent;
  },

  async updateEvent(id: string, updates: Partial<ChurchEvent>): Promise<void> {
    const updatedAt = new Date().toISOString();
    await updateDocById('events', id, {
      ...updates,
      updatedAt,
    });
    patchInCachedList<ChurchEvent>('events_snapshot', id, { ...updates, updatedAt });
  },

  async deleteEvent(id: string): Promise<void> {
    await deleteDocById('events', id);
    removeFromCachedList<ChurchEvent>('events_snapshot', id);
  },

  // ==========================================
  // 6. SHARES
  // ==========================================
  async getShares(forceRefresh = false): Promise<ShareLink[]> {
    return await listColCached<ShareLink>('shares', 'shares_snapshot', forceRefresh);
  },

  async createShare(data: {
    resourceType: 'file' | 'folder' | 'event';
    resourceId: string;
    resourceName: string;
    allowDownload: boolean;
    requireAuth: boolean;
    expiresAt: string | null;
  }): Promise<ShareLink> {
    const currentUser = api.getEffectiveUser();
    const shareId = `shr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const token = `ptb_${Math.random().toString(36).substring(2, 12)}_${Date.now().toString(36)}`;

    const newShare: ShareLink = {
      id: shareId,
      token,
      resourceType: data.resourceType,
      resourceId: data.resourceId,
      resourceName: data.resourceName,
      allowDownload: data.allowDownload,
      requireAuth: data.requireAuth,
      expiresAt: data.expiresAt,
      ownerUid: currentUser.uid,
      createdByName: currentUser.displayName,
      createdAt: new Date().toISOString(),
    };

    await setDocById('shares', shareId, newShare);
    upsertInCachedList<ShareLink>('shares_snapshot', newShare, true);
    await api.addActivity({
      userId: currentUser.uid,
      userName: currentUser.displayName,
      action: 'share',
      actionLabel: 'Compartilhou link de acesso',
      targetType: data.resourceType,
      targetName: data.resourceName,
      details: data.allowDownload ? 'Download permitido' : 'Somente visualização',
    });
    return newShare;
  },

  async deleteShare(id: string): Promise<void> {
    await deleteDocById('shares', id);
    removeFromCachedList<ShareLink>('shares_snapshot', id);
  },

  async getSharedResource(token: string): Promise<{ share: ShareLink; resource: any }> {
    const shares = await listCol<ShareLink>('shares');
    const share = shares.find((s) => s.token === token);
    if (!share) throw new Error('Link de compartilhamento inválido ou expirado.');
    if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
      throw new Error('Este link de compartilhamento expirou.');
    }

    let resourceData: any = null;
    if (share.resourceType === 'file') {
      resourceData = await getDocById<FileRecord>('files', share.resourceId);
    } else if (share.resourceType === 'folder') {
      const folder = await getDocById<Folder>('folders', share.resourceId);
      const files = await api.getFiles({ folderId: share.resourceId, inTrash: false });
      resourceData = { folder, files };
    } else if (share.resourceType === 'event') {
      const event = await getDocById<ChurchEvent>('events', share.resourceId);
      const files = await api.getFiles({ eventId: share.resourceId, inTrash: false });
      resourceData = { event, files };
    }

    return { share, resource: resourceData };
  },

  // ==========================================
  // 7. ACTIVITIES AUDIT
  // ==========================================
  async getActivitiesPage(options: {
    pageSize?: number;
    cursor?: string | null;
    forceRefresh?: boolean;
  } = {}): Promise<PaginatedResult<Activity>> {
    try {
      return await listColPage<Activity>('activities', {
        pageSize: options.pageSize || 50,
        cursor: options.cursor || null,
        cacheKey: 'activities_page_50',
        forceRefresh: options.forceRefresh,
      });
    } catch (error) {
      console.warn('Could not paginate activities:', error);
      return { items: [], hasMore: false, nextCursor: null };
    }
  },

  async getActivities(forceRefresh = false): Promise<Activity[]> {
    const page = await api.getActivitiesPage({ pageSize: 50, forceRefresh });
    return page.items;
  },

  async addActivity(data: Omit<Activity, 'id' | 'createdAt'>): Promise<void> {
    const allowedActions = new Set(['upload', 'delete', 'share', 'move']);
    if (!allowedActions.has(data.action)) return;
    const actId = `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newAct: Activity = {
      ...data,
      id: actId,
      createdAt: new Date().toISOString(),
    };
    try {
      await setDocById('activities', actId, newAct);
      upsertInCachedPage<Activity>('activities_page_50', newAct, 50);
    } catch (error) {
      console.warn('Could not record activity:', error);
    }
  },

  // ==========================================
  // 8. STORAGE STATS & SETTINGS
  // ==========================================
  async getSettings(): Promise<SystemSettings> {
    const defaultData: any = {
      churchName: 'PT-B Mídia',
      churchSubtitle: 'Central de Arquivos e Mídias',
      storageEngine: 'Firebase Cloud Storage + Firestore',
      totalQuotaBytes: 2 * 1024 * 1024 * 1024 * 1024,
      updatedAt: new Date().toISOString(),
    };

    try {
      const existing = await getDocByIdCached<any>('settings', 'system', 'settings_system');
      const baseData = existing ? { ...defaultData, ...existing } : defaultData;

      return {
        ...baseData,
        projectId: FIREBASE_PROJECT_ID,
        storageBucket: FIREBASE_STORAGE_BUCKET,
        firestoreDatabaseId: FIRESTORE_DATABASE_ID,
        authDomain: FIREBASE_AUTH_DOMAIN,
        settings: baseData,
        gcsInstructions: {
          active: true,
          bucket: FIREBASE_STORAGE_BUCKET,
          status: 'Firebase Cloud Conectado',
        },
      };
    } catch {
      return {
        ...defaultData,
        projectId: FIREBASE_PROJECT_ID,
        storageBucket: FIREBASE_STORAGE_BUCKET,
        firestoreDatabaseId: FIRESTORE_DATABASE_ID,
        authDomain: FIREBASE_AUTH_DOMAIN,
        settings: defaultData,
      };
    }
  },

  async updateSettings(updates: Partial<SystemSettings>): Promise<void> {
    await setDocById(
      'settings',
      'system',
      {
        ...updates,
        updatedAt: new Date().toISOString(),
      },
      true
    );
    invalidateCachedEntry('settings_system');
  },

  async getStorageStats(liveSnapshot?: {
    files?: FileRecord[];
    folders?: Folder[];
    events?: ChurchEvent[];
    includeExtras?: boolean;
  }): Promise<StorageStats> {
    try {
      const cachedFilesPage = getCachedEntry<PaginatedResult<FileRecord>>('files_page_50', true)?.items;
      const [allFiles, folders, events, users, shares, activities, settings] = await Promise.all([
        liveSnapshot?.files
          ? Promise.resolve(liveSnapshot.files)
          : cachedFilesPage
            ? Promise.resolve(cachedFilesPage)
            : api.getFilesPage({ pageSize: 50 }).then((r) => r.items),
        liveSnapshot?.folders ? Promise.resolve(liveSnapshot.folders) : listColCached<Folder>('folders', 'folders_snapshot'),
        liveSnapshot?.events ? Promise.resolve(liveSnapshot.events) : listColCached<ChurchEvent>('events', 'events_snapshot'),
        liveSnapshot?.includeExtras ? listColCached<User>('users', 'users_snapshot').catch(() => []) : Promise.resolve(getCachedEntry<User[]>('users_snapshot', true) || []),
        liveSnapshot?.includeExtras ? listColCached<ShareLink>('shares', 'shares_snapshot').catch(() => []) : Promise.resolve(getCachedEntry<ShareLink[]>('shares_snapshot', true) || []),
        liveSnapshot?.includeExtras
          ? api.getActivities().catch(() => [])
          : Promise.resolve(getCachedEntry<PaginatedResult<Activity>>('activities_page_50', true)?.items || []),
        liveSnapshot?.includeExtras
          ? api.getSettings().catch(() => ({
              totalQuotaBytes: 2 * 1024 * 1024 * 1024 * 1024,
              churchName: 'PT-B Mídia',
              churchSubtitle: 'Central de Arquivos e Mídias',
              storageEngine: 'Firebase Cloud Storage + Firestore',
              updatedAt: new Date().toISOString(),
            } as SystemSettings))
          : Promise.resolve({
              totalQuotaBytes: 2 * 1024 * 1024 * 1024 * 1024,
              churchName: 'PT-B Mídia',
              churchSubtitle: 'Central de Arquivos e Mídias',
              storageEngine: 'Firebase Cloud Storage + Firestore',
              updatedAt: new Date().toISOString(),
            } as SystemSettings),
      ]);

      const activeFiles = allFiles.filter((f) => !f.inTrash);
      const trashFiles = allFiles.filter((f) => f.inTrash);

      let totalBytesUsed = 0;
      let photosBytes = 0;
      let photosCount = 0;
      let videosBytes = 0;
      let videosCount = 0;
      let artsBytes = 0;
      let artsCount = 0;
      let audiosBytes = 0;
      let audiosCount = 0;
      let docsBytes = 0;
      let docsCount = 0;
      let othersBytes = 0;
      let othersCount = 0;

      for (const f of activeFiles) {
        totalBytesUsed += f.size || 0;
        switch (f.type) {
          case 'photo':
            photosBytes += f.size || 0;
            photosCount++;
            break;
          case 'video':
            videosBytes += f.size || 0;
            videosCount++;
            break;
          case 'art':
            artsBytes += f.size || 0;
            artsCount++;
            break;
          case 'audio':
            audiosBytes += f.size || 0;
            audiosCount++;
            break;
          case 'document':
            docsBytes += f.size || 0;
            docsCount++;
            break;
          default:
            othersBytes += f.size || 0;
            othersCount++;
            break;
        }
      }

      const totalQuota = settings.totalQuotaBytes;
      const availableBytes = Math.max(0, totalQuota - totalBytesUsed);
      const usedPercentage = totalQuota > 0 ? (totalBytesUsed / totalQuota) * 100 : 0;
      const trashBytes = trashFiles.reduce((acc, f) => acc + (f.size || 0), 0);

      return {
        totalBytesUsed,
        totalQuota,
        availableBytes,
        usedPercentage: Number(usedPercentage.toFixed(2)),
        breakdown: {
          photos: { bytes: photosBytes, count: photosCount },
          videos: { bytes: videosBytes, count: videosCount },
          arts: { bytes: artsBytes, count: artsCount },
          audios: { bytes: audiosBytes, count: audiosCount },
          documents: { bytes: docsBytes, count: docsCount },
          others: { bytes: othersBytes, count: othersCount },
          trash: { bytes: trashBytes, count: trashFiles.length },
        },
        counts: {
          totalFiles: activeFiles.length,
          totalFolders: folders.filter((f) => !f.inTrash).length,
          totalEvents: events.length,
          totalUsers: users.length,
          totalShares: shares.length,
        },
        recentActivities: activities,
      };
    } catch (error) {
      console.error('Error fetching storage stats:', error);
      return {
        totalBytesUsed: 0,
        totalQuota: 2 * 1024 * 1024 * 1024 * 1024,
        availableBytes: 2 * 1024 * 1024 * 1024 * 1024,
        usedPercentage: 0,
        breakdown: {
          photos: { bytes: 0, count: 0 },
          videos: { bytes: 0, count: 0 },
          arts: { bytes: 0, count: 0 },
          audios: { bytes: 0, count: 0 },
          documents: { bytes: 0, count: 0 },
          others: { bytes: 0, count: 0 },
          trash: { bytes: 0, count: 0 },
        },
        counts: {
          totalFiles: 0,
          totalFolders: 0,
          totalEvents: 0,
          totalUsers: 1,
          totalShares: 0,
        },
        recentActivities: [],
      };
    }
  },

  // ==========================================
  // 9. DOWNLOAD & MEDIA RESOLUTION HELPERS
  // ==========================================
  async resolveChunkedBlob(chunkUri: string, fallbackMime = 'application/octet-stream'): Promise<Blob | null> {
    return await resolveChunkedFirestoreBlob(chunkUri, fallbackMime);
  },

  async resolveMediaUrl(file: FileRecord, preferOriginal: boolean = false): Promise<string | null> {
    if (!preferOriginal) {
      if (file.thumbnailDriveFileId) {
        return `/api/drive/stream/${encodeURIComponent(file.thumbnailDriveFileId)}`;
      }
      if (file.thumbnailUrl) {
        return file.thumbnailUrl;
      }
      if (file.driveFileId) {
        return `/api/files/${encodeURIComponent(file.id)}/download?inline=1`;
      }
    }

    // Se já migrado ou enviado ao Drive, serve sempre pelo servidor com streaming e suporte a Range
    if (preferOriginal && file.driveFileId) {
      return `/api/files/${encodeURIComponent(file.id)}/download?inline=1`;
    }

    // Enquanto não tiver driveFileId, continua servindo pela origem antiga
    const primary = preferOriginal
      ? (file.legacyUrl || file.downloadUrl)
      : (file.thumbnailUrl || file.legacyUrl || file.downloadUrl);
    const secondary = preferOriginal ? file.thumbnailUrl : (file.legacyUrl || file.downloadUrl);
    const source = primary || secondary;
    if (!source) return null;

    if (source.startsWith('chunked://')) {
      if (resolvedChunkCache.has(source)) {
        return resolvedChunkCache.get(source)!;
      }
      const blob = await resolveChunkedFirestoreBlob(source, file.mimeType);
      if (!blob) return secondary && !secondary.startsWith('chunked://') ? secondary : null;
      const objectUrl = URL.createObjectURL(blob);
      resolvedChunkCache.set(source, objectUrl);
      return objectUrl;
    }

    return source;
  },

  async resolveFileBlob(file: FileRecord): Promise<Blob | null> {
    const url = file.driveFileId
      ? `/api/files/${encodeURIComponent(file.id)}/download?inline=1`
      : (file.legacyUrl || file.downloadUrl || file.thumbnailUrl);
    if (!url) return null;

    if (url.startsWith('chunked://')) {
      return await resolveChunkedFirestoreBlob(url, file.mimeType);
    }

    if (url.startsWith('data:')) {
      const arr = url.split(',');
      const mime = arr[0].match(/:(.*?);/)?.[1] || file.mimeType || 'application/octet-stream';
      const bstr = atob(arr[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
      }
      return new Blob([u8arr] as any, { type: mime });
    }

    const response = await fetch(url);
    if (!response.ok) return null;
    return await response.blob();
  },

  async triggerDownload(urlOrRecord: string | FileRecord, customFilename?: string) {
    let url = typeof urlOrRecord === 'string'
      ? urlOrRecord
      : (urlOrRecord.driveFileId
          ? `/api/files/${encodeURIComponent(urlOrRecord.id)}/download`
          : (urlOrRecord.legacyUrl || urlOrRecord.downloadUrl));
    let filename = customFilename || (typeof urlOrRecord === 'object' ? urlOrRecord.name : '');
    const mimeHint = typeof urlOrRecord === 'object' ? urlOrRecord.mimeType : undefined;

    if (typeof urlOrRecord === 'object' && urlOrRecord.driveFileId) {
      const streamDownloadUrl = `/api/files/${encodeURIComponent(
        urlOrRecord.id
      )}/download?download=1&name=${encodeURIComponent(filename || urlOrRecord.name || 'arquivo_original')}`;
      const link = document.createElement('a');
      link.href = streamDownloadUrl;
      link.download = filename || urlOrRecord.name || 'arquivo_original';
      document.body.appendChild(link);
      link.click();
      setTimeout(() => link.remove(), 1000);
      return;
    }

    if (url.startsWith('chunked://')) {
      const blob = await resolveChunkedFirestoreBlob(url, mimeHint);
      if (blob) {
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = filename || 'arquivo_original';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          URL.revokeObjectURL(blobUrl);
          link.remove();
        }, 1000);
        return;
      }
    }

    if (url.includes('/api/files/') && url.includes('/download')) {
      const match = url.match(/\/api\/files\/([^/?]+)\/download/);
      if (match && match[1]) {
        const record = await getDocById<FileRecord>('files', match[1]).catch(() => null);
        if (record?.driveFileId) {
          const streamUrl = `/api/files/${encodeURIComponent(
            record.id
          )}/download?download=1&name=${encodeURIComponent(filename || record.name || 'arquivo_original')}`;
          const link = document.createElement('a');
          link.href = streamUrl;
          link.download = filename || record.name || 'arquivo_original';
          document.body.appendChild(link);
          link.click();
          setTimeout(() => link.remove(), 1000);
          return;
        }
        if (record) {
          url = record.legacyUrl || record.downloadUrl || url;
          if (!filename) filename = record.name;
        }
      }
    }

    if (url.startsWith('data:')) {
      try {
        const arr = url.split(',');
        const mime = arr[0].match(/:(.*?);/)?.[1] || 'application/octet-stream';
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
          u8arr[n] = bstr.charCodeAt(n);
        }
        const blob = new Blob([u8arr] as any, { type: mime });
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = filename || 'arquivo_original';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          URL.revokeObjectURL(blobUrl);
          link.remove();
        }, 1000);
        return;
      } catch (dataUrlErr) {
        console.warn('Data URL download error:', dataUrlErr);
      }
    }

    try {
      const response = await fetch(url);
      if (response.ok) {
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = filename || url.split('/').pop() || 'arquivo_original';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          URL.revokeObjectURL(blobUrl);
          link.remove();
        }, 1000);
        return;
      }
    } catch {}

    const directUrl = url.startsWith('/uploads/')
      ? `/api/download?url=${encodeURIComponent(url)}&name=${encodeURIComponent(filename || '')}`
      : url;

    const link = document.createElement('a');
    link.href = directUrl;
    link.download = filename || 'arquivo_original';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      link.remove();
    }, 1000);
  },

  async downloadMultipleZip(items: (FileRecord | string)[], zipName: string = 'PTB_Midia_Arquivos') {
    const zip = new JSZip();
    const files: FileRecord[] = [];

    for (const item of items) {
      if (typeof item === 'string') {
        const docItem = await getDocById<FileRecord>('files', item).catch(() => null);
        if (docItem) files.push(docItem);
      } else {
        files.push(item);
      }
    }

    for (const file of files) {
      try {
        const blob = await api.resolveFileBlob(file);
        if (blob) {
          zip.file(file.name, blob);
        }
      } catch (err) {
        console.warn(`Could not fetch file for zip: ${file.name}`, err);
      }
    }

    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${zipName}.zip`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      link.remove();
    }, 1000);
  },

  async downloadFolderZip(folder: Folder) {
    const files = await api.getFiles({ folderId: folder.id, inTrash: false });
    await api.downloadMultipleZip(files, `${folder.name.replace(/[^a-zA-Z0-9_\-\s]/g, '')}_ZIP`);
  },

  async downloadEventZip(event: ChurchEvent) {
    const files = await api.getFiles({ eventId: event.id, inTrash: false });
    const zip = new JSZip();

    const categorySubfolders: Record<string, string> = {
      photo: '01_Fotos_Originais',
      video: '02_Videos_Transmissoes',
      art: '03_Artes_Graficas',
      audio: '04_Audios_Louvor',
      document: '05_Documentos',
      other: '06_Outros',
    };

    for (const file of files) {
      try {
        const folderName = categorySubfolders[file.type] || '06_Outros';
        const blob = await api.resolveFileBlob(file);
        if (blob) {
          zip.folder(folderName)?.file(file.name, blob);
        }
      } catch (err) {
        console.warn(`Could not download file for event zip: ${file.name}`, err);
      }
    }

    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${event.name.replace(/[^a-zA-Z0-9_\-\s]/g, '')}_COMPLETO.zip`;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      link.remove();
    }, 1000);
  },

  // ==========================================
  // 10. PUBLIC CHURCH PAGE SERVICES
  // ==========================================
  getDefaultChurchProfile(): ChurchProfile {
    return {
      id: 'profile',
      name: 'IEADAM Petrópolis B',
      slogan: 'Uma igreja acolhedora, firmada na Palavra e viva no amor de Cristo.',
      highlightVerse: {
        text: 'Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito, para que todo aquele que nele crê não pereça, mas tenha a vida eterna.',
        reference: 'João 3:16',
      },
      welcomeMessage:
        'Seja muito bem-vindo à nossa comunidade de fé! Estamos de braços abertos para caminhar com você e sua família no discipulado e na comunhão com Cristo Jesus.',
      history:
        'A Igreja Evangélica Assembleia de Deus no Amazonas - Petrópolis B (IEADAM Petrópolis B) nasceu do anseio fervoroso de proclamar o Evangelho fiel às Escrituras Sagradas. Ao longo de sua trajetória, tem servido com cultos inspiradores, discipulado bíblico, assistência às famílias e ministérios atuantes em todas as faixas etárias.',
      mission:
        'Glorificar a Deus através da pregação integral do Evangelho, da adoração bíblica, do discipulado e do serviço amoroso à comunidade.',
      vision:
        'Ser uma igreja espiritualmente viva, acolhedora, multiplicadora de líderes e referência de integridade e amor prático no bairro e no mundo.',
      values: [
        'Fidelidade incondicional à Bíblia Sagrada',
        'Comunhão fraternal sincera e acolhimento',
        'Oração constante e dependência do Espírito Santo',
        'Adoração com reverência e alegria',
        'Missões e compromisso evangelístico',
        'Cuidado com a família e a próxima geração',
      ],
      leadership: [
        {
          id: 'lead-1',
          name: 'Pr. Pedro Martins',
          role: 'Pastor Titular & Ministério Pastoral',
          bio: 'Dedicado ao ensino expositivo das Escrituras, ao aconselhamento bíblico e à visão da igreja.',
          photoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
        },
      ],
      serviceTimes: [
        {
          id: 'st-1',
          day: 'Domingo',
          time: '09h00',
          title: 'Escola Bíblica Dominical (EBD)',
          description: 'Classes de estudo bíblico aprofundado para crianças, jovens, adultos e novos convertidos.',
        },
        {
          id: 'st-2',
          day: 'Domingo',
          time: '18h30',
          title: 'Culto de Celebração & Louvor',
          description: 'Nosso culto principal com louvor congregacional, proclamação da Palavra e celebração.',
        },
        {
          id: 'st-3',
          day: 'Quarta-feira',
          time: '19h30',
          title: 'Culto de Oração & Doutrina',
          description: 'Momento de intercessão comunitária e estudo temático das Escrituras.',
        },
        {
          id: 'st-4',
          day: 'Sábado',
          time: '19h30',
          title: 'Culto de Jovens (Conexão)',
          description: 'Reunião vibrante de juventude com louvor contemporâneo, comunhão e dinâmicas bíblicas.',
        },
      ],
      heroBannerUrl:
        'https://images.unsplash.com/photo-1438232992991-995b7058bbb3?auto=format&fit=crop&w=1800&q=80',
      contact: {
        phone: '(82) 3321-4500',
        whatsapp: '(82) 99876-5432',
        email: 'contato@pibt.org.br',
        address: 'Av. Doutor Jorge Montenegro Barros, Tabuleiro do Martins',
        cityState: 'Maceió - AL, CEP 57081-000',
        mapsEmbedUrl:
          'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3933.8821946252926!2d-35.76569112417772!3d-9.589839990494498!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x7014603953d5a57%3A0x6a0907a934440035!2sTabuleiro%20do%20Martins%2C%20Macei%C3%B3%20-%20AL!5e0!3m2!1spt-BR!2sbr!4v1715000000000!5m2!1spt-BR!2sbr',
        mapsLink: 'https://maps.google.com/?q=Tabuleiro+do+Martins+Maceio',
      },
      social: {
        instagram: 'https://instagram.com/pibt_oficial',
        youtube: 'https://youtube.com/@pibt_oficial',
        facebook: 'https://facebook.com/pibt.oficial',
        spotify: 'https://spotify.com',
      },
      updatedAt: new Date().toISOString(),
    };
  },

  async getChurchProfile(): Promise<ChurchProfile> {
    try {
      const existing = await getDocByIdCached<ChurchProfile>('church_settings', 'profile', 'church_profile');
      if (existing) return existing;
    } catch {}
    return api.getDefaultChurchProfile();
  },

  async updateChurchProfile(profileData: Partial<ChurchProfile>): Promise<ChurchProfile> {
    const effective = api.getEffectiveUser();
    const updated: Partial<ChurchProfile> = {
      ...profileData,
      updatedAt: new Date().toISOString(),
      updatedBy: effective.displayName || 'Administrador',
    };
    const saved = await setDocById('church_settings', 'profile', updated as ChurchProfile, true);
    invalidateCachedEntry('church_profile');
    return saved;
  },

  async getChurchAnnouncements(publishedOnly: boolean = false): Promise<ChurchAnnouncement[]> {
    try {
      let list = [...(await listColCached<ChurchAnnouncement>('church_announcements', 'church_announcements'))];
      if (publishedOnly) {
        list = list.filter((a) => a.status === 'published');
      }
      list.sort((a, b) => {
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;
        return new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime();
      });
      return list;
    } catch {
      return [];
    }
  },

  async createChurchAnnouncement(data: Omit<ChurchAnnouncement, 'id' | 'createdAt' | 'updatedAt'>): Promise<ChurchAnnouncement> {
    const newId = `ann_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const announcement: ChurchAnnouncement = {
      ...data,
      id: newId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const created = await setDocById('church_announcements', newId, announcement);
    invalidateCachedEntry('church_announcements');
    return created;
  },

  async updateChurchAnnouncement(id: string, updates: Partial<ChurchAnnouncement>): Promise<void> {
    await updateDocById('church_announcements', id, {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    invalidateCachedEntry('church_announcements');
  },

  async deleteChurchAnnouncement(id: string): Promise<void> {
    await deleteDocById('church_announcements', id);
    invalidateCachedEntry('church_announcements');
  },

  async getChurchPublicEvents(publishedOnly: boolean = false): Promise<ChurchPublicEvent[]> {
    try {
      let list = [...(await listColCached<ChurchPublicEvent>('church_events', 'church_events'))];
      if (publishedOnly) {
        list = list.filter((e) => e.status === 'published');
      }
      list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
      return list;
    } catch {
      return [];
    }
  },

  async createChurchPublicEvent(data: Omit<ChurchPublicEvent, 'id' | 'createdAt' | 'updatedAt'>): Promise<ChurchPublicEvent> {
    const newId = `pub_event_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const event: ChurchPublicEvent = {
      ...data,
      id: newId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const created = await setDocById('church_events', newId, event);
    invalidateCachedEntry('church_events');
    return created;
  },

  async updateChurchPublicEvent(id: string, updates: Partial<ChurchPublicEvent>): Promise<void> {
    await updateDocById('church_events', id, {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    invalidateCachedEntry('church_events');
  },

  async deleteChurchPublicEvent(id: string): Promise<void> {
    await deleteDocById('church_events', id);
    invalidateCachedEntry('church_events');
  },

  async getChurchArticles(publishedOnly: boolean = false): Promise<ChurchArticle[]> {
    try {
      let list = [...(await listColCached<ChurchArticle>('church_articles', 'church_articles'))];
      if (publishedOnly) {
        list = list.filter((a) => a.status === 'published');
      }
      list.sort((a, b) => new Date(b.publishedAt || b.createdAt).getTime() - new Date(a.publishedAt || a.createdAt).getTime());
      return list;
    } catch {
      return [];
    }
  },

  async getChurchArticleById(id: string): Promise<ChurchArticle | null> {
    return await getDocById<ChurchArticle>('church_articles', id);
  },

  async createChurchArticle(data: Omit<ChurchArticle, 'id' | 'createdAt' | 'updatedAt'>): Promise<ChurchArticle> {
    const newId = `art_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const article: ChurchArticle = {
      ...data,
      id: newId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const created = await setDocById('church_articles', newId, article);
    invalidateCachedEntry('church_articles');
    return created;
  },

  async updateChurchArticle(id: string, updates: Partial<ChurchArticle>): Promise<void> {
    await updateDocById('church_articles', id, {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    invalidateCachedEntry('church_articles');
  },

  async deleteChurchArticle(id: string): Promise<void> {
    await deleteDocById('church_articles', id);
    invalidateCachedEntry('church_articles');
  },

  async getChurchAlbums(publishedOnly: boolean = false): Promise<ChurchAlbum[]> {
    try {
      let list = [...(await listColCached<ChurchAlbum>('church_albums', 'church_albums'))];
      if (publishedOnly) {
        list = list.filter((a) => a.status === 'published');
      }
      list.sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime());
      return list;
    } catch {
      return [];
    }
  },

  async createChurchAlbum(data: Omit<ChurchAlbum, 'id' | 'createdAt' | 'updatedAt'>): Promise<ChurchAlbum> {
    const newId = `alb_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const album: ChurchAlbum = {
      ...data,
      id: newId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const created = await setDocById('church_albums', newId, album);
    invalidateCachedEntry('church_albums');
    return created;
  },

  async updateChurchAlbum(id: string, updates: Partial<ChurchAlbum>): Promise<void> {
    await updateDocById('church_albums', id, {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    invalidateCachedEntry('church_albums');
  },

  async deleteChurchAlbum(id: string): Promise<void> {
    await deleteDocById('church_albums', id);
    invalidateCachedEntry('church_albums');
  },

  async getChurchDownloads(publishedOnly: boolean = false): Promise<ChurchDownload[]> {
    try {
      let list = [...(await listColCached<ChurchDownload>('church_downloads', 'church_downloads'))];
      if (publishedOnly) {
        list = list.filter((d) => d.status === 'published');
      }
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return list;
    } catch {
      return [];
    }
  },

  async createChurchDownload(data: Omit<ChurchDownload, 'id' | 'createdAt' | 'updatedAt' | 'downloadCount'>): Promise<ChurchDownload> {
    const newId = `down_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const downloadItem: ChurchDownload = {
      ...data,
      id: newId,
      downloadCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const created = await setDocById('church_downloads', newId, downloadItem);
    invalidateCachedEntry('church_downloads');
    return created;
  },

  async updateChurchDownload(id: string, updates: Partial<ChurchDownload>): Promise<void> {
    await updateDocById('church_downloads', id, {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    invalidateCachedEntry('church_downloads');
  },

  async deleteChurchDownload(id: string): Promise<void> {
    await deleteDocById('church_downloads', id);
    invalidateCachedEntry('church_downloads');
  },

  async incrementChurchDownloadCount(id: string): Promise<void> {
    try {
      await updateDoc(doc(db, 'church_downloads', id), {
        downloadCount: increment(1),
      });
    } catch {}
  },

  async seedInitialChurchDataIfEmpty(): Promise<void> {
    // Existing Firestore data is preserved as-is
  },

  // ==========================================
  // 12. CENTRAL DE AGENDA, ESCALAS & TAREFAS DA EQUIPE (REAL-TIME)
  // ==========================================
  subscribeTeamTasks(callback: (tasks: TeamTask[]) => void): () => void {
    return subscribeCollection<TeamTask>('team_tasks', (list) => {
      const priorityWeight: Record<string, number> = { urgente: 4, alta: 3, media: 2, baixa: 1 };
      const sorted = [...list].sort((a, b) => {
        if (a.status === 'concluido' && b.status !== 'concluido') return 1;
        if (a.status !== 'concluido' && b.status === 'concluido') return -1;
        const dateA = a.dueDate || '';
        const dateB = b.dueDate || '';
        const diffDate = dateA.localeCompare(dateB);
        if (diffDate !== 0) return diffDate;
        const pA = priorityWeight[a.priority || 'media'] || 0;
        const pB = priorityWeight[b.priority || 'media'] || 0;
        return pB - pA;
      });
      callback(sorted);
    });
  },

  async getTeamTasks(forceRefresh = false): Promise<TeamTask[]> {
    try {
      const list = await listColCached<TeamTask>('team_tasks', 'team_tasks_snapshot', forceRefresh);
      const priorityWeight: Record<string, number> = { urgente: 4, alta: 3, media: 2, baixa: 1 };
      return [...list].sort((a, b) => {
        if (a.status === 'concluido' && b.status !== 'concluido') return 1;
        if (a.status !== 'concluido' && b.status === 'concluido') return -1;
        const dateA = a.dueDate || '';
        const dateB = b.dueDate || '';
        const diffDate = dateA.localeCompare(dateB);
        if (diffDate !== 0) return diffDate;
        const pA = priorityWeight[a.priority || 'media'] || 0;
        const pB = priorityWeight[b.priority || 'media'] || 0;
        return pB - pA;
      });
    } catch (err) {
      console.warn('Could not load team tasks:', err);
      return [];
    }
  },

  async createTeamTask(data: Partial<TeamTask>): Promise<TeamTask> {
    const effective = api.getEffectiveUser();
    const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const task: TeamTask = {
      id: taskId,
      title: data.title || 'Novo Afazer',
      description: data.description || '',
      category: data.category || 'transmissao',
      eventId: data.eventId || null,
      eventName: data.eventName || null,
      assignedToUid: data.assignedToUid || effective.uid,
      assignedToName: data.assignedToName || effective.displayName,
      assignedToEmail: data.assignedToEmail || effective.email,
      assignedToAvatar: data.assignedToAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&h=200&q=80',
      dueDate: data.dueDate || new Date().toISOString().split('T')[0],
      dueTime: data.dueTime || '18:00',
      priority: data.priority || 'media',
      status: data.status || 'pendente',
      createdByUid: effective.uid,
      createdByName: effective.displayName,
      isPrivate: data.isPrivate !== undefined ? data.isPrivate : (data.assignedToUid ? true : false),
      checklist: data.checklist || [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await setDocById('team_tasks', taskId, task);
    upsertInCachedList<TeamTask>('team_tasks_snapshot', task, true);
    return task;
  },

  async createBatchTeamTasks(tasksData: Partial<TeamTask>[]): Promise<TeamTask[]> {
    if (!tasksData || tasksData.length === 0) return [];
    const effective = api.getEffectiveUser();
    const createdTasks: TeamTask[] = [];
    const ops: { type: 'set'; col: string; id: string; data: TeamTask }[] = [];

    for (let i = 0; i < tasksData.length; i++) {
      const data = tasksData[i];
      const taskId = `task_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}`;
      const task: TeamTask = {
        id: taskId,
        title: data.title || 'Novo Afazer',
        description: data.description || '',
        category: data.category || 'transmissao',
        eventId: data.eventId || null,
        eventName: data.eventName || null,
        assignedToUid: data.assignedToUid || effective.uid,
        assignedToName: data.assignedToName || effective.displayName,
        assignedToEmail: data.assignedToEmail || effective.email,
        assignedToAvatar: data.assignedToAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&h=200&q=80',
        dueDate: data.dueDate || new Date().toISOString().split('T')[0],
        dueTime: data.dueTime || '18:00',
        priority: data.priority || 'media',
        status: data.status || 'pendente',
        createdByUid: effective.uid,
        createdByName: effective.displayName,
        isPrivate: data.isPrivate !== undefined ? data.isPrivate : (data.assignedToUid ? true : false),
        checklist: data.checklist || [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      ops.push({ type: 'set', col: 'team_tasks', id: taskId, data: task });
      createdTasks.push(task);
    }

    await batchWrite(ops);
    createdTasks.forEach((t) => upsertInCachedList<TeamTask>('team_tasks_snapshot', t, true));
    return createdTasks;
  },

  async batchUpdateTaskStatus(taskIds: string[], newStatus: TeamTaskStatus): Promise<void> {
    if (!taskIds || taskIds.length === 0) return;
    const now = new Date().toISOString();
    await batchWrite(
      taskIds.map((id) => ({
        type: 'update' as const,
        col: 'team_tasks',
        id,
        data: { status: newStatus, updatedAt: now },
      }))
    );
    taskIds.forEach((id) => patchInCachedList<TeamTask>('team_tasks_snapshot', id, { status: newStatus, updatedAt: now }));
  },

  async batchDeleteTeamTasks(taskIds: string[]): Promise<void> {
    if (!taskIds || taskIds.length === 0) return;
    await batchWrite(
      taskIds.map((id) => ({
        type: 'delete' as const,
        col: 'team_tasks',
        id,
      }))
    );
    taskIds.forEach((id) => removeFromCachedList<TeamTask>('team_tasks_snapshot', id));
  },

  async updateTeamTask(id: string, updates: Partial<TeamTask>): Promise<void> {
    const updatedAt = new Date().toISOString();
    await updateDocById('team_tasks', id, {
      ...updates,
      updatedAt,
    });
    patchInCachedList<TeamTask>('team_tasks_snapshot', id, { ...updates, updatedAt });
  },

  async toggleTaskComplete(id: string, currentStatus: TeamTaskStatus): Promise<void> {
    const isCompleted = currentStatus === 'concluido';
    const newStatus: TeamTaskStatus = isCompleted ? 'pendente' : 'concluido';
    await api.updateTeamTask(id, {
      status: newStatus,
      completedAt: newStatus === 'concluido' ? new Date().toISOString() : null,
    });
  },

  async deleteTeamTask(id: string): Promise<void> {
    await deleteDocById('team_tasks', id);
    removeFromCachedList<TeamTask>('team_tasks_snapshot', id);
  },

  // ==========================================
  // 13. TRABALHO DE ANOTAÇÃO COLABORATIVA DA EQUIPE
  // ==========================================
  subscribeTeamNotes(callback: (notes: TeamNote[]) => void): () => void {
    return subscribeCollection<TeamNote>('team_notes', (list) => {
      const sorted = [...list].sort((a, b) => {
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;
        const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime() || 0;
        const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime() || 0;
        return timeB - timeA;
      });
      callback(sorted);
    });
  },

  async getTeamNotes(forceRefresh = false): Promise<TeamNote[]> {
    try {
      const list = await listColCached<TeamNote>('team_notes', 'team_notes_snapshot', forceRefresh);
      return [...list].sort((a, b) => {
        if (a.isPinned && !b.isPinned) return -1;
        if (!a.isPinned && b.isPinned) return 1;
        const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime() || 0;
        const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime() || 0;
        return timeB - timeA;
      });
    } catch (err) {
      console.warn('Could not load team notes:', err);
      return [];
    }
  },

  async createTeamNote(data: Partial<TeamNote>): Promise<TeamNote> {
    const effective = api.getEffectiveUser();
    const noteId = `note_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const note: TeamNote = {
      id: noteId,
      title: data.title || 'Nova Anotação',
      content: data.content || '',
      category: data.category || 'Alinhamento',
      color: data.color || 'amber',
      isPinned: !!data.isPinned,
      isPrivate: Boolean(data.isPrivate),
      publicOnly: Boolean(data.publicOnly) && !data.isPrivate,
      targetUids: Array.isArray(data.targetUids) ? data.targetUids : [],
      targetNames: Array.isArray(data.targetNames) ? data.targetNames : [],
      authorUid: effective.uid,
      authorName: effective.displayName,
      relatedEventId: data.relatedEventId || null,
      relatedEventName: data.relatedEventName || null,
      tags: data.tags || ['Equipe'],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await setDocById('team_notes', noteId, note);
    upsertInCachedList<TeamNote>('team_notes_snapshot', note, true);
    return note;
  },

  async updateTeamNote(id: string, updates: Partial<TeamNote>): Promise<void> {
    const updatedAt = new Date().toISOString();
    const normalized: Partial<TeamNote> = { ...updates };
    if (updates.isPrivate === true) {
      normalized.publicOnly = false;
    } else if ('publicOnly' in updates) {
      normalized.publicOnly = Boolean(updates.publicOnly) && !updates.isPrivate;
    }
    await updateDocById('team_notes', id, {
      ...normalized,
      updatedAt,
    });
    patchInCachedList<TeamNote>('team_notes_snapshot', id, { ...normalized, updatedAt });
  },

  async deleteTeamNote(id: string): Promise<void> {
    await deleteDocById('team_notes', id);
    removeFromCachedList<TeamNote>('team_notes_snapshot', id);
  },

  // ==========================================
  // LIVRO FINANCEIRO, CAIXA & GASTOS MÍDIA PT-B
  // ==========================================
  subscribeFinancialTransactions(callback: (records: FinancialTransaction[]) => void): () => void {
    return subscribeCollection<FinancialTransaction>('financial_records', (list) => {
      const sorted = [...list].sort(
        (a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime()
      );
      callback(sorted);
    });
  },

  async getFinancialTransactions(forceRefresh = false): Promise<FinancialTransaction[]> {
    try {
      const list = await listColCached<FinancialTransaction>(
        'financial_records',
        'financial_records_snapshot',
        forceRefresh
      );
      return [...list].sort(
        (a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime()
      );
    } catch (err) {
      console.warn('Could not load financial transactions:', err);
      return [];
    }
  },

  async createFinancialTransaction(data: Partial<FinancialTransaction>): Promise<FinancialTransaction> {
    const effective = api.getEffectiveUser();
    const txId = `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const tx: FinancialTransaction = {
      id: txId,
      type: data.type || 'entrada',
      title: data.title || 'Lançamento Financeiro',
      amount: Number(data.amount) || 0,
      date: data.date || new Date().toISOString().split('T')[0],
      category: data.category || 'outro',
      description: data.description || '',
      counterparty: data.counterparty || 'Igreja / Ministério',
      paymentMethod: data.paymentMethod || 'pix',
      receipt: data.receipt || null,
      status: data.status || 'confirmado',
      createdByUid: effective.uid,
      createdByName: effective.displayName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await setDocById('financial_records', txId, tx);
    upsertInCachedList<FinancialTransaction>('financial_records_snapshot', tx, true);
    return tx;
  },

  async updateFinancialTransaction(id: string, updates: Partial<FinancialTransaction>): Promise<void> {
    const updatedAt = new Date().toISOString();
    await updateDocById('financial_records', id, {
      ...updates,
      updatedAt,
    });
    patchInCachedList<FinancialTransaction>('financial_records_snapshot', id, { ...updates, updatedAt });
  },

  async deleteFinancialTransaction(id: string): Promise<void> {
    await deleteDocById('financial_records', id);
    removeFromCachedList<FinancialTransaction>('financial_records_snapshot', id);
  },

  subscribeFinancialBills(callback: (bills: FinancialBill[]) => void): () => void {
    return subscribeCollection<FinancialBill>('financial_bills', (list) => {
      const sorted = [...list].sort((a, b) => {
        if (a.status === 'pendente' && b.status !== 'pendente') return -1;
        if (a.status !== 'pendente' && b.status === 'pendente') return 1;
        if (!a.dueDate && b.dueDate) return 1;
        if (a.dueDate && !b.dueDate) return -1;
        if (a.dueDate && b.dueDate) {
          return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      callback(sorted);
    });
  },

  async getFinancialBills(forceRefresh = false): Promise<FinancialBill[]> {
    try {
      const list = await listColCached<FinancialBill>(
        'financial_bills',
        'financial_bills_snapshot',
        forceRefresh
      );
      return [...list].sort((a, b) => {
        if (a.status === 'pendente' && b.status !== 'pendente') return -1;
        if (a.status !== 'pendente' && b.status === 'pendente') return 1;
        if (!a.dueDate && b.dueDate) return 1;
        if (a.dueDate && !b.dueDate) return -1;
        if (a.dueDate && b.dueDate) {
          return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    } catch (err) {
      console.warn('Could not load financial bills:', err);
      return [];
    }
  },

  async createFinancialBill(data: Partial<FinancialBill>): Promise<FinancialBill> {
    const effective = api.getEffectiveUser();
    const billId = `bill_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const bill: FinancialBill = {
      id: billId,
      type: data.type || 'a_pagar',
      title: data.title || 'Conta / Previsão',
      amount: Number(data.amount) || 0,
      category: data.category || 'outro',
      description: data.description || '',
      counterparty: data.counterparty || 'Fornecedor / Responsável',
      dueDate: data.hasNoForecast ? null : (data.dueDate || null),
      hasNoForecast: !!data.hasNoForecast,
      priority: data.priority || 'media',
      status: data.status || 'pendente',
      receipt: data.receipt || null,
      createdByUid: effective.uid,
      createdByName: effective.displayName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await setDocById('financial_bills', billId, bill);
    upsertInCachedList<FinancialBill>('financial_bills_snapshot', bill, true);
    return bill;
  },

  async updateFinancialBill(id: string, updates: Partial<FinancialBill>): Promise<void> {
    const updatedAt = new Date().toISOString();
    await updateDocById('financial_bills', id, {
      ...updates,
      updatedAt,
    });
    patchInCachedList<FinancialBill>('financial_bills_snapshot', id, { ...updates, updatedAt });
  },

  async deleteFinancialBill(id: string): Promise<void> {
    await deleteDocById('financial_bills', id);
    removeFromCachedList<FinancialBill>('financial_bills_snapshot', id);
  },

  async settleFinancialBill(
    bill: FinancialBill,
    paymentMethod: FinancialPaymentMethod = 'pix',
    createTransaction: boolean = true
  ): Promise<FinancialTransaction | null> {
    await api.updateFinancialBill(bill.id, {
      status: 'pago',
      paidAt: new Date().toISOString(),
    });

    if (createTransaction) {
      const tx = await api.createFinancialTransaction({
        type: bill.type === 'a_pagar' ? 'saida' : 'entrada',
        title: bill.title,
        amount: bill.amount,
        date: new Date().toISOString().split('T')[0],
        category: bill.category,
        description: `Liquidação de conta (${bill.type === 'a_pagar' ? 'Conta Paga' : 'Conta Recebida'}): ${bill.description}`,
        counterparty: bill.counterparty,
        paymentMethod,
        receipt: bill.receipt || null,
        status: 'confirmado',
      });
      return tx;
    }
    return null;
  },

  async uploadFinancialReceipt(file: File): Promise<FinancialReceipt> {
    const isImage = file.type.startsWith('image/');
    const isPdf = file.type.includes('pdf') || file.name.toLowerCase().endsWith('.pdf');
    const docType: 'image' | 'pdf' | 'document' = isImage ? 'image' : (isPdf ? 'pdf' : 'document');

    try {
      const url = await uploadToFirebaseStorage(
        file,
        `receipts/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_')}`,
        file.type || 'application/octet-stream'
      );
      return { url, name: file.name, type: docType, size: file.size };
    } catch {}

    try {
      const res = await uploadBinaryToServerFallback(
        file,
        `recibo_${Date.now()}_${file.name}`,
        file.type || 'application/octet-stream'
      );
      if (res?.downloadUrl) {
        return { url: res.downloadUrl, name: file.name, type: docType, size: file.size };
      }
    } catch {}

    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          url: reader.result as string,
          name: file.name,
          type: docType,
          size: file.size,
        });
      };
      reader.onerror = () => reject(new Error('Falha ao ler arquivo de comprovante'));
      reader.readAsDataURL(file);
    });
  },

  // ==========================================
  // SISTEMA DE EVENTOS PÚBLICOS COM INSCRIÇÃO & QR CODE
  // ==========================================
  subscribePublicEvents(callback: (events: PublicRegistrationEvent[]) => void): () => void {
    return subscribeCollection<PublicRegistrationEvent>('public_events', (list) => {
      const sorted = [...list].sort(
        (a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime()
      );
      callback(sorted);
    });
  },

  async getPublicEvents(): Promise<PublicRegistrationEvent[]> {
    try {
      const list = await listCol<PublicRegistrationEvent>('public_events');
      list.sort((a, b) => new Date(b.date || b.createdAt).getTime() - new Date(a.date || a.createdAt).getTime());
      return list;
    } catch (err) {
      console.warn('Could not load public events:', err);
      return [];
    }
  },

  async getPublicEventById(id: string): Promise<PublicRegistrationEvent | null> {
    return await getDocById<PublicRegistrationEvent>('public_events', id);
  },

  async createPublicEvent(data: Partial<PublicRegistrationEvent>): Promise<PublicRegistrationEvent> {
    const effective = api.getEffectiveUser();
    const eventId = `pubevent_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const defaultStandardFields = {
      fullName: { enabled: true, required: true, label: 'Nome Completo' },
      phone: { enabled: true, required: true, label: 'Telefone / WhatsApp' },
      email: { enabled: true, required: false, label: 'E-mail' },
      church: { enabled: true, required: false, label: 'Igreja / Congregação' },
      area: { enabled: true, required: false, label: 'Área' },
      responsibleLeader: { enabled: true, required: false, label: 'Líder Responsável' },
      responsiblePastor: { enabled: true, required: false, label: 'Pastor Responsável' },
    };

    const event: PublicRegistrationEvent = {
      id: eventId,
      name: data.name || 'Novo Evento Público',
      description: data.description || '',
      date: data.date || new Date().toISOString().split('T')[0],
      time: data.time || '19:30',
      location: data.location || 'IEADAM Petrópolis B - Templo Central',
      bannerUrl: data.bannerUrl || null,
      themeColor: data.themeColor || 'amber',
      rulesAndNotes: data.rulesAndNotes || '• Chegue com 15 minutos de antecedência.\n• Apresente seu comprovante ou QR Code na entrada.\n• Evento sujeito à lotação do espaço.',
      maxRegistrations: data.maxRegistrations || null,
      status: data.status || 'aberto',
      standardFields: data.standardFields || defaultStandardFields,
      customFields: data.customFields || [],
      createdByUid: effective.uid,
      createdByName: effective.displayName,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await setDocById('public_events', eventId, event);
    return event;
  },

  async updatePublicEvent(id: string, updates: Partial<PublicRegistrationEvent>): Promise<void> {
    await updateDocById('public_events', id, {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  },

  async deletePublicEvent(id: string): Promise<void> {
    const regs = await listCol<EventRegistration & { firestoreDocId?: string }>('event_registrations');
    const ops: { type: 'delete'; col: string; id: string }[] = [
      { type: 'delete', col: 'public_events', id },
      ...regs
        .filter((r) => r.eventId === id)
        .map((r) => ({ type: 'delete' as const, col: 'event_registrations', id: (r as any).firestoreDocId || r.id })),
    ];
    await batchWrite(ops);
  },

  subscribeEventRegistrations(eventId: string, callback: (registrations: EventRegistration[]) => void): () => void {
    return subscribeCollection<EventRegistration>('event_registrations', (items) => {
      const list = items
        .filter((r) => r.eventId === eventId)
        .sort((a, b) => new Date(b.registeredAt).getTime() - new Date(a.registeredAt).getTime());
      callback(list);
    });
  },

  async getEventRegistrations(eventId: string): Promise<EventRegistration[]> {
    try {
      const items = await listCol<EventRegistration>('event_registrations');
      return items
        .filter((r) => r.eventId === eventId)
        .sort((a, b) => new Date(b.registeredAt).getTime() - new Date(a.registeredAt).getTime());
    } catch (err) {
      console.warn(`Could not load registrations for event ${eventId}:`, err);
      return [];
    }
  },

  async createEventRegistration(data: Partial<EventRegistration>): Promise<EventRegistration> {
    const regCode = `PTB-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const regId = `reg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const isPaid = !!data.isPaidEvent;
    const initialPaymentStatus = data.paymentStatus || (isPaid ? 'waiting_confirmation' : 'free');
    const timeoutMin = data.extendedMinutes || 10;
    const nowMs = Date.now();
    const expiresAt = data.paymentExpiresAt || new Date(nowMs + timeoutMin * 60 * 1000).toISOString();

    const qrPayload = JSON.stringify({
      id: regCode,
      evento: data.eventName || 'Evento IEADAM Petrópolis B',
      nome: data.fullName,
      telefone: data.phone,
      email: data.email || '',
      igreja: data.church || '',
      area: data.area || '',
      lider: data.responsibleLeader || '',
      pastor: data.responsiblePastor || '',
      pago: isPaid ? 'SIM' : 'GRATUITO',
      valor: isPaid && data.ticketPrice ? `R$ ${data.ticketPrice.toFixed(2)}` : 'R$ 0,00',
      status: initialPaymentStatus === 'paid' || initialPaymentStatus === 'free' ? 'CONFIRMADO' : 'AGUARDANDO_PAGAMENTO',
      dataHora: new Date().toISOString(),
    });

    const registration: EventRegistration = {
      id: regCode,
      eventId: data.eventId || '',
      eventName: data.eventName || '',
      fullName: data.fullName || '',
      phone: data.phone || '',
      email: data.email || '',
      church: data.church || '',
      area: data.area || '',
      responsibleLeader: data.responsibleLeader || '',
      responsiblePastor: data.responsiblePastor || '',
      customResponses: data.customResponses || {},
      status: isPaid && initialPaymentStatus !== 'paid' ? 'pendente' : 'confirmada',
      qrCodeData: qrPayload,
      registeredAt: new Date().toISOString(),
      isPaidEvent: isPaid,
      ticketPrice: data.ticketPrice || 0,
      paymentType: data.paymentType || 'pix',
      paymentStatus: initialPaymentStatus,
      paymentRequestedAt: new Date().toISOString(),
      paymentExpiresAt: expiresAt,
      extendedMinutes: 0,
      maxWaitExceeded: false,
      paidConfirmedAt: initialPaymentStatus === 'paid' ? new Date().toISOString() : null,
    };

    await setDocById('event_registrations', regId, {
      ...registration,
      firestoreDocId: regId,
    });
    return { ...registration, id: regCode };
  },

  subscribeSingleRegistration(registrationId: string, callback: (reg: EventRegistration | null) => void): () => void {
    return subscribeCollection<EventRegistration & { firestoreDocId?: string }>('event_registrations', (items) => {
      const match = items.find((r) => r.id === registrationId || r.firestoreDocId === registrationId);
      callback(match || null);
    });
  },

  async findRegistrationDocKey(idOrCode: string): Promise<{ docKey: string; record: EventRegistration } | null> {
    const items = await listCol<EventRegistration & { firestoreDocId?: string }>('event_registrations');
    const found = items.find((r) => r.id === idOrCode || r.firestoreDocId === idOrCode);
    if (!found) return null;
    return { docKey: found.firestoreDocId || found.id, record: found };
  },

  async updateEventRegistration(id: string, updates: Partial<EventRegistration>): Promise<void> {
    const found = await api.findRegistrationDocKey(id);
    const key = found?.docKey || id;
    await updateDocById('event_registrations', key, updates);
  },

  async getEventRegistrationByCode(code: string): Promise<EventRegistration | null> {
    const cleanCode = code.trim();
    if (!cleanCode) return null;
    const found = await api.findRegistrationDocKey(cleanCode);
    return found?.record || null;
  },

  async markRegistrationCheckIn(
    id: string,
    present: boolean,
    adminUser?: { uid: string; name: string }
  ): Promise<EventRegistration | null> {
    const nowIso = new Date().toISOString();
    const updates: Partial<EventRegistration> = {
      status: present ? 'presente' : 'confirmada',
      checkInAt: present ? nowIso : null,
      checkedInByUid: present ? adminUser?.uid || null : null,
      checkedInByName: present ? adminUser?.name || 'Credenciamento' : null,
    };

    const found = await api.findRegistrationDocKey(id);
    if (!found) return null;
    await updateDocById('event_registrations', found.docKey, updates);
    const updatedRecord: EventRegistration = { ...found.record, ...updates };
    return updatedRecord;
  },

  async getEventRegistrationsSummary(
    forceRefresh = false
  ): Promise<Record<string, EventRegistrationsSummary>> {
    const items = await listColCached<EventRegistration>(
      'event_registrations',
      'event_registrations_snapshot',
      forceRefresh
    );
    const map: Record<string, EventRegistrationsSummary> = {};
    items.forEach((r) => {
      if (!r.eventId) return;
      if (!map[r.eventId]) {
        map[r.eventId] = {
          total: 0,
          waiting: 0,
          paid: 0,
          rejected: 0,
          cashboxBalance: 0,
          pendingBalance: 0,
          rejectedBalance: 0,
        };
      }
      const s = map[r.eventId];
      s.total += 1;
      const price = Number(r.ticketPrice) || 0;
      if (r.paymentStatus === 'paid') {
        s.paid += 1;
        s.cashboxBalance += price;
      } else if (r.paymentStatus === 'waiting_confirmation') {
        s.waiting += 1;
        s.pendingBalance += price;
      } else if (r.paymentStatus === 'rejected' || r.status === 'cancelada') {
        s.rejected += 1;
        s.rejectedBalance += price;
      }
    });
    return map;
  },

  subscribeAllEventRegistrationsSummary(
    callback: (summaryMap: Record<string, EventRegistrationsSummary>) => void
  ): () => void {
    let active = true;
    api
      .getEventRegistrationsSummary(false)
      .then((map) => {
        if (active) callback(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  },

  async appendEventCashboxMovement(
    eventId: string,
    movement: Omit<EventCashboxMovement, 'id' | 'timestamp'>
  ): Promise<void> {
    if (!eventId) return;
    try {
      await runTransaction(db, async (tx) => {
        const refEv = doc(db, 'public_events', eventId);
        const snap = await tx.get(refEv);
        if (!snap.exists()) return;
        const evData = snap.data() as PublicRegistrationEvent;
        const prevMovements = Array.isArray(evData.cashboxMovements) ? evData.cashboxMovements : [];
        const newEntry: EventCashboxMovement = {
          id: `cx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          timestamp: new Date().toISOString(),
          ...movement,
        };
        const updatedMovements = [newEntry, ...prevMovements].slice(0, 120);
        tx.update(refEv, removeUndefinedValues({
          cashboxMovements: updatedMovements,
          updatedAt: new Date().toISOString(),
        }));
      });
    } catch (error) {
      console.warn('Could not append event cashbox movement:', error);
    }
  },

  async confirmRegistrationPayment(
    id: string,
    adminUser?: { uid?: string; name?: string },
    fallbackPrice?: number
  ): Promise<{ wasAlreadyPaid: boolean; amount: number }> {
    const found = await api.findRegistrationDocKey(id);
    const key = found?.docKey || id;
    const existing = found?.record;

    const wasAlreadyPaid = existing?.paymentStatus === 'paid';
    const effectivePrice = Number(existing?.ticketPrice) || Number(fallbackPrice) || 0;

    await updateDocById('event_registrations', key, {
      paymentStatus: 'paid',
      status: 'confirmada',
      ticketPrice: effectivePrice,
      paidConfirmedAt: new Date().toISOString(),
      confirmedByAdminUid: adminUser?.uid || 'admin',
      confirmedByAdminName: adminUser?.name || 'Administrador / Vendedor',
      maxWaitExceeded: false,
      rejectionReason: null,
    });

    if (!wasAlreadyPaid && existing?.eventId) {
      await api.appendEventCashboxMovement(existing.eventId, {
        type: 'entrada',
        amount: effectivePrice,
        registrationId: existing.id || id,
        attendeeName: existing.fullName || 'Participante',
        paymentType: existing.paymentType,
        reason: 'Pagamento confirmado',
        adminName: adminUser?.name || 'Administrador / Vendedor',
      });
    }

    return { wasAlreadyPaid, amount: effectivePrice };
  },

  async rejectRegistrationPayment(
    id: string,
    reason?: string,
    adminUser?: { uid?: string; name?: string }
  ): Promise<{ wasPaid: boolean; amount: number }> {
    const found = await api.findRegistrationDocKey(id);
    const key = found?.docKey || id;
    const existing = found?.record;

    const wasPaid = existing?.paymentStatus === 'paid';
    const amount = Number(existing?.ticketPrice) || 0;

    await updateDocById('event_registrations', key, {
      paymentStatus: 'rejected',
      status: 'cancelada',
      paidConfirmedAt: null,
      rejectionReason: reason || 'Pagamento não identificado ou cancelado pelo administrador.',
    });

    if (wasPaid && existing?.eventId) {
      await api.appendEventCashboxMovement(existing.eventId, {
        type: 'estorno',
        amount,
        registrationId: existing.id || id,
        attendeeName: existing.fullName || 'Participante',
        paymentType: existing.paymentType,
        reason: 'Pagamento cancelado (Não Pagou)',
        adminName: adminUser?.name || 'Administrador / Vendedor',
      });
    }

    return { wasPaid, amount };
  },

  async extendRegistrationWaitTime(id: string, additionalMinutes: number = 5): Promise<void> {
    const found = await api.findRegistrationDocKey(id);
    const key = found?.docKey || id;
    const existing = found?.record;

    const currentExpires = existing?.paymentExpiresAt ? new Date(existing.paymentExpiresAt).getTime() : Date.now();
    const baseTime = Math.max(Date.now(), currentExpires);
    const newExpires = new Date(baseTime + additionalMinutes * 60 * 1000).toISOString();
    const prevExtended = existing?.extendedMinutes || 0;

    await updateDocById('event_registrations', key, {
      paymentExpiresAt: newExpires,
      extendedMinutes: prevExtended + additionalMinutes,
      maxWaitExceeded: false,
      paymentStatus: 'waiting_confirmation',
      status: 'pendente',
    });
  },

  async resetRegistrationToWaiting(
    id: string,
    minutes: number = 10,
    adminUser?: { uid?: string; name?: string }
  ): Promise<{ wasPaid: boolean; amount: number }> {
    const found = await api.findRegistrationDocKey(id);
    const key = found?.docKey || id;
    const existing = found?.record;

    const wasPaid = existing?.paymentStatus === 'paid';
    const amount = Number(existing?.ticketPrice) || 0;
    const newExpires = new Date(Date.now() + minutes * 60 * 1000).toISOString();

    await updateDocById('event_registrations', key, {
      paymentStatus: 'waiting_confirmation',
      status: 'pendente',
      paidConfirmedAt: null,
      paymentExpiresAt: newExpires,
      maxWaitExceeded: false,
    });

    if (wasPaid && existing?.eventId) {
      await api.appendEventCashboxMovement(existing.eventId, {
        type: 'estorno',
        amount,
        registrationId: existing.id || id,
        attendeeName: existing.fullName || 'Participante',
        paymentType: existing.paymentType,
        reason: 'Confirmação revertida para a fila',
        adminName: adminUser?.name || 'Administrador / Vendedor',
      });
    }

    return { wasPaid, amount };
  },

  async deleteEventRegistration(
    id: string,
    adminUser?: { uid?: string; name?: string }
  ): Promise<{ wasPaid: boolean; amount: number }> {
    const found = await api.findRegistrationDocKey(id);
    const key = found?.docKey || id;
    const existing = found?.record;

    const wasPaid = existing?.paymentStatus === 'paid';
    const amount = Number(existing?.ticketPrice) || 0;

    await deleteDocById('event_registrations', key);

    if (wasPaid && existing?.eventId) {
      await api.appendEventCashboxMovement(existing.eventId, {
        type: 'estorno',
        amount,
        registrationId: existing.id || id,
        attendeeName: existing.fullName || 'Participante',
        paymentType: existing.paymentType,
        reason: 'Inscrição paga excluída',
        adminName: adminUser?.name || 'Administrador / Vendedor',
      });
    }

    return { wasPaid, amount };
  },

  async uploadEventBanner(file: File): Promise<string> {
    return api.uploadChurchImage(file, 'banner');
  },

  async uploadChurchImage(file: File, prefix = 'church'): Promise<string> {
    try {
      return await uploadToFirebaseStorage(
        file,
        `church_images/${prefix}_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_')}`,
        file.type || 'image/jpeg'
      );
    } catch {}

    try {
      const res = await uploadBinaryToServerFallback(
        file,
        `${prefix}_${Date.now()}_${file.name}`,
        file.type || 'image/jpeg'
      );
      if (res?.downloadUrl) return res.downloadUrl;
    } catch (err) {
      console.warn('Image upload via /api/upload fallback to canvas/FileReader:', err);
    }

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxDim = 1200;
          let w = img.width;
          let h = img.height;
          if (w > h) {
            if (w > maxDim) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            }
          } else {
            if (h > maxDim) {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.88));
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    });
  },

  async seedInitialTeamScheduleIfEmpty(): Promise<void> {
    // Existing Firestore data is preserved as-is
  },

  // ==========================================
  // SISTEMA DE CHAMADA, PRESENÇA & FALTAS DE MEMBROS (FIRESTORE TRANSACTIONS)
  // ==========================================
  async ensureInitialAttendanceRoster(forceRestore = false): Promise<void> {
    try {
      if (!forceRestore) {
        const seedMarker = await getDocById<any>('settings', 'attendance_roster_seeded').catch(() => null);
        if (seedMarker?.seeded) return;

        const existingDepts = await getDocs(collection(db, 'attendance_departments'));
        if (!existingDepts.empty) {
          await setDocById(
            'settings',
            'attendance_roster_seeded',
            { seeded: true, updatedAt: new Date().toISOString() },
            true
          ).catch(() => {});
          return;
        }
      }

      const now = new Date().toISOString();
      const { departments, members } = buildInitialRoster(now);
      const ops: { type: 'set'; col: string; id: string; data: any; merge?: boolean }[] = [
        ...departments.map((d) => ({
          type: 'set' as const,
          col: 'attendance_departments',
          id: d.id,
          data: d,
          merge: true,
        })),
        ...members.map((m) => ({
          type: 'set' as const,
          col: 'attendance_members',
          id: m.id,
          data: m,
          merge: true,
        })),
        {
          type: 'set',
          col: 'settings',
          id: 'attendance_roster_seeded',
          data: { seeded: true, updatedAt: now },
          merge: true,
        },
      ];
      await batchWrite(ops);
    } catch (error) {
      console.warn('Could not ensure initial attendance roster:', error);
    }
  },

  subscribeAttendanceDepartments(callback: (departments: AttendanceDepartment[]) => void) {
    return subscribeCollection<AttendanceDepartment>('attendance_departments', (list) => {
      const sorted = [...list].sort(
        (a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name, 'pt-BR')
      );
      callback(sorted);
    });
  },

  subscribeAttendanceMembers(callback: (members: AttendanceMember[]) => void) {
    return subscribeCollection<AttendanceMember>('attendance_members', (list) => {
      const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      callback(sorted);
    });
  },

  subscribeAttendanceCalls(callback: (calls: AttendanceCall[]) => void) {
    return subscribeCollection<AttendanceCall>('attendance_calls', (list) => {
      const sorted = [...list].sort(
        (a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)
      );
      callback(sorted);
    });
  },

  async createAttendanceDepartment(
    name: string,
    kind: AttendanceDepartmentKind,
    order = 99
  ): Promise<AttendanceDepartment> {
    const effective = api.getEffectiveUser();
    const now = new Date().toISOString();
    const id = `dept_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const dept: AttendanceDepartment = {
      id,
      name: name.trim(),
      kind,
      order,
      createdByUid: effective.uid,
      createdByName: effective.displayName,
      createdAt: now,
      updatedAt: now,
    };

    await setDocById('attendance_departments', id, dept);
    return dept;
  },

  async updateAttendanceDepartment(
    departmentId: string,
    updates: { name: string; kind: AttendanceDepartmentKind; order?: number }
  ): Promise<void> {
    const now = new Date().toISOString();
    await updateDocById('attendance_departments', departmentId, {
      name: updates.name.trim(),
      kind: updates.kind,
      ...(updates.order !== undefined ? { order: updates.order } : {}),
      updatedAt: now,
    });
  },

  async deleteAttendanceDepartment(departmentId: string, _departmentName?: string): Promise<void> {
    const members = await listCol<AttendanceMember>('attendance_members');
    const deptMembers = members.filter((m) => m.departmentId === departmentId);

    await batchWrite([
      ...deptMembers.map((m) => ({ type: 'delete' as const, col: 'attendance_members', id: m.id })),
      { type: 'delete', col: 'attendance_departments', id: departmentId },
    ]);
  },

  async createAttendanceMember(
    departmentId: string,
    name: string,
    extra?: {
      roleTitle?: string;
      phone?: string;
      email?: string;
      congregation?: string;
      area?: string;
      notes?: string;
      birthDate?: string;
      gender?: 'Masc.' | 'Fem.' | '';
      conversionDate?: string;
      previouslyBaptized?: 'sim' | 'nao' | '';
      baptismDate?: string;
      recommendingPastor?: string;
      baptismRegistrationId?: string;
    }
  ): Promise<AttendanceMember> {
    const effective = api.getEffectiveUser();
    const now = new Date().toISOString();
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    const id = `mem_${Date.now()}_${rand.toLowerCase()}`;
    const memberCode = `PTB-MEM-${Date.now().toString().slice(-5)}-${rand}`;
    const member: AttendanceMember = {
      id,
      departmentId,
      name: name.trim(),
      memberCode,
      roleTitle: extra?.roleTitle?.trim() || undefined,
      phone: extra?.phone?.trim() || undefined,
      email: extra?.email?.trim() || undefined,
      congregation: extra?.congregation?.trim() || 'IEADAM Petrópolis B',
      area: extra?.area?.trim() || undefined,
      notes: extra?.notes?.trim() || undefined,
      birthDate: extra?.birthDate?.trim() || undefined,
      gender: extra?.gender || undefined,
      conversionDate: extra?.conversionDate?.trim() || undefined,
      previouslyBaptized: extra?.previouslyBaptized || undefined,
      baptismDate: extra?.baptismDate?.trim() || undefined,
      recommendingPastor: extra?.recommendingPastor?.trim() || undefined,
      baptismRegistrationId: extra?.baptismRegistrationId || undefined,
      createdByUid: effective.uid,
      createdByName: effective.displayName,
      createdAt: now,
      updatedAt: now,
    };

    await setDocById('attendance_members', id, member);
    return member;
  },

  async updateAttendanceMember(
    memberId: string,
    updates: {
      name: string;
      departmentId: string;
      roleTitle?: string;
      phone?: string;
      email?: string;
      congregation?: string;
      area?: string;
      notes?: string;
      birthDate?: string;
      gender?: 'Masc.' | 'Fem.' | '';
      conversionDate?: string;
      previouslyBaptized?: 'sim' | 'nao' | '';
      baptismDate?: string;
      recommendingPastor?: string;
      baptismRegistrationId?: string;
    }
  ): Promise<void> {
    const now = new Date().toISOString();
    await updateDocById('attendance_members', memberId, {
      name: updates.name.trim(),
      departmentId: updates.departmentId,
      roleTitle: updates.roleTitle?.trim() || '',
      phone: updates.phone?.trim() || '',
      email: updates.email?.trim() || '',
      congregation: updates.congregation?.trim() || 'IEADAM Petrópolis B',
      area: updates.area?.trim() || '',
      notes: updates.notes?.trim() || '',
      birthDate: updates.birthDate?.trim() || '',
      gender: updates.gender || '',
      conversionDate: updates.conversionDate?.trim() || '',
      previouslyBaptized: updates.previouslyBaptized || '',
      baptismDate: updates.baptismDate?.trim() || '',
      recommendingPastor: updates.recommendingPastor?.trim() || '',
      ...(updates.baptismRegistrationId !== undefined
        ? { baptismRegistrationId: updates.baptismRegistrationId }
        : {}),
      updatedAt: now,
    });
  },

  async deleteAttendanceMember(memberId: string, _memberName?: string): Promise<void> {
    await deleteDocById('attendance_members', memberId);
  },

  async claimAttendanceCall(
    callBase: AttendanceCall,
    operator?: { uid: string; name: string; email?: string }
  ): Promise<AttendanceCall> {
    const effective = api.getEffectiveUser();
    const op = {
      uid: operator?.uid || effective.uid,
      name: operator?.name || effective.displayName,
      email: operator?.email || effective.email || '',
    };
    const now = new Date().toISOString();

    return await runTransaction(db, async (tx) => {
      const refDoc = doc(db, 'attendance_calls', callBase.id);
      const snap = await tx.get(refDoc);
      const existing = snap.exists() ? (snap.data() as AttendanceCall) : null;

      if (existing?.activeOperatorUid && existing.activeOperatorUid !== op.uid) {
        throw new Error(`ATTENDANCE_LOCKED:${existing.activeOperatorName || 'Outro membro'}`);
      }

      const nextPayload: AttendanceCall = removeUndefinedValues({
        ...(existing || callBase),
        id: callBase.id,
        activeOperatorUid: op.uid,
        activeOperatorName: op.name,
        activeOperatorEmail: op.email || '',
        activeOperatorStartedAt:
          existing?.activeOperatorUid === op.uid && existing.activeOperatorStartedAt
            ? existing.activeOperatorStartedAt
            : now,
        callStatus: 'em_andamento',
        updatedByUid: op.uid,
        updatedByName: op.name,
        updatedAt: now,
        createdAt: existing?.createdAt || callBase.createdAt || now,
        createdByUid: existing?.createdByUid || callBase.createdByUid || op.uid,
        createdByName: existing?.createdByName || callBase.createdByName || op.name,
      });

      tx.set(refDoc, nextPayload);
      return nextPayload;
    });
  },

  async releaseAttendanceCall(
    callId: string,
    operator?: { uid: string; name: string },
    markFinished = false
  ): Promise<AttendanceCall | null> {
    const effective = api.getEffectiveUser();
    const op = {
      uid: operator?.uid || effective.uid,
      name: operator?.name || effective.displayName,
    };
    const now = new Date().toISOString();

    return await runTransaction(db, async (tx) => {
      const refDoc = doc(db, 'attendance_calls', callId);
      const snap = await tx.get(refDoc);
      if (!snap.exists()) return null;

      const existing = snap.data() as AttendanceCall;
      if (existing.activeOperatorUid && existing.activeOperatorUid !== op.uid) {
        throw new Error(`ATTENDANCE_LOCKED:${existing.activeOperatorName || 'Outro membro'}`);
      }

      const nextPayload: AttendanceCall = removeUndefinedValues({
        ...existing,
        id: callId,
        activeOperatorUid: null,
        activeOperatorName: null,
        activeOperatorEmail: null,
        activeOperatorStartedAt: null,
        callStatus: markFinished ? 'finalizada' : 'aberta',
        updatedByUid: op.uid,
        updatedByName: op.name,
        updatedAt: now,
      });

      tx.set(refDoc, nextPayload);
      return nextPayload;
    });
  },

  async saveAttendanceCall(
    call: AttendanceCall,
    options?: { autoClaimIfFree?: boolean; operator?: { uid: string; name: string; email?: string } }
  ): Promise<AttendanceCall> {
    const effective = api.getEffectiveUser();
    const op = {
      uid: options?.operator?.uid || effective.uid,
      name: options?.operator?.name || effective.displayName,
      email: options?.operator?.email || effective.email || '',
    };
    const now = new Date().toISOString();

    return await runTransaction(db, async (tx) => {
      const refDoc = doc(db, 'attendance_calls', call.id);
      const snap = await tx.get(refDoc);
      const existing = snap.exists() ? (snap.data() as AttendanceCall) : null;

      if (existing?.activeOperatorUid && existing.activeOperatorUid !== op.uid) {
        throw new Error(`ATTENDANCE_LOCKED:${existing.activeOperatorName || 'Outro membro'}`);
      }

      const shouldClaim =
        options?.autoClaimIfFree !== false &&
        (!existing || !existing.activeOperatorUid || existing.activeOperatorUid === op.uid);

      const payload: AttendanceCall = removeUndefinedValues({
        ...call,
        activeOperatorUid:
          call.activeOperatorUid !== undefined
            ? call.activeOperatorUid
            : shouldClaim
            ? op.uid
            : existing?.activeOperatorUid ?? null,
        activeOperatorName:
          call.activeOperatorName !== undefined
            ? call.activeOperatorName
            : shouldClaim
            ? op.name
            : existing?.activeOperatorName ?? null,
        activeOperatorEmail:
          call.activeOperatorEmail !== undefined
            ? call.activeOperatorEmail
            : shouldClaim
            ? op.email || ''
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
        updatedByUid: op.uid,
        updatedByName: op.name,
        updatedAt: now,
        createdAt: existing?.createdAt || call.createdAt || now,
        createdByUid: existing?.createdByUid || call.createdByUid || op.uid,
        createdByName: existing?.createdByName || call.createdByName || op.name,
      });

      tx.set(refDoc, payload);
      return payload;
    });
  },

  async markMemberPresentByQr(
    callBase: AttendanceCall,
    member: AttendanceMember,
    department: AttendanceDepartment | undefined,
    operator?: { uid: string; name: string; email?: string }
  ): Promise<{
    outcome: 'checked_in_now' | 'already_present';
    call: AttendanceCall;
    entry: AttendanceEntry;
  }> {
    const effective = api.getEffectiveUser();
    const op = {
      uid: operator?.uid || effective.uid,
      name: operator?.name || effective.displayName,
      email: operator?.email || effective.email || '',
    };
    const now = new Date().toISOString();

    const txResult = await runTransaction(db, async (tx) => {
      const refDoc = doc(db, 'attendance_calls', callBase.id);
      const snap = await tx.get(refDoc);
      const existing = snap.exists() ? (snap.data() as AttendanceCall) : null;

      if (existing?.activeOperatorUid && existing.activeOperatorUid !== op.uid) {
        throw new Error(`ATTENDANCE_LOCKED:${existing.activeOperatorName || 'Outro membro'}`);
      }

      const baseRecords = existing?.records || callBase.records || {};
      const existingEntry = baseRecords[member.id];
      if (existingEntry?.status === 'presente') {
        return {
          outcome: 'already_present' as const,
          call: existing || callBase,
          entry: existingEntry,
        };
      }

      const entry: AttendanceEntry = {
        memberId: member.id,
        memberName: member.name,
        departmentId: member.departmentId,
        departmentName: department?.name || existingEntry?.departmentName || 'Geral',
        status: 'presente',
        markedByUid: op.uid,
        markedByName: op.name,
        markedAt: now,
      };

      const baseIncluded = existing?.includedMemberIds || callBase.includedMemberIds || [];
      const nextIncluded = baseIncluded.includes(member.id)
        ? baseIncluded
        : [...baseIncluded, member.id];

      const nextCall: AttendanceCall = removeUndefinedValues({
        ...(existing || callBase),
        id: callBase.id,
        includedMemberIds: nextIncluded,
        records: {
          ...baseRecords,
          [member.id]: entry,
        },
        activeOperatorUid: op.uid,
        activeOperatorName: op.name,
        activeOperatorEmail: op.email || '',
        activeOperatorStartedAt:
          existing?.activeOperatorUid === op.uid && existing.activeOperatorStartedAt
            ? existing.activeOperatorStartedAt
            : now,
        callStatus: 'em_andamento',
        updatedByUid: op.uid,
        updatedByName: op.name,
        updatedAt: now,
        createdAt: existing?.createdAt || callBase.createdAt || now,
        createdByUid: existing?.createdByUid || callBase.createdByUid || op.uid,
        createdByName: existing?.createdByName || callBase.createdByName || op.name,
      });

      tx.set(refDoc, nextCall);
      return {
        outcome: 'checked_in_now' as const,
        call: nextCall,
        entry,
      };
    });

    return txResult;
  },

  async deleteAttendanceCall(callId: string): Promise<void> {
    await deleteDocById('attendance_calls', callId);
  },

  // ==========================================
  // SECRETARIA — BATISMO NAS ÁGUAS
  // ==========================================
  getDefaultBaptismSettings(): BaptismFormSettings {
    return {
      id: 'default',
      status: 'aberto',
      churchTitle: 'IGREJA EVANGÉLICA ASSEMBLEIA DE DEUS NO AMAZONAS',
      formTitle: 'Ficha de Inscrição - Batismo nas Águas',
      subtitle: 'Ficha oficial de inscrição para o Batismo nas Águas',
      nextBaptismDate: '',
      baptismLocation: 'IEADAM Petrópolis B',
      pausedMessage:
        'As inscrições para o Batismo nas Águas estão temporariamente pausadas pela Secretaria. Aguarde a reabertura ou procure a equipe da igreja.',
      closedMessage:
        'As inscrições para este período de Batismo nas Águas foram encerradas pela Secretaria.',
      updatedAt: new Date().toISOString(),
    };
  },

  async getBaptismFormSettings(): Promise<BaptismFormSettings> {
    const defaults = api.getDefaultBaptismSettings();
    const normalizeSubtitle = (s: BaptismFormSettings): BaptismFormSettings => ({
      ...s,
      subtitle:
        !s.subtitle || /uso exclusivo da secretaria/i.test(s.subtitle)
          ? defaults.subtitle
          : s.subtitle,
    });
    const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T | null> =>
      Promise.race([
        promise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
      ]);

    try {
      const serverPromise = fetchServerDoc<BaptismFormSettings>('baptism_settings', 'default').catch(
        () => null
      );
      const fbPromise = getDocById<BaptismFormSettings>('baptism_settings', 'default').catch(
        () => null
      );

      const existing = await withTimeout(fbPromise, 2500);
      if (existing) {
        return normalizeSubtitle({ ...defaults, ...existing });
      }

      const srv = await withTimeout(serverPromise, 1500);
      return srv ? normalizeSubtitle({ ...defaults, ...srv }) : defaults;
    } catch {
      return defaults;
    }
  },

  subscribeBaptismFormSettings(callback: (settings: BaptismFormSettings) => void): () => void {
    const defaults = api.getDefaultBaptismSettings();
    return subscribeCollection<BaptismFormSettings>('baptism_settings', (items) => {
      const found = items.find((i) => i.id === 'default') || items[0];
      if (!found) {
        callback(defaults);
        return;
      }
      const merged = { ...defaults, ...found };
      if (!merged.subtitle || /uso exclusivo da secretaria/i.test(merged.subtitle)) {
        merged.subtitle = defaults.subtitle;
      }
      callback(merged);
    });
  },

  async updateBaptismFormSettings(
    updates: Partial<BaptismFormSettings>
  ): Promise<BaptismFormSettings> {
    const effective = api.getEffectiveUser();
    const current = await api.getBaptismFormSettings();
    const next: BaptismFormSettings = {
      ...current,
      ...updates,
      id: 'default',
      updatedByUid: effective.uid,
      updatedByName: effective.displayName,
      updatedAt: new Date().toISOString(),
    };
    await setDocById('baptism_settings', 'default', next, true);
    return next;
  },

  async resetBaptismFormSettings(): Promise<BaptismFormSettings> {
    const effective = api.getEffectiveUser();
    const defaults: BaptismFormSettings = {
      ...api.getDefaultBaptismSettings(),
      updatedByUid: effective.uid,
      updatedByName: effective.displayName,
      updatedAt: new Date().toISOString(),
    };
    await setDocById('baptism_settings', 'default', defaults, true);
    return defaults;
  },

  async clearAllBaptismRegistrations(): Promise<number> {
    const existing = await listCol<BaptismRegistration>('baptism_registrations');
    for (const item of existing) {
      await deleteDocById('baptism_registrations', item.id);
    }
    return existing.length;
  },

  async submitPublicBaptismRegistration(input: {
    fullName: string;
    cpf?: string;
    birthDate: string;
    age: string;
    gender: 'Masc.' | 'Fem.';
    naturalidade?: string;
    maritalStatus?: string;
    spouseName?: string;
    motherName?: string;
    fatherName?: string;
    phone: string;
    cep?: string;
    address?: string;
    congregation: string;
    guardianName?: string;
    declarationAccepted: boolean;
    declarationCity?: string;
    declarationDate?: string;
    allowWhenClosedByAdmin?: boolean;
  }): Promise<BaptismRegistration> {
    const settings = await api.getBaptismFormSettings();
    if (!input.allowWhenClosedByAdmin && settings.status !== 'aberto') {
      throw new Error(
        settings.status === 'pausado'
          ? settings.pausedMessage || 'Formulário temporariamente pausado pela Secretaria.'
          : settings.closedMessage || 'Inscrições para batismo encerradas no momento.'
      );
    }

    const now = new Date().toISOString();
    const year = new Date().getFullYear();
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    const id = `bat_${Date.now()}_${rand.toLowerCase()}`;
    const protocolNumber = `BAT-${year}-${rand}`;

    const record: BaptismRegistration = {
      id,
      protocolNumber,
      fullName: input.fullName.trim(),
      cpf: input.cpf?.trim() || '',
      birthDate: input.birthDate.trim(),
      age: String(input.age || '').trim(),
      gender: input.gender,
      naturalidade: input.naturalidade?.trim() || '',
      maritalStatus: input.maritalStatus?.trim() || '',
      spouseName: input.spouseName?.trim() || '',
      motherName: input.motherName?.trim() || '',
      fatherName: input.fatherName?.trim() || '',
      phone: input.phone.trim(),
      cep: input.cep?.trim() || '',
      address: input.address?.trim() || '',
      congregation: input.congregation.trim(),
      guardianName: input.guardianName?.trim() || '',
      declarationAccepted: Boolean(input.declarationAccepted),
      declarationCity: input.declarationCity?.trim() || 'Manaus / AM',
      declarationDate: input.declarationDate?.trim() || now.slice(0, 10),
      conversionDate: '',
      previouslyBaptized: '',
      recommendingPastor: '',
      baptismDate: settings.nextBaptismDate || '',
      receivedBy: '',
      secretaryNotes: '',
      status: 'pendente',
      createdAt: now,
      updatedAt: now,
    };

    try {
      await Promise.race([
        setDocById('baptism_registrations', id, record),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('FIRESTORE_WRITE_TIMEOUT')), 7000)
        ),
      ]);
      return record;
    } catch (err: any) {
      const msg = String(err?.message || '');
      // Preserve permission-denied / Firestore security diagnostics verbatim
      if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        throw err;
      }
      // On iOS/mobile network timeout or offline WebChannel stall, save to built-in app server so no registration is lost
      await putServerDoc('baptism_registrations', id, { ...record, localOnly: true }, false);
      return { ...record, localOnly: true } as BaptismRegistration;
    }
  },

  subscribeBaptismRegistrations(callback: (list: BaptismRegistration[]) => void): () => void {
    return subscribeCollection<BaptismRegistration>('baptism_registrations', (items) => {
      const sorted = [...items].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      callback(sorted);
    });
  },

  async updateBaptismRegistration(
    id: string,
    updates: Partial<BaptismRegistration>
  ): Promise<void> {
    const effective = api.getEffectiveUser();
    await updateDocById('baptism_registrations', id, {
      ...updates,
      updatedByUid: effective.uid,
      updatedByName: effective.displayName,
      updatedAt: new Date().toISOString(),
    });
  },

  async deleteBaptismRegistration(id: string, _candidateName?: string): Promise<void> {
    await deleteDocById('baptism_registrations', id);
  },

  async syncBaptismToAttendanceMember(
    registration: BaptismRegistration,
    targetDepartmentId?: string
  ): Promise<AttendanceMember> {
    const depts = await listCol<AttendanceDepartment>('attendance_departments');
    let deptId = targetDepartmentId || depts[0]?.id;
    if (!deptId) {
      const createdDept = await api.createAttendanceDepartment('Membros Gerais', 'departamento');
      deptId = createdDept.id;
    }

    const existingMembers = await listCol<AttendanceMember>('attendance_members');
    const found =
      (registration.linkedMemberId
        ? existingMembers.find((m) => m.id === registration.linkedMemberId)
        : undefined) ||
      existingMembers.find((m) => m.baptismRegistrationId === registration.id);

    if (found) {
      await api.updateAttendanceMember(found.id, {
        name: registration.fullName,
        departmentId: targetDepartmentId || found.departmentId || deptId,
        roleTitle: found.roleTitle || 'Membro',
        phone: registration.phone || found.phone,
        email: found.email,
        congregation: registration.congregation || found.congregation || 'IEADAM Petrópolis B',
        area: found.area,
        notes: found.notes || registration.secretaryNotes,
        birthDate: registration.birthDate || found.birthDate,
        gender: registration.gender || found.gender,
        conversionDate: registration.conversionDate || found.conversionDate,
        previouslyBaptized: registration.previouslyBaptized || found.previouslyBaptized,
        baptismDate: registration.baptismDate || found.baptismDate,
        recommendingPastor: registration.recommendingPastor || found.recommendingPastor,
        baptismRegistrationId: registration.id,
      });
      return { ...found, name: registration.fullName };
    }

    const createdMember = await api.createAttendanceMember(deptId, registration.fullName, {
      roleTitle: 'Novo Membro',
      phone: registration.phone,
      congregation: registration.congregation || 'IEADAM Petrópolis B',
      notes: registration.secretaryNotes || undefined,
      birthDate: registration.birthDate,
      gender: registration.gender,
      conversionDate: registration.conversionDate,
      previouslyBaptized: registration.previouslyBaptized,
      baptismDate: registration.baptismDate,
      recommendingPastor: registration.recommendingPastor,
      baptismRegistrationId: registration.id,
    });

    await updateDocById('baptism_registrations', registration.id, {
      linkedMemberId: createdMember.id,
      updatedAt: new Date().toISOString(),
    });

    return createdMember;
  },

  // ==========================================
  // CONFRA FIRE — FORMULÁRIO PÚBLICO + PAINEL ADMIN
  // ==========================================
  getDefaultConfraFireSettings(): ConfraFireSettings {
    return {
      id: 'default',
      eventName: 'CONFRA FIRE',
      subtitle: 'Confraternização de Jovens · Geração Fire',
      status: 'aberto',
      pixKey: 'fireegeracao@gmail.com',
      whatsappNumber: '559294472324',
      leaderName: 'Líder Rayssa',
      contributionValue: 0,
      eventDate: '2026-12-12',
      eventLocation: 'IEADAM Petrópolis B',
      pausedMessage:
        'As inscrições para a CONFRA FIRE estão temporariamente pausadas. Aguarde a reabertura com a equipe.',
      closedMessage:
        'As inscrições para esta edição da CONFRA FIRE foram encerradas pela organização.',
      updatedAt: new Date().toISOString(),
    };
  },

  async getConfraFireSettings(): Promise<ConfraFireSettings> {
    const defaults = api.getDefaultConfraFireSettings();
    const normalize = (doc?: ConfraFireSettings | null): ConfraFireSettings => {
      if (!doc) return defaults;
      const merged = { ...defaults, ...doc };
      if (!merged.whatsappNumber || merged.whatsappNumber === '559281968573') {
        merged.whatsappNumber = defaults.whatsappNumber;
      }
      if (!merged.leaderName || merged.leaderName === 'Líder Emilly') {
        merged.leaderName = defaults.leaderName;
      }
      return merged;
    };

    const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T | null> =>
      Promise.race([
        promise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
      ]);

    try {
      const serverPromise = fetchServerDoc<ConfraFireSettings>('confra_settings', 'default').catch(() => null);
      const fbPromise = getDocById<ConfraFireSettings>('confra_settings', 'default').catch(() => null);

      const existing = await withTimeout(fbPromise, 2500);
      if (existing) {
        return normalize(existing);
      }

      const srv = await withTimeout(serverPromise, 1500);
      return normalize(srv);
    } catch {
      return defaults;
    }
  },

  subscribeConfraFireSettings(callback: (settings: ConfraFireSettings) => void): () => void {
    const defaults = api.getDefaultConfraFireSettings();
    return subscribeCollection<ConfraFireSettings>('confra_settings', (items) => {
      const found = items.find((i) => i.id === 'default') || items[0];
      if (!found) {
        callback(defaults);
        return;
      }
      const merged = { ...defaults, ...found };
      if (!merged.whatsappNumber || merged.whatsappNumber === '559281968573') {
        merged.whatsappNumber = defaults.whatsappNumber;
      }
      if (!merged.leaderName || merged.leaderName === 'Líder Emilly') {
        merged.leaderName = defaults.leaderName;
      }
      callback(merged);
    });
  },

  async updateConfraFireSettings(
    updates: Partial<ConfraFireSettings>
  ): Promise<ConfraFireSettings> {
    const effective = api.getEffectiveUser();
    const current = await api.getConfraFireSettings();
    const next: ConfraFireSettings = {
      ...current,
      ...updates,
      id: 'default',
      updatedByUid: effective.uid,
      updatedByName: effective.displayName,
      updatedAt: new Date().toISOString(),
    };
    await setDocById('confra_settings', 'default', next, true);
    return next;
  },

  async submitConfraFireRegistration(input: {
    fullName: string;
    phone: string;
    birthDate: string;
    age: number;
    cellName: string;
    isMinor: boolean;
    guardianName?: string;
    guardianPhone?: string;
    allowWhenClosedByAdmin?: boolean;
  }): Promise<ConfraFireRegistration> {
    const settings = await api.getConfraFireSettings();
    if (!input.allowWhenClosedByAdmin && settings.status !== 'aberto') {
      throw new Error(
        settings.status === 'pausado'
          ? settings.pausedMessage || 'As inscrições estão temporariamente pausadas.'
          : settings.closedMessage || 'As inscrições foram encerradas no momento.'
      );
    }

    const now = new Date().toISOString();
    const year = new Date().getFullYear();
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    const id = `cf_${Date.now()}_${rand.toLowerCase()}`;
    const registrationCode = `CF-${year}-${rand}`;
    const safeCellName = input.cellName.trim().slice(0, 100);

    const qrCodeData = JSON.stringify({
      codigo: registrationCode,
      evento: 'CONFRA FIRE',
      nome: input.fullName.trim(),
      telefone: input.phone.trim(),
      nascimento: input.birthDate.trim(),
      idade: input.age,
      celula: safeCellName,
      menor: input.isMinor,
      responsavel: input.isMinor ? input.guardianName?.trim() || '' : '',
      telResponsavel: input.isMinor ? input.guardianPhone?.trim() || '' : '',
    });

    const record: ConfraFireRegistration = {
      id,
      registrationCode,
      fullName: input.fullName.trim().slice(0, 180),
      phone: input.phone.trim().slice(0, 40),
      birthDate: input.birthDate.trim().slice(0, 20),
      age: Number(input.age) || 0,
      cellName: safeCellName,
      isMinor: Boolean(input.isMinor),
      guardianName: input.isMinor ? (input.guardianName?.trim() || '').slice(0, 180) : '',
      guardianPhone: input.isMinor ? (input.guardianPhone?.trim() || '').slice(0, 40) : '',
      paymentStatus: 'pending',
      paidAmount: 0,
      paidConfirmedAt: null,
      confirmedByAdminUid: null,
      confirmedByAdminName: null,
      checkedIn: false,
      checkInAt: null,
      checkedInByName: null,
      qrCodeData,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await Promise.race([
        setDocById('confra_registrations', id, record),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('FIRESTORE_WRITE_TIMEOUT')), 7000)
        ),
      ]);
      return record;
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        throw err;
      }
      await putServerDoc('confra_registrations', id, { ...record, localOnly: true }, false);
      return { ...record, localOnly: true } as ConfraFireRegistration;
    }
  },

  subscribeConfraFireRegistrations(
    callback: (list: ConfraFireRegistration[]) => void
  ): () => void {
    return subscribeCollection<ConfraFireRegistration>('confra_registrations', (items) => {
      const sorted = [...items].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      callback(sorted);
    });
  },

  subscribeSingleConfraFireRegistration(
    idOrCode: string,
    callback: (reg: ConfraFireRegistration | null) => void
  ): () => void {
    const needle = idOrCode.trim().toLowerCase();
    return subscribeCollection<ConfraFireRegistration>('confra_registrations', (items) => {
      const match = items.find(
        (r) =>
          r.id.toLowerCase() === needle ||
          r.registrationCode.toLowerCase() === needle
      );
      callback(match || null);
    });
  },

  async getConfraFireRegistrationByCode(
    idOrCode: string
  ): Promise<ConfraFireRegistration | null> {
    const clean = idOrCode.trim();
    if (!clean) return null;
    const needle = clean.toLowerCase();
    if (needle.startsWith('cf_')) {
      const direct = await getDocById<ConfraFireRegistration>('confra_registrations', clean).catch(
        () => null
      );
      if (direct) return direct;
    }
    const items = await listCol<ConfraFireRegistration>('confra_registrations');
    return (
      items.find(
        (r) =>
          r.id.toLowerCase() === needle ||
          r.registrationCode.toLowerCase() === needle
      ) || null
    );
  },

  async confirmConfraFirePayment(
    id: string,
    amount: number,
    adminUser?: { uid?: string; name?: string }
  ): Promise<void> {
    const effective = api.getEffectiveUser();
    const now = new Date().toISOString();
    await updateDocById('confra_registrations', id, {
      paymentStatus: 'paid',
      paidAmount: Math.max(0, Number(amount) || 0),
      paidConfirmedAt: now,
      confirmedByAdminUid: adminUser?.uid || effective.uid,
      confirmedByAdminName: adminUser?.name || effective.displayName,
      updatedAt: now,
    });
  },

  async revertConfraFirePayment(id: string): Promise<void> {
    const now = new Date().toISOString();
    await updateDocById('confra_registrations', id, {
      paymentStatus: 'pending',
      paidAmount: 0,
      paidConfirmedAt: null,
      confirmedByAdminUid: null,
      confirmedByAdminName: null,
      updatedAt: now,
    });
  },

  async toggleConfraFireCheckIn(
    id: string,
    checkedIn: boolean,
    adminUser?: { uid?: string; name?: string }
  ): Promise<void> {
    const effective = api.getEffectiveUser();
    const now = new Date().toISOString();
    await updateDocById('confra_registrations', id, {
      checkedIn,
      checkInAt: checkedIn ? now : null,
      checkedInByName: checkedIn ? adminUser?.name || effective.displayName : null,
      updatedAt: now,
    });
  },

  async deleteConfraFireRegistration(id: string, _fullName?: string): Promise<void> {
    await deleteDocById('confra_registrations', id);
  },

  // ==========================================
  // PESQUISA — MINISTÉRIO DE MÍDIA E CRIATIVIDADE
  // ==========================================
  getDefaultMediaSurveySettings(): MediaSurveySettings {
    return {
      id: 'default',
      title: 'Pesquisa para melhoria da equipe de mídia',
      guidance:
        'Esta pesquisa reúne perguntas rápidas para avaliarmos o trabalho do ministério e identificarmos oportunidades de evolução. Pedimos que você responda com sinceridade e compartilhe sugestões, críticas construtivas e novas ideias — cada contribuição é fundamental para fortalecermos e aprimorarmos ainda mais a equipe de mídia.',
      status: 'aberto',
      pausedMessage:
        'A pesquisa está temporariamente pausada. Em breve voltaremos a receber respostas.',
      closedMessage:
        'Esta edição da pesquisa do Ministério de Mídia e Criatividade já foi encerrada.',
      updatedAt: new Date().toISOString(),
    };
  },

  async getMediaSurveySettings(): Promise<MediaSurveySettings> {
    const defaults = api.getDefaultMediaSurveySettings();
    const normalize = (raw?: MediaSurveySettings | null): MediaSurveySettings => {
      if (!raw) return defaults;
      const merged = { ...defaults, ...raw };
      if (
        !merged.title ||
        merged.title === 'Pesquisa de sugestão e melhorias do ministério de mídia e criatividade'
      ) {
        merged.title = defaults.title;
      }
      if (
        !merged.guidance ||
        merged.guidance.startsWith('São perguntas rápidas para que a equipe de mídia possa melhorar')
      ) {
        merged.guidance = defaults.guidance;
      }
      return merged;
    };

    const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T | null> =>
      Promise.race([
        promise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
      ]);

    try {
      const serverPromise = fetchServerDoc<MediaSurveySettings>(
        'media_survey_settings',
        'default'
      ).catch(() => null);
      const fbPromise = getDocById<MediaSurveySettings>(
        'media_survey_settings',
        'default'
      ).catch(() => null);

      const existing = await withTimeout(fbPromise, 2500);
      if (existing) {
        return normalize(existing);
      }

      const srv = await withTimeout(serverPromise, 1500);
      return normalize(srv);
    } catch {
      return defaults;
    }
  },

  subscribeMediaSurveySettings(
    callback: (settings: MediaSurveySettings) => void
  ): () => void {
    const defaults = api.getDefaultMediaSurveySettings();
    return subscribeCollection<MediaSurveySettings>('media_survey_settings', (items) => {
      const found = items.find((i) => i.id === 'default') || items[0];
      if (!found) {
        callback(defaults);
        return;
      }
      const merged = { ...defaults, ...found };
      if (
        !merged.title ||
        merged.title === 'Pesquisa de sugestão e melhorias do ministério de mídia e criatividade'
      ) {
        merged.title = defaults.title;
      }
      if (
        !merged.guidance ||
        merged.guidance.startsWith('São perguntas rápidas para que a equipe de mídia possa melhorar')
      ) {
        merged.guidance = defaults.guidance;
      }
      callback(merged);
    });
  },

  async updateMediaSurveySettings(
    updates: Partial<MediaSurveySettings>
  ): Promise<MediaSurveySettings> {
    const effective = api.getEffectiveUser();
    const current = await api.getMediaSurveySettings();
    const next: MediaSurveySettings = {
      ...current,
      ...updates,
      id: 'default',
      title: (updates.title ?? current.title).trim().slice(0, 200),
      guidance: (updates.guidance ?? current.guidance).trim().slice(0, 1000),
      pausedMessage: (updates.pausedMessage ?? current.pausedMessage ?? '').trim().slice(0, 1000),
      closedMessage: (updates.closedMessage ?? current.closedMessage ?? '').trim().slice(0, 1000),
      updatedByUid: effective.uid,
      updatedByName: effective.displayName,
      updatedAt: new Date().toISOString(),
    };
    await setDocById('media_survey_settings', 'default', next, true);
    return next;
  },

  async submitMediaSurveyResponse(input: {
    respondentName: string;
    whatsapp: string;
    performanceScore: number;
    improvementNeedScore: number;
    likedWork: string;
    suggestedActivities: string;
    whatToAdd: string;
    whatToImprove: string;
    suggestionsAndIdeas: string;
    allowWhenClosedByAdmin?: boolean;
  }): Promise<MediaSurveyResponse> {
    const settings = await api.getMediaSurveySettings();
    if (!input.allowWhenClosedByAdmin && settings.status !== 'aberto') {
      throw new Error(
        settings.status === 'pausado'
          ? settings.pausedMessage || 'A pesquisa está temporariamente pausada.'
          : settings.closedMessage || 'Esta pesquisa já foi encerrada.'
      );
    }

    const now = new Date().toISOString();
    const year = new Date().getFullYear();
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    const id = `pq_${Date.now()}_${rand.toLowerCase()}`;
    const responseCode = `PQ-${year}-${rand}`;

    const clampScore = (val: number) =>
      Math.min(10, Math.max(1, Math.round(Number(val) || 1)));

    const record: MediaSurveyResponse = {
      id,
      responseCode,
      respondentName: input.respondentName.trim().slice(0, 180),
      whatsapp: input.whatsapp.trim().slice(0, 40),
      performanceScore: clampScore(input.performanceScore),
      improvementNeedScore: clampScore(input.improvementNeedScore),
      likedWork: input.likedWork.trim().slice(0, 3000),
      suggestedActivities: input.suggestedActivities.trim().slice(0, 3000),
      whatToAdd: input.whatToAdd.trim().slice(0, 3000),
      whatToImprove: input.whatToImprove.trim().slice(0, 3000),
      suggestionsAndIdeas: input.suggestionsAndIdeas.trim().slice(0, 4000),
      createdAt: now,
      updatedAt: now,
    };

    try {
      await Promise.race([
        setDocById('media_survey_responses', id, record),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('FIRESTORE_WRITE_TIMEOUT')), 7000)
        ),
      ]);
      return record;
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        throw err;
      }
      await putServerDoc('media_survey_responses', id, { ...record, localOnly: true }, false);
      return { ...record, localOnly: true } as MediaSurveyResponse;
    }
  },

  subscribeMediaSurveyResponses(
    callback: (list: MediaSurveyResponse[]) => void
  ): () => void {
    return subscribeCollection<MediaSurveyResponse>('media_survey_responses', (items) => {
      const sorted = [...items].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      callback(sorted);
    });
  },

  async deleteMediaSurveyResponse(id: string, _respondentName?: string): Promise<void> {
    await deleteDocById('media_survey_responses', id);
  },

  // ==========================================
  // PESQUISAS E PROJETOS FUTUROS — MINISTÉRIO DE LOUVOR
  // ==========================================
  getDefaultFutureSurveyQuestions(): FutureSurveyQuestion[] {
    return [
      {
        id: 'q1',
        text: 'Como a equipe organiza a escala de louvor?',
        required: true,
        order: 0,
      },
      {
        id: 'q2',
        text: 'Qual sua opinião sobre esse método de organização que você mencionou?',
        required: true,
        order: 1,
      },
      {
        id: 'q3',
        text: 'Qual aplicativo você usa para ver as playlist da semana?',
        required: true,
        order: 2,
      },
      {
        id: 'q4',
        text: 'O que você acha que pode melhorar na organização da equipe?',
        required: true,
        order: 3,
      },
      {
        id: 'q5',
        text: 'Sobre o método de organização que nos contou, o que acha que pode melhorar nesse método?',
        required: true,
        order: 4,
      },
      {
        id: 'q6',
        text: 'Conte suas ideias para organizar a equipe, fique a vontade para descrever',
        required: true,
        order: 5,
      },
    ];
  },

  getDefaultFutureSurveySettings(): FutureSurveySettings {
    return {
      id: 'default',
      title: 'Pesquisa para futuros projetos da equipe de criatividade da Mídia PTB',
      guidance:
        'Este formulário tem fins internos para o planejamento de futuros projetos em benefício do ministério de louvor. Nosso objetivo é desenvolver um site ou aplicativo próprio para o ministério, sem depender de aplicativos ou sistemas de terceiros.',
      status: 'aberto',
      pausedMessage:
        'Esta pesquisa está temporariamente pausada. Em breve voltaremos a receber respostas.',
      closedMessage:
        'Esta pesquisa de projetos futuros já foi encerrada.',
      questions: api.getDefaultFutureSurveyQuestions(),
      updatedAt: new Date().toISOString(),
    };
  },

  async getFutureSurveySettings(): Promise<FutureSurveySettings> {
    const defaults = api.getDefaultFutureSurveySettings();
    const normalize = (raw?: FutureSurveySettings | null): FutureSurveySettings => {
      if (!raw) return defaults;
      const questions =
        Array.isArray(raw.questions) && raw.questions.length > 0
          ? [...raw.questions]
              .filter((q) => q && typeof q.text === 'string' && q.text.trim().length > 0)
              .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
              .map((q, idx) => ({
                id: q.id || `q_${idx + 1}`,
                text: q.text.trim(),
                required: Boolean(q.required),
                order: idx,
              }))
          : defaults.questions;
      return {
        ...defaults,
        ...raw,
        id: 'default',
        title: raw.title?.trim() || defaults.title,
        guidance: raw.guidance?.trim() || defaults.guidance,
        status:
          raw.status === 'pausado' || raw.status === 'encerrado'
            ? raw.status
            : 'aberto',
        questions,
      };
    };

    const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T | null> =>
      Promise.race([
        promise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
      ]);

    try {
      const serverPromise = fetchServerDoc<FutureSurveySettings>(
        'future_projects_survey_settings',
        'default'
      ).catch(() => null);
      const fbPromise = getDocById<FutureSurveySettings>(
        'future_projects_survey_settings',
        'default'
      ).catch(() => null);

      const existing = await withTimeout(fbPromise, 2500);
      if (existing) return normalize(existing);

      const srv = await withTimeout(serverPromise, 1500);
      return normalize(srv);
    } catch {
      return defaults;
    }
  },

  subscribeFutureSurveySettings(
    callback: (settings: FutureSurveySettings) => void
  ): () => void {
    const defaults = api.getDefaultFutureSurveySettings();
    return subscribeCollection<FutureSurveySettings>(
      'future_projects_survey_settings',
      (items) => {
        const found = items.find((i) => i.id === 'default') || items[0];
        if (!found) {
          callback(defaults);
          return;
        }
        const questions =
          Array.isArray(found.questions) && found.questions.length > 0
            ? [...found.questions]
                .filter((q) => q && typeof q.text === 'string' && q.text.trim().length > 0)
                .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
                .map((q, idx) => ({
                  id: q.id || `q_${idx + 1}`,
                  text: q.text.trim(),
                  required: Boolean(q.required),
                  order: idx,
                }))
            : defaults.questions;
        callback({
          ...defaults,
          ...found,
          id: 'default',
          title: found.title?.trim() || defaults.title,
          guidance: found.guidance?.trim() || defaults.guidance,
          status:
            found.status === 'pausado' || found.status === 'encerrado'
              ? found.status
              : 'aberto',
          questions,
        });
      }
    );
  },

  async updateFutureSurveySettings(
    updates: Partial<FutureSurveySettings>
  ): Promise<FutureSurveySettings> {
    const effective = api.getEffectiveUser();
    const current = await api.getFutureSurveySettings();
    const rawQuestions = updates.questions ?? current.questions;
    const sanitizedQuestions: FutureSurveyQuestion[] = rawQuestions
      .slice(0, 25)
      .map((q, idx) => ({
        id: (q.id || `q_${Date.now()}_${idx}`).trim().slice(0, 64),
        text: (q.text || '').trim().slice(0, 400),
        required: Boolean(q.required),
        order: idx,
      }))
      .filter((q) => q.text.length > 0);

    const next: FutureSurveySettings = {
      id: 'default',
      title: (updates.title ?? current.title).trim().slice(0, 200),
      guidance: (updates.guidance ?? current.guidance).trim().slice(0, 1000),
      status: updates.status ?? current.status ?? 'aberto',
      pausedMessage: (updates.pausedMessage ?? current.pausedMessage ?? '')
        .trim()
        .slice(0, 1000),
      closedMessage: (updates.closedMessage ?? current.closedMessage ?? '')
        .trim()
        .slice(0, 1000),
      questions: sanitizedQuestions,
      updatedByUid: (effective.uid || 'admin').slice(0, 128),
      updatedByName: (effective.displayName || 'Administrador').slice(0, 120),
      updatedAt: new Date().toISOString(),
    };

    await setDocById('future_projects_survey_settings', 'default', next, true);
    return next;
  },

  async submitFutureSurveyResponse(input: {
    respondentName: string;
    phone: string;
    ministryRole: string;
    answers: FutureSurveyAnswer[];
    allowWhenClosedByAdmin?: boolean;
  }): Promise<FutureSurveyResponse> {
    const settings = await api.getFutureSurveySettings();
    if (!input.allowWhenClosedByAdmin && settings.status !== 'aberto') {
      throw new Error(
        settings.status === 'pausado'
          ? settings.pausedMessage || 'A pesquisa está temporariamente pausada.'
          : settings.closedMessage || 'Esta pesquisa já foi encerrada.'
      );
    }

    const now = new Date().toISOString();
    const year = new Date().getFullYear();
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    const id = `pf_${Date.now()}_${rand.toLowerCase()}`;
    const responseCode = `PF-${year}-${rand}`;

    const sanitizedAnswers: FutureSurveyAnswer[] = (input.answers || [])
      .slice(0, 25)
      .map((a) => ({
        questionId: String(a.questionId || '').trim().slice(0, 64),
        questionText: String(a.questionText || '').trim().slice(0, 400),
        answer: String(a.answer || '').trim().slice(0, 4000),
      }));

    const record: FutureSurveyResponse = {
      id,
      responseCode,
      respondentName: input.respondentName.trim().slice(0, 180),
      phone: input.phone.trim().slice(0, 40),
      ministryRole: input.ministryRole.trim().slice(0, 120),
      answers: sanitizedAnswers,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await Promise.race([
        setDocById('future_projects_survey_responses', id, record),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('FIRESTORE_WRITE_TIMEOUT')), 7000)
        ),
      ]);
      return record;
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        throw err;
      }
      await putServerDoc(
        'future_projects_survey_responses',
        id,
        { ...record, localOnly: true },
        false
      );
      return { ...record, localOnly: true };
    }
  },

  subscribeFutureSurveyResponses(
    callback: (list: FutureSurveyResponse[]) => void
  ): () => void {
    return subscribeCollection<FutureSurveyResponse>(
      'future_projects_survey_responses',
      (items) => {
        const sorted = [...items].sort(
          (a, b) =>
            new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
        callback(sorted);
      }
    );
  },

  async deleteFutureSurveyResponse(id: string): Promise<void> {
    await deleteDocById('future_projects_survey_responses', id);
  },

  // ==========================================
  // EVENTO DE FOTOS — CONFRA FIRE (#SomosFire2026)
  // ==========================================
  getDefaultConfraPhotoEventState(): ConfraPhotoEventState {
    return {
      id: 'confrafire_2026',
      eventName: 'CONFRA FIRE · #SomosFire2026',
      hashtag: '#SomosFire2026',
      status: 'aberto',
      startClicks: 0,
      downloadClicks: 0,
      design1Downloads: 0,
      design2Downloads: 0,
      pausedMessage:
        'A cabine de fotos do CONFRA FIRE está temporariamente pausada. Volte em instantes!',
      closedMessage:
        'Esta edição do Evento de Fotos CONFRA FIRE #SomosFire2026 foi encerrada pela equipe de mídia.',
      updatedAt: new Date().toISOString(),
    };
  },

  async getConfraPhotoEventState(): Promise<ConfraPhotoEventState> {
    const defaults = api.getDefaultConfraPhotoEventState();
    const docId = 'confrafire_2026';
    const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T | null> =>
      Promise.race([
        promise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
      ]);

    try {
      const serverPromise = fetchServerDoc<ConfraPhotoEventState>(
        'confra_photo_events',
        docId
      ).catch(() => null);
      const fbPromise = getDocById<ConfraPhotoEventState>(
        'confra_photo_events',
        docId
      ).catch(() => null);

      const existing = await withTimeout(fbPromise, 2500);
      if (existing) {
        return { ...defaults, ...existing };
      }
      const srv = await withTimeout(serverPromise, 1500);
      return srv ? { ...defaults, ...srv } : defaults;
    } catch {
      return defaults;
    }
  },

  subscribeConfraPhotoEventState(
    callback: (state: ConfraPhotoEventState) => void
  ): () => void {
    const defaults = api.getDefaultConfraPhotoEventState();
    return subscribeCollection<ConfraPhotoEventState>('confra_photo_events', (items) => {
      const found = items.find((i) => i.id === 'confrafire_2026') || items[0];
      callback(found ? { ...defaults, ...found } : defaults);
    });
  },

  async updateConfraPhotoEventState(
    updates: Partial<ConfraPhotoEventState>
  ): Promise<ConfraPhotoEventState> {
    const effective = api.getEffectiveUser();
    const current = await api.getConfraPhotoEventState();
    const next: ConfraPhotoEventState = {
      ...current,
      ...updates,
      id: 'confrafire_2026',
      startClicks: Math.max(0, Number(updates.startClicks ?? current.startClicks) || 0),
      downloadClicks: Math.max(0, Number(updates.downloadClicks ?? current.downloadClicks) || 0),
      design1Downloads: Math.max(0, Number(updates.design1Downloads ?? current.design1Downloads) || 0),
      design2Downloads: Math.max(0, Number(updates.design2Downloads ?? current.design2Downloads) || 0),
      updatedByUid: effective.uid,
      updatedByName: effective.displayName,
      updatedAt: new Date().toISOString(),
    };
    await setDocById('confra_photo_events', 'confrafire_2026', next, true);
    return next;
  },

  async recordConfraPhotoStartClick(): Promise<void> {
    const docId = 'confrafire_2026';
    const now = new Date().toISOString();
    const defaults = api.getDefaultConfraPhotoEventState();
    let syncedToFirestore = false;

    try {
      await Promise.race([
        runTransaction(db, async (tx) => {
          const refDoc = doc(db, 'confra_photo_events', docId);
          const snap = await tx.get(refDoc);
          if (!snap.exists()) {
            tx.set(refDoc, {
              id: docId,
              eventName: defaults.eventName,
              hashtag: defaults.hashtag,
              status: defaults.status,
              startClicks: 1,
              downloadClicks: 0,
              design1Downloads: 0,
              design2Downloads: 0,
              updatedAt: now,
            });
          } else {
            const cur = snap.data() as Partial<ConfraPhotoEventState>;
            tx.update(refDoc, {
              startClicks: (Number(cur.startClicks) || 0) + 1,
              updatedAt: now,
            });
          }
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('FIRESTORE_WRITE_TIMEOUT')), 5000)
        ),
      ]);
      syncedToFirestore = true;
    } catch (err) {
      console.warn('[PhotoEvent] Start counter fallback to local server:', err);
    }

    await fetch('/api/photo-event/hit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start', localOnly: !syncedToFirestore }),
    }).catch(() => {});
  },

  async recordConfraPhotoDownloadClick(design: ConfraPhotoDesignId): Promise<void> {
    const docId = 'confrafire_2026';
    const now = new Date().toISOString();
    const defaults = api.getDefaultConfraPhotoEventState();
    let syncedToFirestore = false;

    try {
      await Promise.race([
        runTransaction(db, async (tx) => {
          const refDoc = doc(db, 'confra_photo_events', docId);
          const snap = await tx.get(refDoc);
          if (!snap.exists()) {
            tx.set(refDoc, {
              id: docId,
              eventName: defaults.eventName,
              hashtag: defaults.hashtag,
              status: defaults.status,
              startClicks: 1,
              downloadClicks: 1,
              design1Downloads: design === 'design1' ? 1 : 0,
              design2Downloads: design === 'design2' ? 1 : 0,
              updatedAt: now,
            });
          } else {
            const cur = snap.data() as Partial<ConfraPhotoEventState>;
            tx.update(refDoc, {
              downloadClicks: (Number(cur.downloadClicks) || 0) + 1,
              design1Downloads:
                (Number(cur.design1Downloads) || 0) + (design === 'design1' ? 1 : 0),
              design2Downloads:
                (Number(cur.design2Downloads) || 0) + (design === 'design2' ? 1 : 0),
              updatedAt: now,
            });
          }
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('FIRESTORE_WRITE_TIMEOUT')), 5000)
        ),
      ]);
      syncedToFirestore = true;
    } catch (err) {
      console.warn('[PhotoEvent] Download counter fallback to local server:', err);
    }

    await fetch('/api/photo-event/hit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'download',
        design,
        localOnly: !syncedToFirestore,
      }),
    }).catch(() => {});
  },

  // ==========================================
  // PROJETOS DO HENRIQUE — ANIMAÇÃO DE NATAL
  // ==========================================
  getDefaultChristmasAnimationSettings(): ChristmasAnimationSettings {
    return {
      id: 'default',
      eventName: 'Animação de Natal — A História de Jesus',
      subtitle: 'O verdadeiro sentido do Natal · Por Pedro Henrique',
      status: 'aberto',
      pausedMessage:
        'A experiência interativa "A História de Jesus" está temporariamente pausada. Volte em alguns instantes!',
      closedMessage:
        'Esta edição da Animação de Natal foi encerrada pela equipe de mídia.',
      narrationAudioBaseUrl: '/audio/natal',
      updatedAt: new Date().toISOString(),
    };
  },

  async getChristmasAnimationSettings(): Promise<ChristmasAnimationSettings> {
    const defaults = api.getDefaultChristmasAnimationSettings();
    const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T | null> =>
      Promise.race([
        promise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
      ]);

    try {
      const serverPromise = fetchServerDoc<ChristmasAnimationSettings>(
        'christmas_animation_settings',
        'default'
      ).catch(() => null);
      const fbPromise = getDocById<ChristmasAnimationSettings>(
        'christmas_animation_settings',
        'default'
      ).catch(() => null);

      const existing = await withTimeout(fbPromise, 2500);
      if (existing) return { ...defaults, ...existing };
      const srv = await withTimeout(serverPromise, 1500);
      return srv ? { ...defaults, ...srv } : defaults;
    } catch {
      return defaults;
    }
  },

  subscribeChristmasAnimationSettings(
    callback: (settings: ChristmasAnimationSettings) => void
  ): () => void {
    const defaults = api.getDefaultChristmasAnimationSettings();
    return subscribeCollection<ChristmasAnimationSettings>(
      'christmas_animation_settings',
      (items) => {
        const found = items.find((i) => i.id === 'default') || items[0];
        callback(found ? { ...defaults, ...found } : defaults);
      }
    );
  },

  async updateChristmasAnimationSettings(
    updates: Partial<ChristmasAnimationSettings>
  ): Promise<ChristmasAnimationSettings> {
    const effective = api.getEffectiveUser();
    const current = await api.getChristmasAnimationSettings();
    const next: ChristmasAnimationSettings = {
      id: 'default',
      eventName: (updates.eventName ?? current.eventName).trim().slice(0, 200),
      subtitle: (updates.subtitle ?? current.subtitle ?? '').trim().slice(0, 250),
      status: (updates.status ?? current.status) as ChristmasAnimationStatus,
      pausedMessage: (updates.pausedMessage ?? current.pausedMessage ?? '').trim().slice(0, 1000),
      closedMessage: (updates.closedMessage ?? current.closedMessage ?? '').trim().slice(0, 1000),
      narrationAudioBaseUrl: (
        updates.narrationAudioBaseUrl ??
        current.narrationAudioBaseUrl ??
        '/audio/natal'
      )
        .trim()
        .slice(0, 500),
      updatedByUid: effective.uid.slice(0, 128),
      updatedByName: effective.displayName.slice(0, 120),
      updatedAt: new Date().toISOString(),
    };
    await setDocById('christmas_animation_settings', 'default', next, true);
    return next;
  },

  async recordChristmasAnimationStart(input: {
    viewerName: string;
    avatarGender: ChristmasAvatarGender;
    currentChapter?: string;
    currentSceneId?: string;
    currentSceneTitle?: string;
  }): Promise<ChristmasAnimationViewRecord> {
    const now = new Date().toISOString();
    const rand = Math.random().toString(36).substring(2, 7);
    const id = `natal_${Date.now()}_${rand}`;
    const safeName = (input.viewerName || 'Visitante').trim().slice(0, 120) || 'Visitante';

    const record: ChristmasAnimationViewRecord = {
      id,
      viewerName: safeName,
      avatarGender: input.avatarGender,
      currentChapter: (input.currentChapter || 'Introdução — Antes de Tudo').slice(0, 120),
      currentSceneId: (input.currentSceneId || 'intro_1').slice(0, 80),
      currentSceneTitle: (input.currentSceneTitle || 'Cena 1 — O Princípio').slice(0, 180),
      scenesVisitedCount: 1,
      progressPercent: 5,
      completed: false,
      startedAt: now,
      completedAt: null,
      updatedAt: now,
    };

    try {
      await Promise.race([
        setDocById('christmas_animation_views', id, record),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('FIRESTORE_WRITE_TIMEOUT')), 5000)
        ),
      ]);
      return record;
    } catch (err) {
      console.warn('[ChristmasAnimation] Start log fallback:', err);
      await putServerDoc('christmas_animation_views', id, record, false).catch(() => {});
      return record;
    }
  },

  async updateChristmasAnimationProgress(
    viewId: string,
    patch: {
      currentChapter: string;
      currentSceneId: string;
      currentSceneTitle: string;
      scenesVisitedCount: number;
      progressPercent: number;
      completed?: boolean;
    }
  ): Promise<void> {
    if (!viewId) return;
    const now = new Date().toISOString();
    const isCompleted = Boolean(patch.completed);
    const updatePayload: Record<string, any> = {
      currentChapter: patch.currentChapter.slice(0, 120),
      currentSceneId: patch.currentSceneId.slice(0, 80),
      currentSceneTitle: patch.currentSceneTitle.slice(0, 180),
      scenesVisitedCount: Math.max(1, Math.min(200, Math.round(patch.scenesVisitedCount))),
      progressPercent: Math.max(0, Math.min(100, Math.round(patch.progressPercent))),
      completed: isCompleted,
      updatedAt: now,
    };
    if (isCompleted) {
      updatePayload.completedAt = now;
    }

    try {
      await Promise.race([
        updateDocById('christmas_animation_views', viewId, updatePayload),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('FIRESTORE_WRITE_TIMEOUT')), 4000)
        ),
      ]);
    } catch {
      await putServerDoc('christmas_animation_views', viewId, updatePayload, true).catch(() => {});
    }
  },

  subscribeChristmasAnimationViews(
    callback: (list: ChristmasAnimationViewRecord[]) => void
  ): () => void {
    return subscribeCollection<ChristmasAnimationViewRecord>(
      'christmas_animation_views',
      (items) => {
        const sorted = [...items].sort(
          (a, b) => new Date(b.startedAt || 0).getTime() - new Date(a.startedAt || 0).getTime()
        );
        callback(sorted);
      }
    );
  },

  async deleteChristmasAnimationView(viewId: string, _viewerName?: string): Promise<void> {
    await deleteDocById('christmas_animation_views', viewId);
  },

  // ==========================================
  // LOJA DE ANO NOVO 2027 — ORDERS & ADMIN CONFIRMATION
  // Works on both Express (server.ts) and static Vercel hosting (via Firestore rules)
  // ==========================================
  async submitLojaFireOrder(input: {
    productSlug: 'combo_quadro_5_fotos' | 'fotos_5_reveladas' | 'quadro_moldura';
    customerName: string;
    customerPhone: string;
    polaroidPhotos: { filename: string; dataUrl: string }[];
    quadroPhotos: { filename: string; dataUrl: string }[];
  }): Promise<LojaFireOrder> {
    const cleanName = input.customerName.trim().slice(0, 140);
    const cleanPhone = input.customerPhone.trim().slice(0, 40);
    const phoneDigits = cleanPhone.replace(/\D/g, '');

    if (cleanName.length < 3) {
      throw new Error('Informe seu nome completo (mínimo 3 letras).');
    }
    if (phoneDigits.length < 10) {
      throw new Error('Informe um WhatsApp válido com DDD.');
    }

    // Try Express server route first when available (AI Studio / Node deployment)
    let shouldFallbackToFirestore = false;
    try {
      const res = await fetch('/api/loja-fire/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productSlug: input.productSlug,
          customerName: cleanName,
          customerPhone: cleanPhone,
          polaroidPhotos: input.polaroidPhotos,
          quadroPhotos: input.quadroPhotos,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');

      if (res.ok && isJson) {
        const data = await res.json().catch(() => ({}));
        if (data?.order) {
          return data.order as LojaFireOrder;
        }
        shouldFallbackToFirestore = true;
      } else if (
        res.status === 404 ||
        res.status === 405 ||
        res.status === 413 ||
        res.status === 502 ||
        res.status === 503 ||
        res.status === 504 ||
        !isJson
      ) {
        // Static hosting (e.g., Vercel without /api/loja-fire) or serverless body limit -> direct Firestore writes
        shouldFallbackToFirestore = true;
      } else {
        const data = await res.json().catch(() => ({}));
        if (res.status >= 400 && res.status < 500 && data?.error) {
          throw new Error(data.error);
        }
        shouldFallbackToFirestore = true;
      }
    } catch (err: any) {
      // Preserve explicit 4xx validation errors thrown above
      if (err instanceof Error && !/fetch|network|failed|load/i.test(err.message) && !shouldFallbackToFirestore) {
        throw err;
      }
      shouldFallbackToFirestore = true;
    }

    // Direct Firestore path (each photo saved as its own doc <= 950KB, bypassing serverless payload limits)
    const catalog: Record<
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

    const product = catalog[input.productSlug];
    if (!product) {
      throw new Error('Produto inválido. Escolha uma opção da Loja de Ano Novo 2027.');
    }

    const rawFramePhotos = Array.isArray(input.quadroPhotos) ? input.quadroPhotos : [];
    const rawRevealedPhotos = Array.isArray(input.polaroidPhotos) ? input.polaroidPhotos : [];

    if (product.includesFrame && rawFramePhotos.length !== 1) {
      throw new Error('Este produto exige exatamente 1 foto para o quadro.');
    }
    if (!product.includesFrame && rawFramePhotos.length > 0) {
      throw new Error('Este produto não inclui quadro com moldura.');
    }
    if (product.includesRevealed && rawRevealedPhotos.length < 5) {
      throw new Error('Adicione pelo menos 5 fotos para revelar.');
    }
    if (product.includesRevealed && rawRevealedPhotos.length > 20) {
      throw new Error('Limite máximo de 20 fotos para revelar por pedido.');
    }
    if (!product.includesRevealed && rawRevealedPhotos.length > 0) {
      throw new Error('Este produto inclui apenas o quadro com 1 foto.');
    }

    const sanitizePhotoUrl = (val: unknown, label: string): string => {
      const s = String(val || '').trim();
      if (s.length < 32 || s.length > 945000 || !/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(s)) {
        throw new Error(`${label} está inválida ou muito grande. Tente escolher outra foto em JPG ou PNG.`);
      }
      return s;
    };

    const sanitizeName = (raw: unknown, fallback: string): string => {
      const clean = String(raw || '').trim().replace(/[^a-zA-Z0-9._-]/g, '_');
      return (clean || fallback).slice(0, 140);
    };

    const now = new Date().toISOString();
    const randBytes = new Uint8Array(3);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(randBytes);
    } else {
      for (let i = 0; i < 3; i++) randBytes[i] = Math.floor(Math.random() * 256);
    }
    const randHex = Array.from(randBytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const ts = Date.now();
    const orderId = `an27_${ts}_${randHex.toLowerCase()}`;
    const orderCode = `AN27-${String(ts).slice(-4)}${randHex.slice(0, 2)}`;

    const hasQuadro = product.includesFrame;
    const hasPolaroid = product.includesRevealed;
    const polaroidCount = hasPolaroid ? rawRevealedPhotos.length : 0;
    const quadroCount = hasQuadro ? 1 : 0;
    const extraPhotoCount = hasPolaroid ? Math.max(0, polaroidCount - 5) : 0;
    const totalAmount =
      (hasPolaroid ? 10 + extraPhotoCount * 2 : 0) + (hasQuadro ? 10 : 0);

    const polaroidPhotoIds: string[] = [];
    const quadroPhotoIds: string[] = [];
    const photoDocs: LojaFireOrderPhoto[] = [];

    if (hasPolaroid) {
      rawRevealedPhotos.forEach((p, idx) => {
        const photoId = `${orderId}_polaroid_${idx + 1}`;
        const isExtra = idx >= 5;
        const fallbackName = `${isExtra ? 'Revelada_Extra' : 'Revelada_Inclusa'}__Upload__foto_${idx + 1}.jpg`;
        photoDocs.push({
          id: photoId,
          orderId,
          productType: 'polaroid',
          index: idx,
          filename: sanitizeName(p.filename, fallbackName),
          dataUrl: sanitizePhotoUrl(p.dataUrl, `A foto ${idx + 1} para revelar`),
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
        filename: sanitizeName(p.filename, 'Quadro_A4_Moldura_Branca__Upload__foto_quadro.jpg'),
        dataUrl: sanitizePhotoUrl(p.dataUrl, 'A foto do quadro'),
        createdAt: now,
      });
      quadroPhotoIds.push(photoId);
    }

    const deliveryNote = (() => {
      if (input.productSlug === 'combo_quadro_5_fotos') {
        return extraPhotoCount > 0
          ? `Ano Novo 2027 · Quadro + ${polaroidCount} fotos reveladas (${extraPhotoCount} extra${extraPhotoCount > 1 ? 's' : ''})`
          : 'Ano Novo 2027 · Quadro + 5 fotos reveladas';
      }
      if (input.productSlug === 'fotos_5_reveladas') {
        return extraPhotoCount > 0
          ? `Ano Novo 2027 · ${polaroidCount} fotos reveladas (5 + ${extraPhotoCount} extra${extraPhotoCount > 1 ? 's' : ''})`
          : 'Ano Novo 2027 · 5 fotos reveladas';
      }
      return 'Ano Novo 2027 · Quadro com moldura (papel cartão branco · 1 foto)';
    })().slice(0, 200);

    const orderRecord: Record<string, any> = {
      id: orderId,
      orderCode,
      customerName: cleanName,
      customerPhone: cleanPhone,
      storeCampaign: 'ano_novo_2027',
      productSlug: input.productSlug,
      productName: product.name,
      hasPolaroid,
      polaroidCount,
      polaroidPhotoIds,
      extraPhotoCount,
      hasQuadro,
      quadroCount,
      quadroPhotoIds,
      isRecommendedCombo: input.productSlug === 'combo_quadro_5_fotos',
      totalAmount,
      paymentStatus: 'pending',
      paidAmount: 0,
      paidConfirmedAt: null,
      confirmedByAdminUid: null,
      confirmedByAdminName: null,
      orderStatus: 'anotado',
      pixKey: MIDIA_FIRE_PIX_KEY,
      deliveryNote,
      createdAt: now,
      updatedAt: now,
    };
    if (hasQuadro) {
      orderRecord.framePhotoIndex = 0;
    }

    // Upload photos sequentially in small batches of 3 for stable mobile connections
    for (let i = 0; i < photoDocs.length; i += 3) {
      const batch = photoDocs.slice(i, i + 3);
      await Promise.all(
        batch.map((photo) => setDoc(doc(db, 'loja_fire_order_photos', photo.id), photo))
      );
    }

    await setDoc(doc(db, 'loja_fire_orders', orderId), orderRecord);
    return orderRecord as LojaFireOrder;
  },

  subscribeLojaFireOrders(callback: (orders: LojaFireOrder[]) => void): () => void {
    return subscribeCollection<LojaFireOrder>('loja_fire_orders', (items) => {
      const sorted = [...items].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      callback(sorted);
    });
  },

  subscribeSingleLojaFireOrder(
    idOrCode: string,
    callback: (order: LojaFireOrder | null) => void
  ): () => void {
    return subscribeCollection<LojaFireOrder>('loja_fire_orders', (items) => {
      const match = items.find((o) => o.id === idOrCode || o.orderCode === idOrCode);
      callback(match || null);
    });
  },

  async getLojaFireOrderPhotos(photoIds: string[]): Promise<LojaFireOrderPhoto[]> {
    const cleanIds = Array.from(new Set(photoIds.filter(Boolean))).slice(0, 30);
    if (cleanIds.length === 0) return [];
    const results = await Promise.all(
      cleanIds.map(async (photoId) => {
        try {
          const srvDoc = await fetchServerDoc<LojaFireOrderPhoto>('loja_fire_order_photos', photoId);
          if (srvDoc?.dataUrl) return srvDoc;
        } catch {}
        try {
          const fbDoc = await getDocById<LojaFireOrderPhoto>('loja_fire_order_photos', photoId);
          if (fbDoc?.dataUrl) return fbDoc;
        } catch {}
        return null;
      })
    );
    return results
      .filter((item): item is LojaFireOrderPhoto => Boolean(item))
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  },

  async confirmLojaFireOrderPayment(orderId: string): Promise<LojaFireOrder> {
    let fallbackToFirestore = false;
    try {
      const res = await fetch(`/api/loja-fire/orders/${encodeURIComponent(orderId)}/confirm-payment`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      const isJson = (res.headers.get('content-type') || '').includes('application/json');
      if (res.ok && isJson) {
        const data = await res.json().catch(() => ({}));
        if (data?.order) {
          const updated = data.order as LojaFireOrder;
          try {
            await updateDocById('loja_fire_orders', orderId, {
              paymentStatus: 'paid',
              paidAmount: updated.paidAmount,
              paidConfirmedAt: updated.paidConfirmedAt ?? null,
              confirmedByAdminUid: updated.confirmedByAdminUid ?? null,
              confirmedByAdminName: updated.confirmedByAdminName ?? null,
              updatedAt: updated.updatedAt,
            });
          } catch {}
          return updated;
        }
        fallbackToFirestore = true;
      } else if (res.status === 404 || res.status === 405 || res.status >= 500 || !isJson) {
        fallbackToFirestore = true;
      } else {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Não foi possível confirmar o pagamento.');
      }
    } catch (err: any) {
      if (err instanceof Error && !/fetch|network|failed|load/i.test(err.message) && !fallbackToFirestore) {
        throw err;
      }
      fallbackToFirestore = true;
    }

    const existing = await getDocById<LojaFireOrder>('loja_fire_orders', orderId);
    if (!existing) throw new Error('Pedido não encontrado.');
    const now = new Date().toISOString();
    const currentUser = auth.currentUser;
    const updates = {
      paymentStatus: 'paid' as const,
      paidAmount: Number(existing.totalAmount || 0),
      paidConfirmedAt: now,
      confirmedByAdminUid: currentUser?.uid || null,
      confirmedByAdminName: currentUser?.displayName || currentUser?.email || 'Administrador',
      updatedAt: now,
    };
    await updateDoc(doc(db, 'loja_fire_orders', orderId), updates);
    return { ...existing, ...updates };
  },

  async revertLojaFireOrderPayment(orderId: string): Promise<LojaFireOrder> {
    let fallbackToFirestore = false;
    try {
      const res = await fetch(`/api/loja-fire/orders/${encodeURIComponent(orderId)}/revert-payment`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      const isJson = (res.headers.get('content-type') || '').includes('application/json');
      if (res.ok && isJson) {
        const data = await res.json().catch(() => ({}));
        if (data?.order) {
          const updated = data.order as LojaFireOrder;
          try {
            await updateDocById('loja_fire_orders', orderId, {
              paymentStatus: 'pending',
              paidAmount: 0,
              paidConfirmedAt: null,
              confirmedByAdminUid: null,
              confirmedByAdminName: null,
              updatedAt: updated.updatedAt,
            });
          } catch {}
          return updated;
        }
        fallbackToFirestore = true;
      } else if (res.status === 404 || res.status === 405 || res.status >= 500 || !isJson) {
        fallbackToFirestore = true;
      } else {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Não foi possível desfazer o pagamento.');
      }
    } catch (err: any) {
      if (err instanceof Error && !/fetch|network|failed|load/i.test(err.message) && !fallbackToFirestore) {
        throw err;
      }
      fallbackToFirestore = true;
    }

    const existing = await getDocById<LojaFireOrder>('loja_fire_orders', orderId);
    if (!existing) throw new Error('Pedido não encontrado.');
    const now = new Date().toISOString();
    const updates = {
      paymentStatus: 'pending' as const,
      paidAmount: 0,
      paidConfirmedAt: null,
      confirmedByAdminUid: null,
      confirmedByAdminName: null,
      updatedAt: now,
    };
    await updateDoc(doc(db, 'loja_fire_orders', orderId), updates);
    return { ...existing, ...updates };
  },

  async updateLojaFireOrderStatus(
    orderId: string,
    orderStatus: LojaFireOrderStatus
  ): Promise<LojaFireOrder> {
    let fallbackToFirestore = false;
    try {
      const res = await fetch(`/api/loja-fire/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderStatus }),
      });
      const isJson = (res.headers.get('content-type') || '').includes('application/json');
      if (res.ok && isJson) {
        const data = await res.json().catch(() => ({}));
        if (data?.order) {
          const updated = data.order as LojaFireOrder;
          try {
            await updateDocById('loja_fire_orders', orderId, {
              orderStatus: updated.orderStatus,
              updatedAt: updated.updatedAt,
            });
          } catch {}
          return updated;
        }
        fallbackToFirestore = true;
      } else if (res.status === 404 || res.status === 405 || res.status >= 500 || !isJson) {
        fallbackToFirestore = true;
      } else {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || 'Não foi possível atualizar o status do pedido.');
      }
    } catch (err: any) {
      if (err instanceof Error && !/fetch|network|failed|load/i.test(err.message) && !fallbackToFirestore) {
        throw err;
      }
      fallbackToFirestore = true;
    }

    const existing = await getDocById<LojaFireOrder>('loja_fire_orders', orderId);
    if (!existing) throw new Error('Pedido não encontrado.');
    const now = new Date().toISOString();
    const updates = { orderStatus, updatedAt: now };
    await updateDoc(doc(db, 'loja_fire_orders', orderId), updates);
    return { ...existing, ...updates };
  },

  async deleteLojaFireOrder(order: LojaFireOrder): Promise<void> {
    let fallbackToFirestore = false;
    try {
      const res = await fetch(`/api/loja-fire/orders/${encodeURIComponent(order.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        const isJson = (res.headers.get('content-type') || '').includes('application/json');
        if (res.status === 404 || res.status === 405 || res.status >= 500 || !isJson) {
          fallbackToFirestore = true;
        } else {
          const data = await res.json().catch(() => ({}));
          throw new Error(data?.error || 'Não foi possível excluir o pedido.');
        }
      }
    } catch (err: any) {
      if (err instanceof Error && !/fetch|network|failed|load/i.test(err.message) && !fallbackToFirestore) {
        throw err;
      }
      fallbackToFirestore = true;
    }

    const allPhotoIds = [
      ...(order.polaroidPhotoIds || []),
      ...(order.quadroPhotoIds || []),
    ];
    await Promise.all(
      allPhotoIds.map((pid) => deleteDoc(doc(db, 'loja_fire_order_photos', pid)).catch(() => {}))
    );
    await deleteDoc(doc(db, 'loja_fire_orders', order.id));
  },

  // ==========================================
  // GALERIA DE FOTOS MIDIA FIRE — ÁLBUM PÚBLICO (FOTOS & VÍDEOS)
  // ==========================================
  async uploadConfraGalleryPhoto(input: {
    title: string;
    moment?: ConfraGalleryMoment;
    photographer?: string;
    filename: string;
    thumbnailDataUrl: string;
    fullDataUrl?: string;
    thumbnailBlob?: Blob;
    fullBlob?: Blob;
    mediaType?: 'photo' | 'video';
    mimeType?: string;
    durationSec?: number;
    fileSize?: number;
    width: number;
    height: number;
    faces?: ConfraGalleryFaceVector[];
    onProgress?: (percent: number, speedText?: string) => void;
  }): Promise<{ photo: ConfraGalleryPhoto; savedMode: 'cloud' | 'server' }> {
    const effective = api.getEffectiveUser();
    const now = new Date().toISOString();
    const rand = Math.random().toString(36).substring(2, 7);
    const isVideo =
      input.mediaType === 'video' ||
      Boolean(input.mimeType?.startsWith('video/')) ||
      /\.(mp4|mov|webm|m4v|3gp|mkv)$/i.test(input.filename || '');
    const photoId = `${isVideo ? 'mfv' : 'mf'}_${Date.now()}_${rand}`;
    const safeFilename = (
      input.filename || `midia_fire_${Date.now()}.${isVideo ? 'mp4' : 'jpg'}`
    ).slice(0, 175);
    const safeMime = input.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg');

    // 1. Upload binary thumbnail & full media via server /api/upload (zero Firestore bloat!)
    let uploadedMediaUrl = input.fullDataUrl || '';
    let uploadedThumbUrl = input.thumbnailDataUrl;

    if (input.thumbnailBlob) {
      try {
        const thumbRes = await uploadBinaryToServerFallback(
          input.thumbnailBlob,
          `thumb_${photoId}.jpg`,
          'image/jpeg'
        );
        if (thumbRes?.downloadUrl) {
          uploadedThumbUrl = thumbRes.downloadUrl;
        }
      } catch (err) {
        console.warn('Gallery thumbnail binary upload fallback to dataUrl:', err);
      }
    }

    if (input.fullBlob) {
      try {
        const fullRes = await uploadBinaryToServerFallback(
          input.fullBlob,
          safeFilename,
          safeMime,
          input.onProgress
        );
        if (!fullRes?.downloadUrl) {
          throw new Error('Falha ao enviar o arquivo para o servidor.');
        }
        uploadedMediaUrl = fullRes.downloadUrl;
      } catch (uploadErr: any) {
        // For photos under 4MB, fall back to storing the JPEG dataURL in the server DB JSON doc
        if (!isVideo && input.fullBlob.size <= 4 * 1024 * 1024) {
          console.warn('Gallery photo upload fallback to dataUrl:', uploadErr);
          uploadedMediaUrl = await blobToDataUrl(input.fullBlob);
        } else {
          throw uploadErr;
        }
      }
    } else if (!uploadedMediaUrl) {
      uploadedMediaUrl = uploadedThumbUrl;
    }

    const safeFaces = (input.faces || []).slice(0, 30);
    const safeTitle = (input.title || (isVideo ? 'Vídeo Midia Fire' : 'Foto Midia Fire'))
      .trim()
      .slice(0, 155) || (isVideo ? 'Vídeo Midia Fire' : 'Foto Midia Fire');
    const safePhotographer = (input.photographer || 'Mídia Fire').trim().slice(0, 95) || 'Mídia Fire';

    const fileDoc: ConfraGalleryPhotoFile = {
      id: photoId,
      photoId,
      filename: safeFilename,
      dataUrl: uploadedMediaUrl,
      createdAt: now,
      mediaType: isVideo ? 'video' : 'photo',
      mimeType: safeMime,
    };

    const serverPhotoRecord: ConfraGalleryPhoto = {
      id: photoId,
      albumName: 'GALERIA DE FOTOS MIDIA FIRE',
      title: safeTitle,
      moment: input.moment || 'Geral',
      photographer: safePhotographer,
      thumbnailDataUrl: uploadedThumbUrl,
      width: Math.max(1, Math.round(input.width || 1200)),
      height: Math.max(1, Math.round(input.height || 900)),
      faceCount: safeFaces.length,
      faces: safeFaces,
      uploadedByUid: (effective.uid || 'admin').slice(0, 128),
      uploadedByName: (effective.displayName || 'Mídia Fire').slice(0, 120),
      createdAt: now,
      updatedAt: now,
      mediaType: isVideo ? 'video' : 'photo',
      mimeType: safeMime,
      mediaUrl: uploadedMediaUrl,
      filename: safeFilename,
      ...(typeof input.durationSec === 'number' && Number.isFinite(input.durationSec)
        ? { durationSec: input.durationSec }
        : {}),
      ...(typeof input.fileSize === 'number' && Number.isFinite(input.fileSize)
        ? { fileSize: input.fileSize }
        : {}),
      localOnly: true,
    };

    // 2. Persist immediately to server DB (SSE broadcasts instant appearance in album & admin!)
    await apiFetchJson(
      `/api/db/confra_gallery_photo_files/${encodeURIComponent(photoId)}?merge=false`,
      {
        method: 'PUT',
        body: JSON.stringify({ ...fileDoc, localOnly: true }),
      }
    );
    await apiFetchJson(
      `/api/db/confra_gallery_photos/${encodeURIComponent(photoId)}?merge=false`,
      {
        method: 'PUT',
        body: JSON.stringify(serverPhotoRecord),
      }
    );

    // 3. Best-effort compact Firestore metadata sync ONLY when quota is not known to be exhausted.
    // Persisted in localStorage so reloads never restart endless Firestore SDK write retries.
    if (api.isGalleryFirestoreQuotaBlocked()) {
      return { photo: serverPhotoRecord, savedMode: 'server' };
    }

    const fbFileDoc = {
      id: photoId,
      photoId,
      filename: safeFilename,
      dataUrl: uploadedMediaUrl,
      createdAt: now,
    };
    const fbPhotoDoc = {
      id: photoId,
      albumName: 'GALERIA DE FOTOS MIDIA FIRE',
      title: safeTitle,
      moment: input.moment || 'Geral',
      photographer: safePhotographer,
      thumbnailDataUrl: uploadedThumbUrl,
      width: serverPhotoRecord.width,
      height: serverPhotoRecord.height,
      faceCount: safeFaces.length,
      faces: safeFaces,
      uploadedByUid: serverPhotoRecord.uploadedByUid,
      uploadedByName: serverPhotoRecord.uploadedByName,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await Promise.race([
        Promise.all([
          setDoc(doc(db, 'confra_gallery_photo_files', photoId), fbFileDoc),
          setDoc(doc(db, 'confra_gallery_photos', photoId), fbPhotoDoc),
        ]),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('FIRESTORE_SYNC_TIMEOUT')), 4000)
        ),
      ]);
      await putServerDoc('confra_gallery_photo_files', photoId, { ...fileDoc, localOnly: false }, false);
      await putServerDoc(
        'confra_gallery_photos',
        photoId,
        { ...serverPhotoRecord, localOnly: false },
        false
      );
      return { photo: { ...serverPhotoRecord, localOnly: false }, savedMode: 'cloud' };
    } catch (err: any) {
      if (isQuotaError(err) || String(err?.message || '').includes('FIRESTORE_SYNC_TIMEOUT')) {
        const blockUntil = Date.now() + 60 * 60 * 1000;
        const gState = (globalThis as any).__midiaFireGalleryQuotaState || { blockedUntil: 0 };
        gState.blockedUntil = blockUntil;
        (globalThis as any).__midiaFireGalleryQuotaState = gState;
        try {
          localStorage.setItem('midia_fire_fs_quota_blocked_until', String(blockUntil));
        } catch {}
        if (isQuotaError(err)) {
          notifyQuotaIfNeeded(err);
        }
      }
      return { photo: serverPhotoRecord, savedMode: 'server' };
    }
  },

  isGalleryFirestoreQuotaBlocked(): boolean {
    if (hasFirestoreQuotaExceeded()) return true;
    const gState = (globalThis as any).__midiaFireGalleryQuotaState;
    if (gState && Date.now() < gState.blockedUntil) return true;
    try {
      const stored = Number(localStorage.getItem('midia_fire_fs_quota_blocked_until') || '0');
      if (Number.isFinite(stored) && Date.now() < stored) {
        return true;
      }
    } catch {}
    return false;
  },

  subscribeConfraGalleryPhotos(
    callback: (photos: ConfraGalleryPhoto[]) => void
  ): () => void {
    return subscribeCollection<ConfraGalleryPhoto>('confra_gallery_photos', (items) => {
      const sorted = [...items].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      callback(sorted);
    });
  },

  async getConfraGalleryPhotoFile(photoId: string): Promise<ConfraGalleryPhotoFile | null> {
    if (!photoId) return null;
    try {
      const srvDoc = await fetchServerDoc<ConfraGalleryPhotoFile>('confra_gallery_photo_files', photoId);
      if (srvDoc?.dataUrl) return srvDoc;
    } catch {}
    try {
      const fbDoc = await getDocById<ConfraGalleryPhotoFile>('confra_gallery_photo_files', photoId);
      if (fbDoc?.dataUrl) return fbDoc;
    } catch {}
    return null;
  },

  async updateConfraGalleryPhoto(
    photoId: string,
    updates: Partial<Pick<ConfraGalleryPhoto, 'title' | 'moment' | 'photographer' | 'faces' | 'faceCount'>>
  ): Promise<void> {
    const safeUpdates: Record<string, any> = {
      updatedAt: new Date().toISOString(),
    };
    if (typeof updates.title === 'string') {
      safeUpdates.title = updates.title.trim().slice(0, 155) || 'Foto Midia Fire';
    }
    if (updates.moment) {
      safeUpdates.moment = updates.moment;
    }
    if (typeof updates.photographer === 'string') {
      safeUpdates.photographer = updates.photographer.trim().slice(0, 95) || 'Mídia Fire';
    }
    if (Array.isArray(updates.faces)) {
      const bounded = updates.faces.slice(0, 30);
      safeUpdates.faces = bounded;
      safeUpdates.faceCount = bounded.length;
    }
    await patchServerDoc('confra_gallery_photos', photoId, safeUpdates);
    if (!api.isGalleryFirestoreQuotaBlocked()) {
      try {
        await updateDocById('confra_gallery_photos', photoId, safeUpdates);
      } catch {}
    }
  },

  async deleteConfraGalleryPhoto(photoId: string): Promise<void> {
    markDeletedLocalId('confra_gallery_photos', photoId);
    markDeletedLocalId('confra_gallery_photo_files', photoId);
    await deleteServerDoc('confra_gallery_photo_files', photoId).catch(() => {});
    await deleteServerDoc('confra_gallery_photos', photoId).catch(() => {});
    if (!api.isGalleryFirestoreQuotaBlocked()) {
      await Promise.race([
        Promise.all([
          deleteDocById('confra_gallery_photo_files', photoId).catch(() => {}),
          deleteDocById('confra_gallery_photos', photoId).catch(() => {}),
        ]),
        new Promise((r) => setTimeout(r, 3000)),
      ]).catch(() => {});
    }
  },

  async clearAllConfraGalleryPhotos(photoIds: string[]): Promise<void> {
    for (const id of photoIds) {
      markDeletedLocalId('confra_gallery_photos', id);
      markDeletedLocalId('confra_gallery_photo_files', id);
    }
    const ops = photoIds.flatMap((id) => [
      { type: 'delete' as const, col: 'confra_gallery_photo_files', id },
      { type: 'delete' as const, col: 'confra_gallery_photos', id },
    ]);
    await batchServerOps(ops);
    if (!api.isGalleryFirestoreQuotaBlocked()) {
      for (const id of photoIds) {
        await deleteDocById('confra_gallery_photo_files', id).catch(() => {});
        await deleteDocById('confra_gallery_photos', id).catch(() => {});
      }
    }
  },

  // ==========================================
  // 16. DRIVE DA MÍDIA — ISOLATED PRIVATE DRIVES
  // ==========================================
  async listMediaDrives(searchQuery = ''): Promise<{
    drives: MediaDrive[];
    items: MediaDriveItem[];
    usersForLinking: User[];
  }> {
    const cleanQ = searchQuery.trim();
    const currentUser = api.getCurrentSessionUser();
    const fbUid = auth.currentUser?.uid || '';
    const isSuper = currentUser?.role === 'super_admin';

    const qs = cleanQ ? `?q=${encodeURIComponent(cleanQ)}` : '';
    let srvPayload: { drives: MediaDrive[]; items: MediaDriveItem[]; usersForLinking: User[] } | null = null;
    try {
      const res = await fetch(`/api/media-drives${qs}`, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && ct.includes('application/json')) {
        const data = await res.json();
        srvPayload = {
          drives: Array.isArray(data?.drives) ? data.drives : [],
          items: Array.isArray(data?.items) ? data.items : [],
          usersForLinking: Array.isArray(data?.usersForLinking) ? data.usersForLinking : [],
        };
      }
    } catch {}

    // Firestore direct strictly scoped query fallback/merge (e.g. for static hosting or cross-instance sync)
    let fbDrives: MediaDrive[] = [];
    let fbItems: MediaDriveItem[] = [];
    try {
      if (isSuper) {
        const [dSnap, iSnap] = await Promise.all([
          getDocs(collection(db, 'media_drives')),
          getDocs(collection(db, 'media_drive_items')),
        ]);
        fbDrives = dSnap.docs.map((d) => ({ ...(d.data() as any), id: (d.data() as any)?.id || d.id }));
        fbItems = iSnap.docs.map((d) => ({ ...(d.data() as any), id: (d.data() as any)?.id || d.id }));
      } else if (currentUser?.uid || fbUid) {
        const driveQueries = [];
        const itemQueries = [];
        if (currentUser?.uid) {
          driveQueries.push(getDocs(query(collection(db, 'media_drives'), where('ownerUid', '==', currentUser.uid))));
          itemQueries.push(getDocs(query(collection(db, 'media_drive_items'), where('ownerUid', '==', currentUser.uid))));
        }
        if (fbUid && fbUid !== currentUser?.uid) {
          driveQueries.push(getDocs(query(collection(db, 'media_drives'), where('ownerAuthUid', '==', fbUid))));
          itemQueries.push(getDocs(query(collection(db, 'media_drive_items'), where('ownerAuthUid', '==', fbUid))));
        }
        const [dSnaps, iSnaps] = await Promise.all([
          Promise.allSettled(driveQueries),
          Promise.allSettled(itemQueries),
        ]);
        const dMap = new Map<string, MediaDrive>();
        for (const r of dSnaps) {
          if (r.status === 'fulfilled') {
            for (const docSnap of r.value.docs) {
              const data = docSnap.data() as any;
              dMap.set(docSnap.id, { ...data, id: data?.id || docSnap.id });
            }
          }
        }
        const iMap = new Map<string, MediaDriveItem>();
        for (const r of iSnaps) {
          if (r.status === 'fulfilled') {
            for (const docSnap of r.value.docs) {
              const data = docSnap.data() as any;
              iMap.set(docSnap.id, { ...data, id: data?.id || docSnap.id });
            }
          }
        }
        fbDrives = Array.from(dMap.values());
        fbItems = Array.from(iMap.values());
      }
    } catch {}

    // Merge server + firestore strictly scoped results (server is primary on Express host)
    const driveMap = new Map<string, MediaDrive>();
    for (const d of fbDrives) driveMap.set(d.id, d);
    for (const d of srvPayload?.drives || []) driveMap.set(d.id, d);

    let mergedDrives = Array.from(driveMap.values());
    if (cleanQ) {
      const qLower = cleanQ.toLowerCase();
      mergedDrives = mergedDrives.filter((d) => String(d.name || '').toLowerCase().includes(qLower));
    }
    mergedDrives.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));

    const allowedDriveIds = new Set(mergedDrives.map((d) => d.id));
    const itemMap = new Map<string, MediaDriveItem>();
    for (const i of fbItems) {
      if (allowedDriveIds.has(i.driveId)) itemMap.set(i.id, i);
    }
    for (const i of srvPayload?.items || []) {
      itemMap.set(i.id, i);
    }
    const mergedItems = Array.from(itemMap.values()).sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );

    let usersForLinking = srvPayload?.usersForLinking || [];
    if (isSuper && usersForLinking.length === 0) {
      usersForLinking = await api.getUsers(false).catch(() => []);
    } else if (isSuper) {
      // Merge Firestore users with server users so newly registered Firestore accounts also appear
      const allUsers = await api.getUsers(false).catch(() => []);
      const uMap = new Map<string, User>();
      for (const u of usersForLinking) uMap.set(u.uid, u);
      for (const u of allUsers) {
        if (!uMap.has(u.uid)) uMap.set(u.uid, u);
      }
      usersForLinking = Array.from(uMap.values()).filter((u) => u.status !== 'blocked');
    }

    return {
      drives: mergedDrives,
      items: mergedItems,
      usersForLinking,
    };
  },

  async getMediaDriveById(driveId: string): Promise<{ drive: MediaDrive; items: MediaDriveItem[] }> {
    const cleanId = driveId.trim();
    const res = await fetch(`/api/media-drives/${encodeURIComponent(cleanId)}`, {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('application/json')) {
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Sem permissão para acessar este drive.');
      }
      return {
        drive: data.drive,
        items: Array.isArray(data.items) ? data.items : [],
      };
    }
    // Static host fallback via strictly scoped Firestore rules
    const snap = await getDoc(doc(db, 'media_drives', cleanId));
    if (!snap.exists()) {
      throw new Error('Drive não encontrado ou sem permissão de acesso.');
    }
    const iSnap = await getDocs(
      query(collection(db, 'media_drive_items'), where('driveId', '==', cleanId))
    );
    return {
      drive: { ...(snap.data() as any), id: snap.id },
      items: iSnap.docs.map((d) => ({ ...(d.data() as any), id: d.id })),
    };
  },

  subscribeMediaDrives(user: User | null, onChange: () => void): () => void {
    if (!user) return () => {};
    const unsubs: Array<() => void> = [];
    unsubs.push(registerSseCollectionListener('media_drives', onChange));
    unsubs.push(registerSseCollectionListener('media_drive_items', onChange));

    const fbUid = auth.currentUser?.uid || '';
    if (user.role === 'super_admin') {
      unsubs.push(onSnapshot(collection(db, 'media_drives'), () => onChange(), () => {}));
      unsubs.push(onSnapshot(collection(db, 'media_drive_items'), () => onChange(), () => {}));
    } else if (user.uid || fbUid) {
      if (fbUid) {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'media_drives'), where('ownerAuthUid', '==', fbUid)),
            () => onChange(),
            () => {}
          )
        );
        unsubs.push(
          onSnapshot(
            query(collection(db, 'media_drive_items'), where('ownerAuthUid', '==', fbUid)),
            () => onChange(),
            () => {}
          )
        );
      }
      if (user.uid && user.uid !== fbUid) {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'media_drives'), where('ownerUid', '==', user.uid)),
            () => onChange(),
            () => {}
          )
        );
        unsubs.push(
          onSnapshot(
            query(collection(db, 'media_drive_items'), where('ownerUid', '==', user.uid)),
            () => onChange(),
            () => {}
          )
        );
      }
    }

    return () => {
      for (const u of unsubs) {
        try {
          u();
        } catch {}
      }
    };
  },

  async createMediaDrive(input: {
    name: string;
    ownerUid?: string | null;
    ownerUser?: User | null;
  }): Promise<MediaDrive> {
    const res = await fetch('/api/media-drives', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: input.name.trim(),
        ownerUid: input.ownerUid ?? null,
        ownerSnapshot: input.ownerUser
          ? {
              uid: input.ownerUser.uid,
              id: input.ownerUser.id || input.ownerUser.uid,
              authUid: input.ownerUser.authUid || null,
              name: input.ownerUser.name,
              email: input.ownerUser.email,
              avatar: input.ownerUser.avatar,
            }
          : null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Não foi possível adicionar esta pessoa.');
    }
    const created = data.drive as MediaDrive;
    await setDoc(doc(db, 'media_drives', created.id), removeUndefinedValues(created)).catch(() => {});
    return created;
  },

  async updateMediaDrive(
    driveId: string,
    updates: { name?: string; ownerUid?: string | null; ownerUser?: User | null }
  ): Promise<MediaDrive> {
    const res = await fetch(`/api/media-drives/${encodeURIComponent(driveId)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(typeof updates.name === 'string' ? { name: updates.name.trim() } : {}),
        ...('ownerUid' in updates ? { ownerUid: updates.ownerUid ?? null } : {}),
        ...(updates.ownerUser
          ? {
              ownerSnapshot: {
                uid: updates.ownerUser.uid,
                id: updates.ownerUser.id || updates.ownerUser.uid,
                authUid: updates.ownerUser.authUid || null,
                name: updates.ownerUser.name,
                email: updates.ownerUser.email,
                avatar: updates.ownerUser.avatar,
              },
            }
          : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Não foi possível atualizar o drive.');
    }
    const updated = data.drive as MediaDrive;
    await setDoc(doc(db, 'media_drives', updated.id), removeUndefinedValues(updated), { merge: true }).catch(() => {});
    return updated;
  },

  async deleteMediaDrive(driveId: string): Promise<void> {
    const res = await fetch(`/api/media-drives/${encodeURIComponent(driveId)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Não foi possível remover o drive.');
    }
    await deleteDoc(doc(db, 'media_drives', driveId)).catch(() => {});
  },

  async addMediaDriveItem(
    driveId: string,
    input: { kind: MediaDriveItemKind; name: string; url: string; isFavorite?: boolean }
  ): Promise<MediaDriveItem> {
    const res = await fetch(`/api/media-drives/${encodeURIComponent(driveId)}/items`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Não foi possível adicionar o link do drive.');
    }
    const created = data.item as MediaDriveItem;
    await setDoc(doc(db, 'media_drive_items', created.id), removeUndefinedValues(created)).catch(() => {});
    return created;
  },

  async updateMediaDriveItem(
    driveId: string,
    itemId: string,
    updates: Partial<Pick<MediaDriveItem, 'name' | 'url' | 'kind' | 'isFavorite'>>
  ): Promise<MediaDriveItem> {
    const res = await fetch(
      `/api/media-drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}`,
      {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Não foi possível editar o link do drive.');
    }
    const updated = data.item as MediaDriveItem;
    await setDoc(doc(db, 'media_drive_items', updated.id), removeUndefinedValues(updated), { merge: true }).catch(() => {});
    return updated;
  },

  async deleteMediaDriveItem(driveId: string, itemId: string): Promise<void> {
    const res = await fetch(
      `/api/media-drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(itemId)}`,
      {
        method: 'DELETE',
        credentials: 'same-origin',
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Não foi possível excluir o link do drive.');
    }
    await deleteDoc(doc(db, 'media_drive_items', itemId)).catch(() => {});
  },

  // ==========================================
  // 17. ESTÚDIO DE ÁLBUNS — CRIAÇÃO, PUBLICAÇÃO E CONTROLE ADMIN
  // ==========================================
  async updateUserAlbumPermission(uid: string, canCreateAlbums: boolean): Promise<User> {
    const res = await fetch(`/api/users/${encodeURIComponent(uid)}/album-permission`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ canCreateAlbums }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Não foi possível atualizar a autorização do usuário.');
    }
    const updatedUser = data.user as User;
    await updateDocById('users', uid, {
      canCreateAlbums,
      updatedAt: updatedUser?.updatedAt || new Date().toISOString(),
    }).catch(() => {});
    return updatedUser;
  },

  async listStudioAlbums(): Promise<{
    albums: StudioAlbumRecord[];
    canCreateAlbums: boolean;
    usersForAuthorization: User[];
  }> {
    const currentUser = api.getCurrentSessionUser();
    const fbUid = auth.currentUser?.uid || '';
    const isSuper = currentUser?.role === 'super_admin';

    let srvData: {
      albums: StudioAlbumRecord[];
      canCreateAlbums: boolean;
      usersForAuthorization: User[];
    } | null = null;
    try {
      const res = await fetch(`/api/studio-albums?t=${Date.now()}`, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && ct.includes('application/json')) {
        const data = await res.json();
        srvData = {
          albums: Array.isArray(data?.albums) ? data.albums : [],
          canCreateAlbums: data?.canCreateAlbums !== false,
          usersForAuthorization: Array.isArray(data?.usersForAuthorization)
            ? data.usersForAuthorization
            : [],
        };
      }
    } catch {}

    let fbAlbums: StudioAlbumRecord[] = [];
    try {
      if (isSuper) {
        const snap = await getDocs(collection(db, 'studio_albums'));
        fbAlbums = snap.docs.map((d) => ({ ...(d.data() as any), id: (d.data() as any)?.id || d.id }));
      } else if (currentUser?.uid || fbUid) {
        const queries = [];
        if (currentUser?.uid) {
          queries.push(getDocs(query(collection(db, 'studio_albums'), where('ownerUid', '==', currentUser.uid))));
        }
        if (fbUid && fbUid !== currentUser?.uid) {
          queries.push(getDocs(query(collection(db, 'studio_albums'), where('ownerAuthUid', '==', fbUid))));
        }
        const results = await Promise.allSettled(queries);
        const map = new Map<string, StudioAlbumRecord>();
        for (const r of results) {
          if (r.status === 'fulfilled') {
            for (const docSnap of r.value.docs) {
              const d = docSnap.data() as any;
              map.set(docSnap.id, { ...d, id: d?.id || docSnap.id });
            }
          }
        }
        fbAlbums = Array.from(map.values());
      }
    } catch {}

    const mergedMap = new Map<string, StudioAlbumRecord>();
    for (const a of fbAlbums) mergedMap.set(a.id, a);
    for (const a of srvData?.albums || []) mergedMap.set(a.id, a);

    const albums = Array.from(mergedMap.values()).sort((a, b) =>
      String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))
    );

    let usersForAuthorization = srvData?.usersForAuthorization || [];
    if (isSuper) {
      const fbUsers = await api.getUsers(false).catch(() => []);
      const uMap = new Map<string, User>();
      for (const u of usersForAuthorization) uMap.set(u.uid, u);
      for (const u of fbUsers) {
        if (!uMap.has(u.uid)) uMap.set(u.uid, u);
      }
      usersForAuthorization = Array.from(uMap.values())
        .filter((u) => u && u.status !== 'blocked' && u.role !== 'secretaria')
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
    }

    return {
      albums,
      canCreateAlbums: isSuper ? true : (srvData?.canCreateAlbums ?? currentUser?.canCreateAlbums !== false),
      usersForAuthorization,
    };
  },

  async createStudioAlbum(
    payload: Omit<
      StudioAlbumRecord,
      'id' | 'slug' | 'ownerUid' | 'ownerAuthUid' | 'ownerName' | 'createdAt' | 'updatedAt'
    > & { slug?: string }
  ): Promise<StudioAlbumRecord> {
    const res = await fetch('/api/studio-albums', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Não foi possível criar o álbum.');
    }
    const created = data.album as StudioAlbumRecord;
    await setDoc(doc(db, 'studio_albums', created.id), removeUndefinedValues(created)).catch(() => {});
    return created;
  },

  async updateStudioAlbum(
    albumId: string,
    updates: Partial<
      Pick<StudioAlbumRecord, 'slug' | 'title' | 'description' | 'eventDate' | 'studio' | 'driveFolders' | 'status'>
    >
  ): Promise<StudioAlbumRecord> {
    const res = await fetch(`/api/studio-albums/${encodeURIComponent(albumId)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Não foi possível salvar o álbum.');
    }
    const updated = data.album as StudioAlbumRecord;
    await setDoc(doc(db, 'studio_albums', updated.id), removeUndefinedValues(updated), { merge: false }).catch(
      () => {}
    );
    return updated;
  },

  async setStudioAlbumAdminStatus(
    albumId: string,
    status: Extract<AlbumStatus, 'admin_disabled' | 'published' | 'admin_canceled'>
  ): Promise<StudioAlbumRecord> {
    const res = await fetch(`/api/studio-albums/${encodeURIComponent(albumId)}/admin-status`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Não foi possível atualizar o estado administrativo do álbum.');
    }
    const updated = data.album as StudioAlbumRecord;
    await setDoc(doc(db, 'studio_albums', updated.id), removeUndefinedValues(updated), { merge: false }).catch(
      () => {}
    );
    return updated;
  },

  async deleteStudioAlbum(albumId: string): Promise<void> {
    const res = await fetch(`/api/studio-albums/${encodeURIComponent(albumId)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || 'Não foi possível remover o rascunho.');
    }
    await deleteDoc(doc(db, 'studio_albums', albumId)).catch(() => {});
  },

  subscribeStudioAlbums(user: User | null, onChange: () => void): () => void {
    if (!user) return () => {};
    const unsubs: Array<() => void> = [];
    unsubs.push(registerSseCollectionListener('studio_albums', onChange));
    unsubs.push(registerSseCollectionListener('users', onChange));

    const fbUid = auth.currentUser?.uid || '';
    if (user.role === 'super_admin') {
      unsubs.push(onSnapshot(collection(db, 'studio_albums'), () => onChange(), () => {}));
    } else if (user.uid || fbUid) {
      if (user.uid) {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'studio_albums'), where('ownerUid', '==', user.uid)),
            () => onChange(),
            () => {}
          )
        );
      }
      if (fbUid && fbUid !== user.uid) {
        unsubs.push(
          onSnapshot(
            query(collection(db, 'studio_albums'), where('ownerAuthUid', '==', fbUid)),
            () => onChange(),
            () => {}
          )
        );
      }
    }

    return () => {
      for (const u of unsubs) {
        try {
          u();
        } catch {}
      }
    };
  },
};




