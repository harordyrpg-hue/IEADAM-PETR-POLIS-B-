import { FileRecord, Folder } from '../types.js';

export const DRIVE_CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2 MiB (múltiplo de 256 KiB e abaixo de ~4,5 MB)
export const MAX_INLINE_THUMBNAIL_BYTES = 20 * 1024; // ~20 KB

export function buildThumbnailFileName(
  fileId: string,
  originalName?: string,
  mimeType = 'image/jpeg'
): string {
  const rawBase = String(originalName || fileId)
    .replace(/\.[^/.]+$/, '')
    .replace(/[^\p{L}\p{N}._-]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  const safeExt =
    mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  return `miniatura_${fileId}_${rawBase || 'arquivo'}.${safeExt}`;
}

export interface DriveStatusInfo {
  configured: boolean;
  connected: boolean;
  accountEmail: string | null;
  accountName: string | null;
  folderId: string | null;
  folderName: string;
  thumbsFolderId: string | null;
  tokenBackend: 'supabase' | 'server';
  supabaseTableReady?: boolean;
  supabaseError?: string | null;
  redirectUri: string;
  updatedAt: string | null;
}

export interface DriveFolderNodePayload {
  id: string;
  name: string;
  parentId?: string | null;
  driveFolderId?: string | null;
  inTrash?: boolean;
}

export interface DriveUploadResult {
  driveFileId: string;
  name: string;
  size: number;
  mimeType: string;
  trashed?: boolean;
  parentDriveFolderId?: string | null;
  resolvedFolders?: Record<string, string>;
}

export interface DriveMigrationFailure {
  fileId: string;
  fileName: string;
  originType: string;
  originUrl: string;
  error: string;
  attempts: number;
  lastAttemptAt: string;
}

export interface DriveMigrationJobState {
  id: string;
  status: 'idle' | 'running' | 'paused' | 'completed';
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
  totalFiles: number;
  alreadyInDriveCount: number;
  copiedCount: number;
  processedIds: string[];
  failures: DriveMigrationFailure[];
  currentFileName?: string;
}

const MIGRATION_IDB_NAME = 'ptb_midia_drive_migration_db';
const MIGRATION_IDB_STORE = 'migration_jobs';
const MIGRATION_JOB_KEY = 'active_drive_migration_v1';

function openMigrationDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }
    const req = indexedDB.open(MIGRATION_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MIGRATION_IDB_STORE)) {
        db.createObjectStore(MIGRATION_IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erro ao abrir armazenamento da migração.'));
  });
}

export async function loadSavedMigrationJob(): Promise<DriveMigrationJobState | null> {
  try {
    const db = await openMigrationDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(MIGRATION_IDB_STORE, 'readonly');
      const req = tx.objectStore(MIGRATION_IDB_STORE).get(MIGRATION_JOB_KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as DriveMigrationJobState) || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function saveMigrationJob(job: DriveMigrationJobState): Promise<void> {
  const db = await openMigrationDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MIGRATION_IDB_STORE, 'readwrite');
    const req = tx.objectStore(MIGRATION_IDB_STORE).put(job);
    req.onsuccess = () => {
      db.close();
      resolve();
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function clearSavedMigrationJob(): Promise<void> {
  try {
    const db = await openMigrationDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MIGRATION_IDB_STORE, 'readwrite');
      const req = tx.objectStore(MIGRATION_IDB_STORE).delete(MIGRATION_JOB_KEY);
      req.onsuccess = () => {
        db.close();
        resolve();
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {}
}

export function buildCallerAuthHeaders(caller?: { uid?: string; email?: string | null }): Record<string, string> {
  if (caller?.uid || caller?.email) {
    return {
      ...(caller.uid ? { 'x-ptb-uid': caller.uid } : {}),
      ...(caller.email ? { 'x-ptb-email': caller.email } : {}),
    };
  }
  try {
    const raw = localStorage.getItem('ptb_auth_user');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...(parsed?.uid ? { 'x-ptb-uid': String(parsed.uid) } : {}),
        ...(parsed?.email ? { 'x-ptb-email': String(parsed.email) } : {}),
      };
    }
  } catch {}
  return {};
}

export async function fetchDriveStatus(): Promise<DriveStatusInfo> {
  const res = await fetch('/api/drive/status');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Erro ao consultar status do Google Drive.');
  }
  return data as DriveStatusInfo;
}

export async function fetchDriveOAuthUrl(caller?: { uid?: string; email?: string | null }): Promise<{
  url: string;
  redirectUri: string;
}> {
  const res = await fetch('/api/drive/oauth/url', {
    headers: buildCallerAuthHeaders(caller),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Erro ao iniciar conexão com Google Drive.');
  }
  return data;
}

export async function disconnectDriveAccount(caller?: { uid?: string; email?: string | null }): Promise<void> {
  const res = await fetch('/api/drive/disconnect', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildCallerAuthHeaders(caller),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Erro ao desconectar Google Drive.');
  }
}

export function estimateDataUrlBytes(dataUrl: string): number {
  if (!dataUrl || !dataUrl.startsWith('data:')) return 0;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return dataUrl.length;
  const meta = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  if (meta.includes(';base64')) {
    const padding = body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor((body.length * 3) / 4) - padding);
  }
  return new TextEncoder().encode(decodeURIComponent(body)).length;
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = 'application/octet-stream'): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) {
    return new Blob([dataUrl], { type: fallbackMime });
  }
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/data:([^;]+)/);
  const mime = mimeMatch?.[1] || fallbackMime;

  if (header.includes(';base64')) {
    const binStr = atob(body);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }
  return new Blob([decodeURIComponent(body)], { type: mime });
}

function sendChunkXhrDirect(
  sessionUri: string,
  chunk: Blob,
  contentRange: string | null,
  mimeType: string,
  onChunkProgress?: (loaded: number) => void
): Promise<{ status: number; bodyText: string; rangeHeader: string | null }> {
  return new Promise((resolve, reject) => {
    if (typeof XMLHttpRequest === 'undefined') {
      reject(new Error('DIRECT_CORS_OR_NETWORK_ERROR'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', sessionUri, true);
    xhr.setRequestHeader('Content-Type', mimeType || 'application/octet-stream');
    if (contentRange) {
      xhr.setRequestHeader('Content-Range', contentRange);
    }
    xhr.timeout = 240000;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onChunkProgress) {
        onChunkProgress(e.loaded);
      }
    };
    xhr.onload = () => {
      resolve({
        status: xhr.status,
        bodyText: xhr.responseText || '',
        rangeHeader: xhr.getResponseHeader('Range'),
      });
    };
    xhr.onerror = () => reject(new Error('DIRECT_CORS_OR_NETWORK_ERROR'));
    xhr.ontimeout = () => reject(new Error('Tempo limite excedido ao enviar parte para o Drive.'));
    xhr.send(chunk);
  });
}

async function sendChunkViaServerProxy(
  sessionUri: string,
  chunk: Blob,
  contentRange: string | null,
  mimeType: string,
  caller?: { uid?: string; email?: string | null }
): Promise<{ status: number; bodyText: string; rangeHeader: string | null }> {
  const res = await fetch('/api/drive/upload/chunk-proxy', {
    method: 'PUT',
    headers: {
      ...buildCallerAuthHeaders(caller),
      'x-drive-session-uri': sessionUri,
      'x-upload-content-type': mimeType || 'application/octet-stream',
      ...(contentRange ? { 'x-content-range': contentRange } : {}),
    },
    body: chunk,
  });
  const bodyText = await res.text().catch(() => '');
  return {
    status: res.status,
    bodyText,
    rangeHeader: res.headers.get('x-drive-range'),
  };
}

export async function verifyDriveFile(
  driveFileId: string,
  caller?: { uid?: string; email?: string | null }
): Promise<DriveUploadResult> {
  const res = await fetch(`/api/drive/files/${encodeURIComponent(driveFileId)}/verify`, {
    headers: buildCallerAuthHeaders(caller),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.id) {
    throw new Error(data?.error || 'Falha ao confirmar tamanho do arquivo no Google Drive.');
  }
  const size = data.size !== undefined && data.size !== null ? Number(data.size) : -1;
  return {
    driveFileId: String(data.id),
    name: String(data.name || ''),
    size,
    mimeType: String(data.mimeType || 'application/octet-stream'),
    trashed: Boolean(data.trashed),
  };
}

/**
 * Cria sessão resumível no servidor e envia os bytes diretamente do navegador para o Google Drive
 * em partes de 2 MiB (múltiplo de 256 KiB e compatível com limite de ~4,5 MB do host).
 */
export async function uploadBlobToDriveResumable(
  blob: Blob,
  options: {
    name: string;
    mimeType?: string;
    isThumbnail?: boolean;
    ptbFileId?: string;
    parentDriveFolderId?: string | null;
    folderChain?: DriveFolderNodePayload[];
    caller?: { uid?: string; email?: string | null };
  },
  onProgress?: (percent: number, speedText?: string) => void
): Promise<DriveUploadResult> {
  const mimeType = options.mimeType || blob.type || 'application/octet-stream';
  const totalSize = blob.size;

  const initRes = await fetch('/api/drive/upload/session', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildCallerAuthHeaders(options.caller),
    },
    body: JSON.stringify({
      name: options.name,
      mimeType,
      size: totalSize,
      isThumbnail: Boolean(options.isThumbnail),
      ptbFileId: options.ptbFileId,
      parentDriveFolderId: options.parentDriveFolderId || undefined,
      folderChain:
        Array.isArray(options.folderChain) && options.folderChain.length > 0
          ? options.folderChain
          : undefined,
    }),
  });

  const initData = await initRes.json().catch(() => ({}));
  if (!initRes.ok) {
    throw new Error(initData?.error || 'Falha ao criar sessão resumível no Google Drive.');
  }

  const resolvedFolders: Record<string, string> | undefined = initData.resolvedFolders;
  const parentDriveFolderId: string | null = initData.folderId || null;

  if (initData.alreadyExists && initData.existingFile?.id) {
    const existingId = String(initData.existingFile.id);
    const verifiedExisting = await verifyDriveFile(existingId, options.caller);
    if (verifiedExisting.trashed || !Number.isFinite(verifiedExisting.size) || verifiedExisting.size !== totalSize) {
      throw new Error(
        `Arquivo existente no Drive falhou na conferência de tamanho (original ${totalSize} bytes, Drive ${verifiedExisting.size} bytes).`
      );
    }
    if (onProgress) onProgress(100, 'Já enviado ao Drive');
    return {
      driveFileId: verifiedExisting.driveFileId,
      name: verifiedExisting.name || String(initData.existingFile.name || options.name),
      size: verifiedExisting.size,
      mimeType: verifiedExisting.mimeType || String(initData.existingFile.mimeType || mimeType),
      parentDriveFolderId,
      ...(resolvedFolders ? { resolvedFolders } : {}),
    };
  }

  const sessionUri = String(initData.sessionUri || '');
  if (!sessionUri) {
    throw new Error('Servidor não retornou URI de sessão do Google Drive.');
  }

  const startTime = Date.now();
  let useProxy = false;

  if (totalSize === 0) {
    const emptyRes = await sendChunkXhrDirect(sessionUri, blob, null, mimeType).catch(async () => {
      return await sendChunkViaServerProxy(sessionUri, blob, null, mimeType, options.caller);
    });
    if (emptyRes.status < 200 || emptyRes.status >= 300) {
      throw new Error(`Falha ao enviar arquivo vazio ao Drive (${emptyRes.status}).`);
    }
    const parsed = JSON.parse(emptyRes.bodyText || '{}');
    if (!parsed?.id) {
      throw new Error('Upload ao Google Drive finalizou sem retornar o ID do arquivo.');
    }
    const verifiedEmpty = await verifyDriveFile(String(parsed.id), options.caller);
    if (verifiedEmpty.trashed || verifiedEmpty.size !== 0) {
      throw new Error(
        `Tamanho divergente após envio ao Google Drive (esperado 0 bytes, recebido ${verifiedEmpty.size} bytes).`
      );
    }
    if (onProgress) onProgress(100, 'Concluído');
    return {
      driveFileId: verifiedEmpty.driveFileId,
      name: verifiedEmpty.name || String(parsed.name || options.name),
      size: verifiedEmpty.size,
      mimeType: verifiedEmpty.mimeType || String(parsed.mimeType || mimeType),
      parentDriveFolderId,
      ...(resolvedFolders ? { resolvedFolders } : {}),
    };
  }

  let offset = 0;
  let finalMeta: any = null;

  while (offset < totalSize) {
    const end = Math.min(totalSize, offset + DRIVE_CHUNK_SIZE_BYTES);
    const slice = blob.slice(offset, end);
    const contentRange = `bytes ${offset}-${end - 1}/${totalSize}`;

    let res: { status: number; bodyText: string; rangeHeader: string | null };
    if (!useProxy) {
      try {
        res = await sendChunkXhrDirect(sessionUri, slice, contentRange, mimeType, (loaded) => {
          if (onProgress) {
            const totalLoaded = offset + loaded;
            const pct = Math.min(99, Math.round((totalLoaded / totalSize) * 100));
            const elapsed = Math.max(0.1, (Date.now() - startTime) / 1000);
            const speedMb = totalLoaded / (1024 * 1024) / elapsed;
            onProgress(pct, `${speedMb.toFixed(1)} MB/s · Drive`);
          }
        });
      } catch (err: any) {
        if (err?.message === 'DIRECT_CORS_OR_NETWORK_ERROR') {
          useProxy = true;
          res = await sendChunkViaServerProxy(
            sessionUri,
            slice,
            contentRange,
            mimeType,
            options.caller
          );
        } else {
          throw err;
        }
      }
    } else {
      res = await sendChunkViaServerProxy(sessionUri, slice, contentRange, mimeType, options.caller);
      if (onProgress) {
        const pct = Math.min(99, Math.round((end / totalSize) * 100));
        const elapsed = Math.max(0.1, (Date.now() - startTime) / 1000);
        const speedMb = end / (1024 * 1024) / elapsed;
        onProgress(pct, `${speedMb.toFixed(1)} MB/s · Drive`);
      }
    }

    if (res.status === 200 || res.status === 201) {
      finalMeta = JSON.parse(res.bodyText || '{}');
      break;
    }

    if (res.status === 308) {
      let nextOffset = end;
      if (res.rangeHeader) {
        const match = res.rangeHeader.match(/bytes=0-(\d+)/i);
        if (match?.[1]) {
          nextOffset = parseInt(match[1], 10) + 1;
        }
      }
      offset = Math.max(nextOffset, offset + 1);
      continue;
    }

    throw new Error(
      `Erro do Google Drive durante upload resumível (HTTP ${res.status}): ${res.bodyText.slice(0, 200)}`
    );
  }

  if (!finalMeta?.id) {
    throw new Error('Upload ao Google Drive finalizou sem retornar o ID do arquivo.');
  }

  const verified = await verifyDriveFile(String(finalMeta.id), options.caller);
  const reportedSize = verified.size;
  const verifiedMime = verified.mimeType || String(finalMeta.mimeType || mimeType);
  const verifiedName = verified.name || String(finalMeta.name || options.name);

  if (verified.trashed || !Number.isFinite(reportedSize) || reportedSize !== totalSize) {
    throw new Error(
      `Envio falhou na conferência de integridade: tamanho no Google Drive (${reportedSize} bytes) diverge do original (${totalSize} bytes).`
    );
  }

  if (onProgress) onProgress(100, 'Concluído no Drive');

  return {
    driveFileId: String(finalMeta.id),
    name: verifiedName,
    size: reportedSize,
    mimeType: verifiedMime,
    parentDriveFolderId,
    ...(resolvedFolders ? { resolvedFolders } : {}),
  };
}

function classifyOriginType(url: string): string {
  if (url.startsWith('chunked://')) return 'chunked://';
  if (url.startsWith('data:')) return 'data:';
  if (url.startsWith('/uploads/')) return '/uploads';
  if (url.startsWith('https://')) return 'Firebase Storage';
  return 'Desconhecido';
}

export async function runSafeDriveMigration(params: {
  files: FileRecord[];
  folders?: Folder[];
  caller: { uid: string; email?: string | null };
  onlyFailures?: boolean;
  existingJob?: DriveMigrationJobState | null;
  resolveChunkedBlob: (chunkUri: string, fallbackMime?: string) => Promise<Blob | null>;
  updateFileRecord: (id: string, updates: Partial<FileRecord>) => Promise<void>;
  updateFolderRecord?: (id: string, updates: Partial<Folder>) => Promise<void>;
  shouldPause: () => boolean;
  onProgress: (job: DriveMigrationJobState) => void;
}): Promise<DriveMigrationJobState> {
  const {
    files,
    folders = [],
    caller,
    onlyFailures = false,
    existingJob,
    resolveChunkedBlob,
    updateFileRecord,
    updateFolderRecord,
    shouldPause,
    onProgress,
  } = params;

  const totalFiles = files.length;
  const alreadyMigrated = files.filter((f) => Boolean(f.driveFileId));
  const pendingFiles = files.filter((f) => !f.driveFileId);

  const failureIds = new Set((existingJob?.failures || []).map((f) => f.fileId));
  const targets = onlyFailures
    ? pendingFiles.filter((f) => failureIds.has(f.id))
    : pendingFiles;

  const job: DriveMigrationJobState = {
    id: MIGRATION_JOB_KEY,
    status: 'running',
    startedAt: existingJob?.startedAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    totalFiles,
    alreadyInDriveCount: alreadyMigrated.length,
    copiedCount: onlyFailures ? existingJob?.copiedCount || 0 : 0,
    processedIds: [...(existingJob?.processedIds || [])],
    failures: onlyFailures
      ? (existingJob?.failures || []).filter((f) => !targets.some((t) => t.id === f.fileId))
      : [],
  };

  const processedSet = new Set(job.processedIds);

  await saveMigrationJob(job);
  onProgress({ ...job, failures: [...job.failures] });

  const BATCH_SIZE = 3;
  for (let i = 0; i < targets.length; i += BATCH_SIZE) {
    if (shouldPause()) {
      job.status = 'paused';
      job.currentFileName = undefined;
      job.updatedAt = new Date().toISOString();
      await saveMigrationJob(job);
      onProgress({ ...job, failures: [...job.failures] });
      return job;
    }

    const batch = targets.slice(i, i + BATCH_SIZE);
    for (const file of batch) {
      if (shouldPause()) {
        job.status = 'paused';
        job.currentFileName = undefined;
        job.updatedAt = new Date().toISOString();
        await saveMigrationJob(job);
        onProgress({ ...job, failures: [...job.failures] });
        return job;
      }

      if (file.driveFileId) continue;

      const sourceUrl = String(file.legacyUrl || file.downloadUrl || '').trim();
      const originType = classifyOriginType(sourceUrl);
      job.currentFileName = file.name;
      job.updatedAt = new Date().toISOString();
      onProgress({ ...job, failures: [...job.failures] });

      try {
        if (!sourceUrl) {
          throw new Error('Registro sem URL de origem nem legacyUrl.');
        }

        let sourceBlob: Blob | null = null;

        if (sourceUrl.startsWith('chunked://')) {
          sourceBlob = await resolveChunkedBlob(sourceUrl, file.mimeType);
          if (!sourceBlob) {
            throw new Error('Dados fragmentados (file_data / file_chunks) não encontrados.');
          }
        } else if (sourceUrl.startsWith('data:')) {
          sourceBlob = dataUrlToBlob(sourceUrl, file.mimeType || 'application/octet-stream');
        } else if (sourceUrl.startsWith('/uploads/')) {
          const res = await fetch(sourceUrl);
          if (!res.ok) {
            throw new Error(`Arquivo local não encontrado em ${sourceUrl} (HTTP ${res.status}).`);
          }
          sourceBlob = await res.blob();
        } else if (/^https?:\/\//i.test(sourceUrl)) {
          try {
            const direct = await fetch(sourceUrl);
            if (!direct.ok) throw new Error(`HTTP ${direct.status}`);
            sourceBlob = await direct.blob();
          } catch {
            const proxied = await fetch(
              `/api/drive/proxy-legacy?url=${encodeURIComponent(sourceUrl)}`,
              { headers: buildCallerAuthHeaders(caller) }
            );
            if (!proxied.ok) {
              const errData = await proxied.json().catch(() => ({}));
              throw new Error(errData?.error || `Falha ao ler origem remota (${proxied.status}).`);
            }
            sourceBlob = await proxied.blob();
          }
        } else {
          throw new Error(`Formato de origem não suportado: ${sourceUrl.slice(0, 48)}`);
        }

        if (!sourceBlob || (sourceBlob.size === 0 && (file.size || 0) > 0)) {
          throw new Error('Arquivo de origem retornou 0 bytes.');
        }

        const folderChain = file.folderId
          ? buildFolderAncestorChain(file.folderId, folders)
          : [];

        const driveUploaded = await uploadBlobToDriveResumable(sourceBlob, {
          name: file.name || file.originalName || file.id,
          mimeType: file.mimeType || sourceBlob.type || 'application/octet-stream',
          ptbFileId: file.id,
          folderChain,
          caller,
        });

        if (driveUploaded.resolvedFolders && updateFolderRecord) {
          for (const [fId, dId] of Object.entries(driveUploaded.resolvedFolders)) {
            const matchFolder = folders.find((f) => f.id === fId);
            if (matchFolder && (matchFolder.driveFolderId !== dId || matchFolder.driveSyncPending)) {
              await updateFolderRecord(fId, {
                driveFolderId: dId,
                driveSyncPending: false,
                driveSyncedAt: new Date().toISOString(),
              }).catch(() => {});
              matchFolder.driveFolderId = dId;
              matchFolder.driveSyncPending = false;
            }
          }
        }

        // Conferência explícita: só preenche driveFileId depois de confirmar tamanho exato
        if (driveUploaded.size !== sourceBlob.size) {
          throw new Error(
            `Conferência de tamanho falhou (origem ${sourceBlob.size} bytes vs Drive ${driveUploaded.size} bytes).`
          );
        }

        // Separa miniatura na pasta de miniaturas do Drive com nome claro (miniatura_...)
        let thumbUpdates: Partial<FileRecord> = {};
        if (
          file.thumbnailUrl &&
          file.thumbnailUrl.startsWith('data:') &&
          !file.thumbnailDriveFileId
        ) {
          try {
            const thumbBlob = dataUrlToBlob(file.thumbnailUrl, 'image/jpeg');
            const thumbRes = await uploadBlobToDriveResumable(thumbBlob, {
              name: buildThumbnailFileName(file.id, file.name, thumbBlob.type || 'image/jpeg'),
              mimeType: thumbBlob.type || 'image/jpeg',
              isThumbnail: true,
              caller,
            });
            thumbUpdates = {
              thumbnailDriveFileId: thumbRes.driveFileId,
              thumbnailUrl: `/api/drive/stream/${thumbRes.driveFileId}`,
            };
          } catch (thumbErr) {
            console.warn(`Aviso: miniatura de ${file.name} não migrada:`, thumbErr);
          }
        }

        const now = new Date().toISOString();
        await updateFileRecord(file.id, {
          legacyUrl: sourceUrl,
          legacyStoragePath: file.legacyStoragePath || file.storagePath,
          driveFileId: driveUploaded.driveFileId,
          driveMimeType: driveUploaded.mimeType,
          driveSize: driveUploaded.size,
          name: file.name,
          size: driveUploaded.size,
          mimeType: driveUploaded.mimeType || file.mimeType,
          downloadUrl: `/api/files/${file.id}/download`,
          storagePath: `gdrive://${driveUploaded.driveFileId}`,
          storageKey: `gdrive://${driveUploaded.driveFileId}`,
          migratedToDriveAt: now,
          updatedAt: now,
          ...thumbUpdates,
        });

        if (!processedSet.has(file.id)) {
          processedSet.add(file.id);
          job.processedIds.push(file.id);
        }
        job.copiedCount += 1;
        job.alreadyInDriveCount += 1;
        job.failures = job.failures.filter((f) => f.fileId !== file.id);
      } catch (err: any) {
        const prevFail = existingJob?.failures?.find((f) => f.fileId === file.id);
        job.failures = [
          ...job.failures.filter((f) => f.fileId !== file.id),
          {
            fileId: file.id,
            fileName: file.name || file.id,
            originType,
            originUrl: sourceUrl.startsWith('data:')
              ? `${sourceUrl.slice(0, 48)}...`
              : sourceUrl,
            error: err?.message || 'Erro desconhecido durante cópia para o Drive.',
            attempts: (prevFail?.attempts || 0) + 1,
            lastAttemptAt: new Date().toISOString(),
          },
        ];
      }

      job.updatedAt = new Date().toISOString();
      await saveMigrationJob(job);
      onProgress({ ...job, failures: [...job.failures] });
    }
  }

  job.status = 'completed';
  job.currentFileName = undefined;
  job.completedAt = new Date().toISOString();
  job.updatedAt = job.completedAt;
  await saveMigrationJob(job);
  onProgress({ ...job, failures: [...job.failures] });
  return job;
}

// ==========================================
// ESPELHAMENTO DE PASTAS, SINCRONIZAÇÃO DE ARQUIVOS E ORGANIZAÇÃO EM LOTES
// ==========================================

export function buildFolderAncestorChain(
  leafFolderId: string | null | undefined,
  allFolders: Folder[],
  overrideLeaf?: DriveFolderNodePayload
): DriveFolderNodePayload[] {
  const byId = new Map<string, Folder>();
  for (const f of allFolders) {
    if (f?.id) byId.set(f.id, f);
  }

  const chain: DriveFolderNodePayload[] = [];
  const visited = new Set<string>();

  if (overrideLeaf && overrideLeaf.id) {
    chain.push({
      id: overrideLeaf.id,
      name: overrideLeaf.name,
      parentId: overrideLeaf.parentId || null,
      driveFolderId: overrideLeaf.driveFolderId || null,
      inTrash: Boolean(overrideLeaf.inTrash),
    });
    visited.add(overrideLeaf.id);
    let currId: string | null = overrideLeaf.parentId || null;
    while (currId && !visited.has(currId) && chain.length < 50) {
      visited.add(currId);
      const found = byId.get(currId);
      if (!found) break;
      chain.push({
        id: found.id,
        name: found.name,
        parentId: found.parentId || null,
        driveFolderId: found.driveFolderId || null,
        inTrash: Boolean(found.inTrash),
      });
      currId = found.parentId || null;
    }
  } else {
    let currId: string | null = leafFolderId || null;
    while (currId && !visited.has(currId) && chain.length < 50) {
      visited.add(currId);
      const found = byId.get(currId);
      if (!found) break;
      chain.push({
        id: found.id,
        name: found.name,
        parentId: found.parentId || null,
        driveFolderId: found.driveFolderId || null,
        inTrash: Boolean(found.inTrash),
      });
      currId = found.parentId || null;
    }
  }

  return chain.reverse();
}

export function sortFoldersTopologically(allFolders: Folder[]): Folder[] {
  const byId = new Map<string, Folder>();
  for (const f of allFolders) {
    if (f?.id) byId.set(f.id, f);
  }

  const result: Folder[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();

  const visit = (folder: Folder) => {
    if (visited.has(folder.id)) return;
    if (visiting.has(folder.id)) return; // Guard against cycle
    visiting.add(folder.id);
    if (folder.parentId && byId.has(folder.parentId)) {
      visit(byId.get(folder.parentId)!);
    }
    visiting.delete(folder.id);
    visited.add(folder.id);
    result.push(folder);
  };

  for (const f of allFolders) {
    visit(f);
  }
  return result;
}

export async function ensureDriveFolderChainRemote(
  chain: DriveFolderNodePayload[],
  caller?: { uid?: string; email?: string | null }
): Promise<{
  connected: boolean;
  rootFolderId?: string;
  leafDriveFolderId?: string | null;
  resolvedFolders?: Record<string, string>;
}> {
  if (!chain || chain.length === 0) return { connected: true, resolvedFolders: {} };
  const res = await fetch('/api/drive/folders/ensure-chain', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildCallerAuthHeaders(caller),
    },
    body: JSON.stringify({ chain }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 409 || data?.connected === false) {
    return { connected: false };
  }
  if (!res.ok) {
    throw new Error(data?.error || 'Falha ao espelhar pasta no Google Drive.');
  }
  return { connected: true, ...data };
}

export async function renameDriveFolderRemote(
  params: {
    siteFolderId: string;
    driveFolderId?: string | null;
    name: string;
    chain?: DriveFolderNodePayload[];
  },
  caller?: { uid?: string; email?: string | null }
): Promise<{
  connected: boolean;
  driveFolderId?: string;
  resolvedFolders?: Record<string, string>;
}> {
  const res = await fetch(`/api/drive/folders/${encodeURIComponent(params.siteFolderId)}/rename`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildCallerAuthHeaders(caller),
    },
    body: JSON.stringify({
      driveFolderId: params.driveFolderId || null,
      name: params.name,
      chain: params.chain,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 409 || data?.connected === false) {
    return { connected: false };
  }
  if (!res.ok) {
    throw new Error(data?.error || 'Falha ao renomear pasta no Google Drive.');
  }
  return { connected: true, ...data };
}

export async function moveDriveFolderRemote(
  params: {
    siteFolderId: string;
    driveFolderId?: string | null;
    name: string;
    inTrash?: boolean;
    targetParentChain?: DriveFolderNodePayload[];
  },
  caller?: { uid?: string; email?: string | null }
): Promise<{
  connected: boolean;
  driveFolderId?: string;
  resolvedFolders?: Record<string, string>;
}> {
  const res = await fetch(`/api/drive/folders/${encodeURIComponent(params.siteFolderId)}/move`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildCallerAuthHeaders(caller),
    },
    body: JSON.stringify({
      driveFolderId: params.driveFolderId || null,
      name: params.name,
      inTrash: Boolean(params.inTrash),
      targetParentChain: params.targetParentChain || [],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 409 || data?.connected === false) {
    return { connected: false };
  }
  if (!res.ok) {
    throw new Error(data?.error || 'Falha ao mover pasta no Google Drive.');
  }
  return { connected: true, ...data };
}

export async function trashDriveFolderRemote(
  params: {
    siteFolderId: string;
    driveFolderId?: string | null;
    trashed: boolean;
    childFolders?: Array<{ id: string; driveFolderId?: string | null }>;
    childFiles?: Array<{ id: string; driveFileId?: string | null }>;
    restoreChain?: DriveFolderNodePayload[];
  },
  caller?: { uid?: string; email?: string | null }
): Promise<{
  connected: boolean;
  driveFolderId?: string | null;
  resolvedFolders?: Record<string, string>;
}> {
  const res = await fetch(`/api/drive/folders/${encodeURIComponent(params.siteFolderId)}/trash`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildCallerAuthHeaders(caller),
    },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 409 || data?.connected === false) {
    return { connected: false };
  }
  if (!res.ok) {
    throw new Error(data?.error || 'Falha ao atualizar lixeira da pasta no Google Drive.');
  }
  return { connected: true, ...data };
}

export async function syncDriveFileRemote(
  params: {
    siteFileId: string;
    driveFileId?: string | null;
    action: 'rename' | 'move' | 'trash' | 'restore';
    name?: string;
    folderChain?: DriveFolderNodePayload[];
  },
  caller?: { uid?: string; email?: string | null }
): Promise<{
  connected: boolean;
  found?: boolean;
  driveFileId?: string | null;
  resolvedFolders?: Record<string, string>;
}> {
  const res = await fetch(`/api/drive/files/${encodeURIComponent(params.siteFileId)}/sync`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildCallerAuthHeaders(caller),
    },
    body: JSON.stringify({
      driveFileId: params.driveFileId || null,
      action: params.action,
      name: params.name,
      folderChain: params.folderChain,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 409 || data?.connected === false) {
    return { connected: false };
  }
  if (!res.ok) {
    throw new Error(data?.error || 'Falha ao sincronizar arquivo no Google Drive.');
  }
  return { connected: true, ...data };
}

// ==========================================
// JOB RETOMÁVEL: "ORGANIZAR ARQUIVOS NO DRIVE"
// ==========================================

export interface DriveOrganizeFailure {
  itemId: string;
  itemType: 'folder' | 'file';
  name: string;
  error: string;
  attempts: number;
  lastAttemptAt: string;
}

export interface DriveOrganizeJobState {
  id: string;
  status: 'idle' | 'running' | 'paused' | 'completed';
  phase: 'folders' | 'files' | 'done';
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
  totalFolders: number;
  totalFiles: number;
  foldersCreated: number;
  foldersSynced: number;
  filesMoved: number;
  filesAlreadyOk: number;
  filesSkippedNoDrive: number;
  processedFolderIds: string[];
  processedFileIds: string[];
  knownDriveFolderIds: Record<string, string>;
  failures: DriveOrganizeFailure[];
  currentItemName?: string;
}

const ORGANIZE_IDB_NAME = 'ptb_midia_drive_organize_db';
const ORGANIZE_IDB_STORE = 'organize_jobs';
const ORGANIZE_JOB_KEY = 'active_drive_organize_v1';

function openOrganizeDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }
    const req = indexedDB.open(ORGANIZE_IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ORGANIZE_IDB_STORE)) {
        db.createObjectStore(ORGANIZE_IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erro ao abrir armazenamento da organização.'));
  });
}

export async function loadSavedOrganizeJob(): Promise<DriveOrganizeJobState | null> {
  try {
    const db = await openOrganizeDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(ORGANIZE_IDB_STORE, 'readonly');
      const req = tx.objectStore(ORGANIZE_IDB_STORE).get(ORGANIZE_JOB_KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as DriveOrganizeJobState) || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function saveOrganizeJob(job: DriveOrganizeJobState): Promise<void> {
  const db = await openOrganizeDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(ORGANIZE_IDB_STORE, 'readwrite');
    const req = tx.objectStore(ORGANIZE_IDB_STORE).put(job);
    req.onsuccess = () => {
      db.close();
      resolve();
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function clearSavedOrganizeJob(): Promise<void> {
  try {
    const db = await openOrganizeDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ORGANIZE_IDB_STORE, 'readwrite');
      const req = tx.objectStore(ORGANIZE_IDB_STORE).delete(ORGANIZE_JOB_KEY);
      req.onsuccess = () => {
        db.close();
        resolve();
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {}
}

export async function runDriveOrganizeJob(params: {
  folders: Folder[];
  files: FileRecord[];
  caller: { uid: string; email?: string | null };
  existingJob?: DriveOrganizeJobState | null;
  onlyFailures?: boolean;
  resetCompleted?: boolean;
  updateFolderRecord: (id: string, updates: Partial<Folder>) => Promise<void>;
  updateFileRecord: (id: string, updates: Partial<FileRecord>) => Promise<void>;
  shouldPause: () => boolean;
  onProgress: (job: DriveOrganizeJobState) => void;
}): Promise<DriveOrganizeJobState> {
  const {
    folders,
    files,
    caller,
    existingJob,
    onlyFailures = false,
    resetCompleted = false,
    updateFolderRecord,
    updateFileRecord,
    shouldPause,
    onProgress,
  } = params;

  const orderedFolders = sortFoldersTopologically(folders);
  const canResume = Boolean(
    existingJob &&
      !resetCompleted &&
      (existingJob.status === 'paused' || onlyFailures)
  );

  const initialKnown: Record<string, string> = {};
  for (const f of orderedFolders) {
    if (f.driveFolderId) initialKnown[f.id] = f.driveFolderId;
  }
  if (canResume && existingJob?.knownDriveFolderIds) {
    Object.assign(initialKnown, existingJob.knownDriveFolderIds);
  }

  const job: DriveOrganizeJobState = {
    id: ORGANIZE_JOB_KEY,
    status: 'running',
    phase: 'folders',
    startedAt: canResume && existingJob ? existingJob.startedAt : new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    totalFolders: orderedFolders.length,
    totalFiles: files.length,
    foldersCreated: canResume && existingJob ? existingJob.foldersCreated : 0,
    foldersSynced: canResume && existingJob ? existingJob.foldersSynced : 0,
    filesMoved: canResume && existingJob ? existingJob.filesMoved : 0,
    filesAlreadyOk: canResume && existingJob ? existingJob.filesAlreadyOk : 0,
    filesSkippedNoDrive: canResume && existingJob ? existingJob.filesSkippedNoDrive : 0,
    processedFolderIds: canResume && existingJob ? [...existingJob.processedFolderIds] : [],
    processedFileIds: canResume && existingJob ? [...existingJob.processedFileIds] : [],
    knownDriveFolderIds: initialKnown,
    failures: onlyFailures && existingJob ? [] : canResume && existingJob ? [...existingJob.failures] : [],
  };

  const processedFolderSet = new Set(job.processedFolderIds);
  const processedFileSet = new Set(job.processedFileIds);

  let targetFolders = orderedFolders;
  let targetFiles = files;

  if (onlyFailures && existingJob) {
    const failedFolderIds = new Set(
      existingJob.failures.filter((f) => f.itemType === 'folder').map((f) => f.itemId)
    );
    const failedFileIds = new Set(
      existingJob.failures.filter((f) => f.itemType === 'file').map((f) => f.itemId)
    );
    targetFolders = orderedFolders.filter((f) => failedFolderIds.has(f.id));
    targetFiles = files.filter((f) => failedFileIds.has(f.id));
  } else {
    targetFolders = orderedFolders.filter((f) => !processedFolderSet.has(f.id));
    targetFiles = files.filter((f) => !processedFileSet.has(f.id));
  }

  await saveOrganizeJob(job);
  onProgress({ ...job, failures: [...job.failures] });

  const FOLDER_BATCH_SIZE = 5;
  for (let i = 0; i < targetFolders.length; i += FOLDER_BATCH_SIZE) {
    if (shouldPause()) {
      job.status = 'paused';
      job.currentItemName = undefined;
      job.updatedAt = new Date().toISOString();
      await saveOrganizeJob(job);
      onProgress({ ...job, failures: [...job.failures] });
      return job;
    }

    const batch = targetFolders.slice(i, i + FOLDER_BATCH_SIZE);
    job.phase = 'folders';
    job.currentItemName = batch[0]?.name;
    job.updatedAt = new Date().toISOString();
    onProgress({ ...job, failures: [...job.failures] });

    try {
      const res = await fetch('/api/drive/organize/folders-batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildCallerAuthHeaders(caller),
        },
        body: JSON.stringify({
          folders: batch.map((f) => ({
            id: f.id,
            name: f.name,
            parentId: f.parentId || null,
            driveFolderId: f.driveFolderId || job.knownDriveFolderIds[f.id] || null,
            parentDriveFolderId: f.parentId ? job.knownDriveFolderIds[f.parentId] || null : null,
            inTrash: Boolean(f.inTrash),
          })),
          knownDriveFolderIds: job.knownDriveFolderIds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Falha no lote de pastas (${res.status}).`);
      }

      if (data.resolvedFolders && typeof data.resolvedFolders === 'object') {
        Object.assign(job.knownDriveFolderIds, data.resolvedFolders);
      }

      const createdSet = new Set<string>(Array.isArray(data.createdIds) ? data.createdIds : []);
      const syncedSet = new Set<string>(Array.isArray(data.syncedIds) ? data.syncedIds : []);
      const failedMap = new Map<string, string>();
      for (const fail of data.failures || []) {
        failedMap.set(fail.id, fail.error);
      }

      const now = new Date().toISOString();
      for (const f of batch) {
        if (failedMap.has(f.id)) {
          const prevAttempts =
            existingJob?.failures?.find((x) => x.itemType === 'folder' && x.itemId === f.id)
              ?.attempts || 0;
          job.failures = [
            ...job.failures.filter((x) => !(x.itemType === 'folder' && x.itemId === f.id)),
            {
              itemId: f.id,
              itemType: 'folder',
              name: f.name,
              error: failedMap.get(f.id) || 'Erro desconhecido.',
              attempts: prevAttempts + 1,
              lastAttemptAt: now,
            },
          ];
          continue;
        }

        const resolvedId = job.knownDriveFolderIds[f.id];
        if (resolvedId && (f.driveFolderId !== resolvedId || f.driveSyncPending)) {
          await updateFolderRecord(f.id, {
            driveFolderId: resolvedId,
            driveSyncPending: false,
            driveSyncedAt: now,
          }).catch(() => {});
        }

        if (createdSet.has(f.id)) {
          job.foldersCreated += 1;
        } else if (syncedSet.has(f.id)) {
          job.foldersSynced += 1;
        }

        if (!processedFolderSet.has(f.id)) {
          processedFolderSet.add(f.id);
          job.processedFolderIds.push(f.id);
        }
        job.failures = job.failures.filter(
          (x) => !(x.itemType === 'folder' && x.itemId === f.id)
        );
      }
    } catch (err: any) {
      const now = new Date().toISOString();
      for (const f of batch) {
        const prevAttempts =
          existingJob?.failures?.find((x) => x.itemType === 'folder' && x.itemId === f.id)
            ?.attempts || 0;
        job.failures = [
          ...job.failures.filter((x) => !(x.itemType === 'folder' && x.itemId === f.id)),
          {
            itemId: f.id,
            itemType: 'folder',
            name: f.name,
            error: err?.message || 'Erro de rede ao organizar pasta.',
            attempts: prevAttempts + 1,
            lastAttemptAt: now,
          },
        ];
      }
    }

    job.updatedAt = new Date().toISOString();
    await saveOrganizeJob(job);
    onProgress({ ...job, failures: [...job.failures] });
  }

  job.phase = 'files';
  const FILE_BATCH_SIZE = 5;
  for (let i = 0; i < targetFiles.length; i += FILE_BATCH_SIZE) {
    if (shouldPause()) {
      job.status = 'paused';
      job.currentItemName = undefined;
      job.updatedAt = new Date().toISOString();
      await saveOrganizeJob(job);
      onProgress({ ...job, failures: [...job.failures] });
      return job;
    }

    const batch = targetFiles.slice(i, i + FILE_BATCH_SIZE);
    job.currentItemName = batch[0]?.name;
    job.updatedAt = new Date().toISOString();
    onProgress({ ...job, failures: [...job.failures] });

    try {
      const res = await fetch('/api/drive/organize/files-batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...buildCallerAuthHeaders(caller),
        },
        body: JSON.stringify({
          files: batch.map((file) => ({
            id: file.id,
            name: file.name,
            driveFileId: file.driveFileId || null,
            targetParentDriveFolderId: file.folderId
              ? job.knownDriveFolderIds[file.folderId] || null
              : null,
            inTrash: Boolean(file.inTrash),
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Falha no lote de arquivos (${res.status}).`);
      }

      const movedSet = new Set<string>(Array.isArray(data.movedIds) ? data.movedIds : []);
      const okSet = new Set<string>(
        Array.isArray(data.alreadyInPlaceIds) ? data.alreadyInPlaceIds : []
      );
      const skippedSet = new Set<string>(Array.isArray(data.skippedIds) ? data.skippedIds : []);
      const discovered: Record<string, string> = data.discoveredDriveFileIds || {};
      const failedMap = new Map<string, string>();
      for (const fail of data.failures || []) {
        failedMap.set(fail.id, fail.error);
      }

      const now = new Date().toISOString();
      for (const file of batch) {
        if (failedMap.has(file.id)) {
          const prevAttempts =
            existingJob?.failures?.find((x) => x.itemType === 'file' && x.itemId === file.id)
              ?.attempts || 0;
          job.failures = [
            ...job.failures.filter((x) => !(x.itemType === 'file' && x.itemId === file.id)),
            {
              itemId: file.id,
              itemType: 'file',
              name: file.name,
              error: failedMap.get(file.id) || 'Erro desconhecido.',
              attempts: prevAttempts + 1,
              lastAttemptAt: now,
            },
          ];
          continue;
        }

        if (discovered[file.id]) {
          await updateFileRecord(file.id, {
            driveFileId: discovered[file.id],
            downloadUrl: `/api/files/${file.id}/download`,
            storagePath: `gdrive://${discovered[file.id]}`,
            storageKey: `gdrive://${discovered[file.id]}`,
          }).catch(() => {});
        }

        if (movedSet.has(file.id)) {
          job.filesMoved += 1;
        } else if (okSet.has(file.id)) {
          job.filesAlreadyOk += 1;
        } else if (skippedSet.has(file.id)) {
          job.filesSkippedNoDrive += 1;
        }

        if (!processedFileSet.has(file.id)) {
          processedFileSet.add(file.id);
          job.processedFileIds.push(file.id);
        }
        job.failures = job.failures.filter(
          (x) => !(x.itemType === 'file' && x.itemId === file.id)
        );
      }
    } catch (err: any) {
      const now = new Date().toISOString();
      for (const file of batch) {
        const prevAttempts =
          existingJob?.failures?.find((x) => x.itemType === 'file' && x.itemId === file.id)
            ?.attempts || 0;
        job.failures = [
          ...job.failures.filter((x) => !(x.itemType === 'file' && x.itemId === file.id)),
          {
            itemId: file.id,
            itemType: 'file',
            name: file.name,
            error: err?.message || 'Erro de rede ao mover arquivo.',
            attempts: prevAttempts + 1,
            lastAttemptAt: now,
          },
        ];
      }
    }

    job.updatedAt = new Date().toISOString();
    await saveOrganizeJob(job);
    onProgress({ ...job, failures: [...job.failures] });
  }

  job.status = 'completed';
  job.phase = 'done';
  job.currentItemName = undefined;
  job.completedAt = new Date().toISOString();
  job.updatedAt = job.completedAt;
  await saveOrganizeJob(job);
  onProgress({ ...job, failures: [...job.failures] });
  return job;
}
