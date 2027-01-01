import type { AlbumFontFamily, AlbumStatus, AlbumStudioConfig, AlbumTemplateId } from '../types.js';
import {
  cloneTemplateStudio,
  containsForbiddenCode,
  normalizeHexColor,
  sanitizeStudioExtraButtons,
} from './albumStudioPresets.js';

export interface GalleryDriveFolder {
  id: string;
  name: string;
  folderId: string;
  url: string;
  createdAt: string;
}

const SAFE_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;

/**
 * Permanent Drive folders configured directly in the app.
 * Available on Vercel (mpetb.vercel.app), dev, and published URLs
 * without Firestore quota usage and regardless of server restarts.
 */
export const STATIC_GALLERY_DRIVE_FOLDERS: GalleryDriveFolder[] = [
  {
    id: 'drv_fotos_gerais',
    name: 'Fotos Gerais',
    folderId: '1-igokeOCDyk1wOlEkoNeTJYaysb3NwIy',
    url: 'https://drive.google.com/drive/folders/1-igokeOCDyk1wOlEkoNeTJYaysb3NwIy?usp=sharing',
    createdAt: '2026-12-26T00:00:00.000Z',
  },
  {
    id: 'drv_videos',
    name: 'Vídeos',
    folderId: '1y3o6Oqm4aGgq9ahMOejcppc-ix0m_ce6',
    url: 'https://drive.google.com/drive/folders/1y3o6Oqm4aGgq9ahMOejcppc-ix0m_ce6?usp=sharing',
    createdAt: '2026-12-26T00:00:01.000Z',
  },
  {
    id: 'drv_fotos_familias',
    name: 'Fotos das famílias',
    folderId: '1-2GbnS2BuGERWtY8LYLHW4Brr90m01ut',
    url: 'https://drive.google.com/drive/folders/1-2GbnS2BuGERWtY8LYLHW4Brr90m01ut?usp=sharing',
    createdAt: '2026-12-26T00:00:02.000Z',
  },
];

export function extractGoogleDriveFolderId(rawInput: string): string | null {
  const input = (rawInput || '').trim();
  if (!input) return null;

  // 1. Direct raw ID
  if (SAFE_DRIVE_ID_RE.test(input)) {
    return input;
  }

  // 2. Folder pattern (/folders/<id>)
  const folderMatch = input.match(/\/folders\/([a-zA-Z0-9_-]{10,120})/i);
  if (folderMatch && SAFE_DRIVE_ID_RE.test(folderMatch[1])) {
    return folderMatch[1];
  }

  // 3. Query param id= (<id>)
  const queryParamMatch = input.match(/[?&]id=([a-zA-Z0-9_-]{10,120})/i);
  if (queryParamMatch && SAFE_DRIVE_ID_RE.test(queryParamMatch[1])) {
    return queryParamMatch[1];
  }

  // 4. File / item pattern (/d/<id> or /file/d/<id>)
  const fileMatch = input.match(/\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,120})/i);
  if (fileMatch && SAFE_DRIVE_ID_RE.test(fileMatch[1])) {
    return fileMatch[1];
  }

  // 5. Try URL object if protocol is present
  try {
    const candidateUrl = input.startsWith('http://') || input.startsWith('https://')
      ? input
      : `https://${input}`;
    const parsed = new URL(candidateUrl);
    const idParam = parsed.searchParams.get('id');
    if (idParam && SAFE_DRIVE_ID_RE.test(idParam)) {
      return idParam;
    }
  } catch {}

  return null;
}

export function buildDriveEmbedUrl(folderId: string, mode: 'grid' | 'list' = 'grid'): string {
  if (!SAFE_DRIVE_ID_RE.test(folderId || '')) return '';
  return `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#${mode}`;
}

export function buildDriveOpenUrl(folderId: string): string {
  if (!SAFE_DRIVE_ID_RE.test(folderId || '')) return '';
  return `https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}?usp=sharing`;
}

export function buildDirectDriveThumbUrl(fileId: string, _mediaType: 'photo' | 'video'): string {
  if (!SAFE_DRIVE_ID_RE.test(fileId || '')) return '';
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w1000`;
}

export function buildDirectDrivePhotoFullUrl(fileId: string): string {
  if (!SAFE_DRIVE_ID_RE.test(fileId || '')) return '';
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=s0`;
}

export function buildDirectDriveVideoPreviewUrl(fileId: string): string {
  if (!SAFE_DRIVE_ID_RE.test(fileId || '')) return '';
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
}

export function buildDirectDriveDownloadUrl(fileId: string): string {
  if (!SAFE_DRIVE_ID_RE.test(fileId || '')) return '';
  return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
    fileId
  )}&export=download&confirm=t`;
}

export function buildProxyDriveMediaUrl(fileId: string): string {
  if (!SAFE_DRIVE_ID_RE.test(fileId || '')) return '';
  return `/api/gallery/drive/media/${encodeURIComponent(fileId)}`;
}

const VIDEO_DOWNLOAD_CHUNK_BYTES = Math.floor(3.5 * 1024 * 1024); // 3.5 MB chunks (safely below Vercel 4.5 MB cap)

async function fetchRangeChunkWithRetry(
  proxyUrl: string,
  start: number,
  end: number,
  signal?: AbortSignal,
  maxAttempts = 3
): Promise<Response> {
  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      const res = await fetch(proxyUrl, {
        credentials: 'same-origin',
        headers: { Range: `bytes=${start}-${end}` },
        signal,
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if ((res.ok || res.status === 206) && !ct.includes('text/html')) {
        return res;
      }
      lastErr = new Error('Não foi possível carregar parte do vídeo.');
    } catch (err: any) {
      if (err?.name === 'AbortError' || signal?.aborted) throw err;
      lastErr = err;
    }
    if (attempt < maxAttempts) {
      await new Promise((r) => setTimeout(r, 250 * attempt));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Não foi possível baixar o vídeo agora.');
}

export async function fetchCompleteVideoBlob(
  proxyUrl: string,
  options: {
    signal?: AbortSignal;
    concurrency?: number;
    mimeTypeHint?: string;
    onProgress?: (percent: number, loadedBytes?: number, totalBytes?: number) => void;
  } = {}
): Promise<Blob> {
  const concurrency = Math.max(1, Math.min(6, options.concurrency ?? 4));
  let mimeType = options.mimeTypeHint || 'video/mp4';

  // Fetch chunk 0 first to discover total file size, MIME type, and handle non-Range 200 responses
  const firstRes = await fetchRangeChunkWithRetry(
    proxyUrl,
    0,
    VIDEO_DOWNLOAD_CHUNK_BYTES - 1,
    options.signal
  );

  const firstCt = (firstRes.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (firstCt && firstCt.startsWith('video/')) {
    mimeType = firstCt;
  }

  const cr = firstRes.headers.get('content-range') || '';
  const crMatch = /bytes\s+(\d+)-(\d+)\/(\d+|\*)/i.exec(cr);

  // Full 200 response or unknown total size -> read single blob or fall back sequentially
  if (firstRes.status === 200 || !crMatch || crMatch[3] === '*') {
    const firstBlob = await firstRes.blob();
    if (firstBlob.size === 0) {
      throw new Error('Vídeo vazio ou indisponível.');
    }
    if (firstRes.status === 200) {
      options.onProgress?.(100, firstBlob.size, firstBlob.size);
      return firstBlob.type && firstBlob.type !== 'application/octet-stream'
        ? firstBlob
        : new Blob([firstBlob], { type: mimeType });
    }
    // Partial response with unknown total: fetch remaining sequentially without artificial chunk cap
    const parts: Blob[] = [firstBlob];
    let offset = firstBlob.size;
    while (!options.signal?.aborted) {
      const res = await fetchRangeChunkWithRetry(
        proxyUrl,
        offset,
        offset + VIDEO_DOWNLOAD_CHUNK_BYTES - 1,
        options.signal
      );
      const blob = await res.blob();
      if (blob.size === 0) break;
      parts.push(blob);
      offset += blob.size;
      if (blob.size < VIDEO_DOWNLOAD_CHUNK_BYTES || res.status === 200) break;
    }
    options.onProgress?.(100, offset, offset);
    return new Blob(parts, { type: mimeType });
  }

  const firstEnd = Number(crMatch[2]);
  const totalBytes = Number(crMatch[3]);
  const firstBlob = await firstRes.blob();
  if (firstBlob.size === 0 || !Number.isFinite(totalBytes) || totalBytes <= 0) {
    throw new Error('Vídeo vazio ou indisponível.');
  }

  if (firstEnd + 1 >= totalBytes) {
    options.onProgress?.(100, totalBytes, totalBytes);
    return new Blob([firstBlob], { type: mimeType });
  }

  const remainingStart = firstEnd + 1;
  const remainingCount = Math.ceil((totalBytes - remainingStart) / VIDEO_DOWNLOAD_CHUNK_BYTES);
  const parts: Blob[] = new Array(remainingCount + 1);
  parts[0] = firstBlob;

  let loadedBytes = firstBlob.size;
  let lastPercent = Math.min(99, Math.round((loadedBytes / totalBytes) * 100));
  options.onProgress?.(lastPercent, loadedBytes, totalBytes);

  let nextIdx = 0;
  const runWorker = async () => {
    while (true) {
      if (options.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const idx = nextIdx++;
      if (idx >= remainingCount) return;

      const start = remainingStart + idx * VIDEO_DOWNLOAD_CHUNK_BYTES;
      const end = Math.min(start + VIDEO_DOWNLOAD_CHUNK_BYTES - 1, totalBytes - 1);
      const res = await fetchRangeChunkWithRetry(proxyUrl, start, end, options.signal);
      const chunkBlob = await res.blob();
      if (chunkBlob.size === 0) {
        throw new Error('Parte do vídeo retornou vazia.');
      }
      parts[idx + 1] = chunkBlob;
      loadedBytes += chunkBlob.size;
      const pct = Math.min(99, Math.round((loadedBytes / totalBytes) * 100));
      if (pct !== lastPercent) {
        lastPercent = pct;
      }
      options.onProgress?.(pct, Math.min(loadedBytes, totalBytes), totalBytes);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, remainingCount) }, () => runWorker())
  );

  options.onProgress?.(100, totalBytes, totalBytes);
  return new Blob(parts, { type: mimeType });
}

export function extractDriveFileIdFromRecordId(recordId: string): string | null {
  if (!recordId || !recordId.startsWith('drv_')) return null;
  const candidate = recordId.slice(4);
  return SAFE_DRIVE_ID_RE.test(candidate) ? candidate : null;
}

function cleanMediaTitle(rawName: string): string {
  const base = (rawName || '').replace(/\.[^.]+$/, '');
  return (
    base
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'PTB Mídia'
  );
}

function guessMimeType(filename: string, mediaType: 'photo' | 'video'): string {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  if (mediaType === 'video') {
    if (ext === 'mov') return 'video/quicktime';
    if (ext === 'webm') return 'video/webm';
    if (ext === 'm4v') return 'video/x-m4v';
    if (ext === '3gp') return 'video/3gpp';
    return 'video/mp4';
  }
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  return 'image/jpeg';
}

function sanitizeFolders(raw: unknown): GalleryDriveFolder[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: GalleryDriveFolder[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rawId = String(
      (item as any).folderId || extractGoogleDriveFolderId(String((item as any).url || '')) || ''
    );
    if (!SAFE_DRIVE_ID_RE.test(rawId) || seen.has(rawId)) continue;
    seen.add(rawId);
    out.push({
      id: String((item as any).id || `drv_${rawId.slice(0, 12)}`),
      name: String((item as any).name || 'Pasta PTB Mídia').trim().slice(0, 80) || 'Pasta PTB Mídia',
      folderId: rawId,
      url: buildDriveOpenUrl(rawId),
      createdAt: String((item as any).createdAt || new Date().toISOString()),
    });
  }
  return out;
}

function mergeStaticAndServerFolders(serverFolders: GalleryDriveFolder[]): GalleryDriveFolder[] {
  const seen = new Set<string>();
  const merged: GalleryDriveFolder[] = [];
  for (const f of [...STATIC_GALLERY_DRIVE_FOLDERS, ...serverFolders]) {
    if (!SAFE_DRIVE_ID_RE.test(f.folderId) || seen.has(f.folderId)) continue;
    seen.add(f.folderId);
    merged.push(f);
  }
  return merged;
}

export async function loadGalleryDriveFolders(): Promise<GalleryDriveFolder[]> {
  try {
    const res = await fetch('/api/db/settings/gallery_drive_folders', {
      credentials: 'same-origin',
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !ct.includes('application/json')) {
      return mergeStaticAndServerFolders([]);
    }
    const data = await res.json();
    const list = sanitizeFolders(data?.item?.folders);
    return mergeStaticAndServerFolders(list);
  } catch {
    return mergeStaticAndServerFolders([]);
  }
}

export async function saveGalleryDriveFolders(
  folders: GalleryDriveFolder[]
): Promise<GalleryDriveFolder[]> {
  const clean = sanitizeFolders(folders);
  const res = await fetch('/api/db/settings/gallery_drive_folders?merge=false', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: 'gallery_drive_folders',
      folders: clean,
      updatedAt: new Date().toISOString(),
    }),
  });
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!res.ok || !ct.includes('application/json')) {
    throw new Error('Não foi possível salvar as pastas do Google Drive no servidor.');
  }
  return mergeStaticAndServerFolders(clean);
}

// ==========================================
// MULTI-ALBUM PUBLIC GALLERY SUPPORT
// ==========================================
export interface PublicGalleryAlbum {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  responsible?: string;
  ownerUid?: string | null;
  createdByUid?: string | null;
  eventDate?: string; // ISO YYYY-MM-DD
  themeColor?: 'default' | 'soft-yellow' | 'ano-novo-2027';
  isDefault?: boolean;
  isStudioAlbum?: boolean;
  status?: AlbumStatus;
  studio?: AlbumStudioConfig;
  createdAt: string;
  driveFolders: GalleryDriveFolder[];
}

export const DEFAULT_ALBUM_SLUG = 'fire-midia';
export const CULTO_FAMILIA_ALBUM_SLUG = 'culto-da-familia-27-12';
export const FELIZ_2027_ALBUM_SLUG = 'feliz-2027';

export const STATIC_PUBLIC_GALLERY_ALBUMS: PublicGalleryAlbum[] = [
  {
    id: DEFAULT_ALBUM_SLUG,
    slug: DEFAULT_ALBUM_SLUG,
    title: 'PTB MÍDIA - ÁLBUM DE FOTOS',
    subtitle: 'Fotos Oficiais do Ministério de Mídia do Petrópolis B',
    eventDate: '2026-12-26',
    isDefault: true,
    createdAt: '2026-12-26T00:00:00.000Z',
    driveFolders: STATIC_GALLERY_DRIVE_FOLDERS,
  },
  {
    id: CULTO_FAMILIA_ALBUM_SLUG,
    slug: CULTO_FAMILIA_ALBUM_SLUG,
    title: 'CULTO DA FAMÍLIA 27/12',
    subtitle: 'Fotos e vídeos oficiais do Culto da Família · 27/12',
    responsible: 'Kamily Uchôa',
    eventDate: '2026-12-27',
    themeColor: 'soft-yellow',
    createdAt: '2026-12-27T22:42:00.000Z',
    driveFolders: [
      {
        id: 'drv_cf_fotos_gerais',
        name: 'FOTOS GERAIS',
        folderId: '1zwfSyqvYPWqkBmfLMMgcp78yFFBJi3mw',
        url: 'https://drive.google.com/drive/folders/1zwfSyqvYPWqkBmfLMMgcp78yFFBJi3mw?usp=sharing',
        createdAt: '2026-12-27T23:10:00.000Z',
      },
      {
        id: 'drv_cf_painel_fotos',
        name: 'PAINEL DE FOTOS',
        folderId: '1MO8_AwAoT_sOZOtYkDUA84SYwo9GweQ4',
        url: 'https://drive.google.com/drive/folders/1MO8_AwAoT_sOZOtYkDUA84SYwo9GweQ4?usp=sharing',
        createdAt: '2026-12-27T23:10:01.000Z',
      },
      {
        id: 'drv_cf_videos',
        name: 'VIDEOS',
        folderId: '1nVeBfz7XOQul09hGkgciw6zrmVIOhiUb',
        url: 'https://drive.google.com/drive/folders/1nVeBfz7XOQul09hGkgciw6zrmVIOhiUb?usp=sharing',
        createdAt: '2026-12-27T23:10:02.000Z',
      },
    ],
  },
  {
    id: FELIZ_2027_ALBUM_SLUG,
    slug: FELIZ_2027_ALBUM_SLUG,
    title: 'Feliz 2027 · Culto da Virada',
    subtitle: 'Fotos e vídeos oficiais · 31/12',
    responsible: 'Francirema',
    eventDate: '2026-12-31',
    themeColor: 'ano-novo-2027',
    createdAt: '2026-12-31T23:59:00.000Z',
    driveFolders: [
      {
        id: 'drv_v27_fotos_1',
        name: 'FOTOS',
        folderId: '105cfue6HrxymslXPNimGfxjFV14tz-3f',
        url: 'https://drive.google.com/drive/folders/105cfue6HrxymslXPNimGfxjFV14tz-3f?usp=sharing',
        createdAt: '2027-01-01T00:00:00.000Z',
      },
      {
        id: 'drv_v27_videos',
        name: 'VIDEOS',
        folderId: '1_yLJAXDyeOxy_FyaFdToKHS9274H5M2y',
        url: 'https://drive.google.com/drive/folders/1_yLJAXDyeOxy_FyaFdToKHS9274H5M2y?usp=sharing',
        createdAt: '2027-01-01T00:00:01.000Z',
      },
    ],
  },
];

export function slugifyAlbumTitle(title: string): string {
  const base = (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || `album-${Date.now().toString(36)}`;
}

export function buildAlbumsHubPublicPath(): string {
  return '/?galeria=1';
}

export function buildAlbumPublicPath(slug: string, isStudioAlbum?: boolean): string {
  if (!slug) return buildAlbumsHubPublicPath();
  if (isStudioAlbum) {
    return `/album/${encodeURIComponent(slug)}`;
  }
  return `/?galeria=1&album=${encodeURIComponent(slug)}`;
}

export function buildStudioAlbumPublicPath(slug: string): string {
  if (!slug) return buildAlbumsHubPublicPath();
  return `/album/${encodeURIComponent(slug)}`;
}

export function resolveAlbumEventDate(album: PublicGalleryAlbum): string {
  if (album.eventDate && /^\d{4}-\d{2}-\d{2}$/.test(album.eventDate)) {
    return album.eventDate;
  }
  const titleMatch = album.title.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (titleMatch) {
    const day = Number(titleMatch[1]);
    const month = Number(titleMatch[2]);
    let year = titleMatch[3]
      ? Number(titleMatch[3].length === 2 ? `20${titleMatch[3]}` : titleMatch[3])
      : new Date(album.createdAt || Date.now()).getFullYear();
    if (!Number.isFinite(year) || year < 2020) year = 2026;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  const created = String(album.createdAt || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(created)) return created;
  return '2026-12-27';
}

export function formatAlbumDatePtBr(isoDate: string): string {
  const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function sanitizeStudioPayload(raw: unknown): AlbumStudioConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as any;
  const base = cloneTemplateStudio(r.templateId);
  const validFonts: AlbumFontFamily[] = ['Poppins', 'Lora', 'Work Sans', 'Caladea'];
  const fontFamily: AlbumFontFamily = validFonts.includes(r.fontFamily)
    ? r.fontFamily
    : base.fontFamily;
  const validTemplates: AlbumTemplateId[] = [
    'claro',
    'escuro',
    'ano-novo-2027',
    'jovens',
    'ceia',
    'congresso',
  ];
  const templateId: AlbumTemplateId = validTemplates.includes(r.templateId)
    ? r.templateId
    : base.templateId;

  const sanitizeColor = (c: any, fallback: { mode: 'solid' | 'gradient'; primary: string; secondary?: string }) => {
    if (!c || typeof c !== 'object') return { ...fallback };
    return {
      mode: c.mode === 'gradient' ? ('gradient' as const) : ('solid' as const),
      primary: normalizeHexColor(c.primary, fallback.primary),
      secondary: normalizeHexColor(c.secondary || c.primary, fallback.secondary || fallback.primary),
    };
  };

  const coverImages = Array.isArray(r.coverImages)
    ? r.coverImages
        .filter(
          (img: unknown) =>
            typeof img === 'string' &&
            (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(img) ||
              /^https:\/\/[a-z0-9.-]+/i.test(img)) &&
            img.length <= 600_000
        )
        .slice(0, 4)
    : [];

  const primaryButtonRaw = String(r.primaryButtonLabel || base.primaryButtonLabel).trim().slice(0, 60);
  const primaryButtonLabel =
    primaryButtonRaw && !containsForbiddenCode(primaryButtonRaw)
      ? primaryButtonRaw
      : base.primaryButtonLabel;

  const extraTexts = Array.isArray(r.extraTexts)
    ? r.extraTexts
        .filter((t: unknown) => typeof t === 'string' && t.trim().length > 0 && !containsForbiddenCode(t))
        .map((t: string) => t.trim().slice(0, 220))
        .slice(0, 4)
    : [];

  return {
    templateId,
    fontFamily,
    background: sanitizeColor(r.background, base.background),
    buttonColor: sanitizeColor(r.buttonColor, base.buttonColor),
    textColor: sanitizeColor(r.textColor, base.textColor),
    coverImages,
    primaryButtonLabel,
    extraTexts,
    extraButtons: sanitizeStudioExtraButtons(r.extraButtons),
  };
}

function sanitizeAlbums(raw: unknown): PublicGalleryAlbum[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: PublicGalleryAlbum[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rawSlug = String((item as any).slug || (item as any).id || '')
      .trim()
      .toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(rawSlug) || seen.has(rawSlug)) continue;
    const title = String((item as any).title || '').trim().slice(0, 120);
    if (!title) continue;
    seen.add(rawSlug);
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
    const studio = sanitizeStudioPayload((item as any).studio);
    const rawStatus = (item as any).status;
    const status: AlbumStatus | undefined =
      rawStatus === 'draft' ||
      rawStatus === 'published' ||
      rawStatus === 'paused' ||
      rawStatus === 'admin_disabled' ||
      rawStatus === 'admin_canceled'
        ? rawStatus
        : undefined;
    const isStudioAlbum = Boolean((item as any).isStudioAlbum || studio);
    out.push({
      id: rawSlug,
      slug: rawSlug,
      title,
      subtitle: String((item as any).subtitle ?? '').trim().slice(0, 220),
      ...(responsible !== undefined ? { responsible } : {}),
      ...(rawOwnerUid !== undefined ? { ownerUid: rawOwnerUid } : {}),
      ...(rawCreatedByUid !== undefined ? { createdByUid: rawCreatedByUid } : {}),
      ...(eventDate ? { eventDate } : {}),
      ...(themeColor ? { themeColor } : {}),
      ...(Boolean((item as any).isDefault) ? { isDefault: true } : {}),
      ...(isStudioAlbum ? { isStudioAlbum: true } : {}),
      ...(status ? { status } : {}),
      ...(studio ? { studio } : {}),
      createdAt: String((item as any).createdAt || new Date().toISOString()),
      driveFolders: sanitizeFolders((item as any).driveFolders),
    });
  }
  return out;
}

function mergeStaticAndServerAlbums(serverAlbums: PublicGalleryAlbum[]): PublicGalleryAlbum[] {
  const bySlug = new Map<string, PublicGalleryAlbum>();

  // Always start with static albums so none are ever lost
  for (const st of STATIC_PUBLIC_GALLERY_ALBUMS) {
    bySlug.set(st.slug, {
      ...st,
      driveFolders: [...st.driveFolders],
    });
  }

  for (const srv of serverAlbums) {
    const existing = bySlug.get(srv.slug);
    if (existing) {
      // Preserve static folders on built-in albums while appending any extra saved folders
      const seenFolders = new Set<string>();
      const mergedFolders: GalleryDriveFolder[] = [];
      const baseList =
        existing.isDefault ||
        existing.slug === CULTO_FAMILIA_ALBUM_SLUG ||
        existing.slug === FELIZ_2027_ALBUM_SLUG
          ? [...existing.driveFolders, ...srv.driveFolders]
          : [...srv.driveFolders];
      for (const f of baseList) {
        if (!SAFE_DRIVE_ID_RE.test(f.folderId) || seenFolders.has(f.folderId)) continue;
        if (
          existing.slug === FELIZ_2027_ALBUM_SLUG &&
          f.folderId === '1mAjSEiZ-QT_69F_Fb7ORLhdFSvQyoCW5'
        ) {
          continue;
        }
        seenFolders.add(f.folderId);
        mergedFolders.push(f);
      }
      const normalizedServerTitle =
        srv.slug === DEFAULT_ALBUM_SLUG &&
        srv.title?.trim().toUpperCase() === 'FIRE MIDIA - ÁLBUM DE FOTOS'
          ? 'PTB MÍDIA - ÁLBUM DE FOTOS'
          : srv.title;
      bySlug.set(srv.slug, {
        ...existing,
        title: normalizedServerTitle || existing.title,
        subtitle: typeof srv.subtitle === 'string' ? srv.subtitle : existing.subtitle,
        responsible:
          srv.responsible !== undefined ? srv.responsible : existing.responsible,
        ownerUid: srv.ownerUid !== undefined ? srv.ownerUid : existing.ownerUid,
        createdByUid:
          srv.createdByUid !== undefined ? srv.createdByUid : existing.createdByUid,
        eventDate: srv.eventDate || existing.eventDate,
        themeColor: srv.themeColor || existing.themeColor,
        driveFolders: mergedFolders,
      });
    } else {
      bySlug.set(srv.slug, srv);
    }
  }

  return Array.from(bySlug.values());
}

const ALBUMS_CACHE_KEY = 'ptb_public_gallery_albums_v1';
const ALBUMS_BROADCAST_CHANNEL = 'ptb_public_gallery_albums_sync';

function writeAlbumsCache(albums: PublicGalleryAlbum[], updatedAt: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      ALBUMS_CACHE_KEY,
      JSON.stringify({ albums, updatedAt })
    );
  } catch {}
}

function readAlbumsCache(): { albums: PublicGalleryAlbum[]; updatedAt: string } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ALBUMS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const list = sanitizeAlbums(parsed?.albums);
    if (list.length === 0) return null;
    return {
      albums: mergeStaticAndServerAlbums(list),
      updatedAt: String(parsed?.updatedAt || ''),
    };
  } catch {
    return null;
  }
}

function broadcastAlbumsUpdate(albums: PublicGalleryAlbum[], updatedAt: string): void {
  if (typeof window === 'undefined') return;
  try {
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(ALBUMS_BROADCAST_CHANNEL);
      ch.postMessage({ albums, updatedAt });
      ch.close();
    }
  } catch {}
}

export function getCachedPublicGalleryAlbums(): PublicGalleryAlbum[] {
  return readAlbumsCache()?.albums || mergeStaticAndServerAlbums([]);
}

export async function loadPublicGalleryAlbums(): Promise<PublicGalleryAlbum[]> {
  const [serverRes, firestoreRes] = await Promise.allSettled([
    (async () => {
      const res = await fetch(`/api/gallery/albums?t=${Date.now()}`, {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !ct.includes('application/json')) return null;
      const data = await res.json();
      const list = sanitizeAlbums(data?.albums);
      if (list.length === 0) return null;
      return {
        albums: list,
        updatedAt: String(data?.updatedAt || ''),
      };
    })(),
    (async () => {
      const { doc, getDoc, collection, getDocs, query, where } = await import('firebase/firestore');
      const { db } = await import('../services/firebase.js');
      const [legacySnap, studioSnap] = await Promise.all([
        getDoc(doc(db, 'settings', 'public_gallery_albums')).catch(() => null),
        getDocs(query(collection(db, 'studio_albums'), where('status', '==', 'published'))).catch(() => null),
      ]);
      const legacyData = legacySnap && legacySnap.exists() ? (legacySnap.data() as any) : null;
      const legacyList = sanitizeAlbums(legacyData?.albums).filter((a) => !a.isStudioAlbum);
      const studioList: PublicGalleryAlbum[] = studioSnap
        ? sanitizeAlbums(
            studioSnap.docs.map((d) => {
              const s = d.data() as any;
              return {
                id: s.slug || d.id,
                slug: s.slug || d.id,
                title: s.title,
                subtitle: s.description || '',
                responsible: s.ownerName || 'PTB Mídia',
                ownerUid: s.ownerUid || null,
                createdByUid: s.ownerUid || null,
                eventDate: s.eventDate,
                isStudioAlbum: true,
                status: s.status || 'published',
                studio: s.studio,
                createdAt: s.createdAt,
                driveFolders: s.driveFolders || [],
              };
            })
          )
        : [];
      const combined = [...legacyList, ...studioList];
      if (combined.length === 0) return null;
      const maxStudioUpdated = studioSnap
        ? studioSnap.docs.reduce((max, d) => {
            const u = String((d.data() as any)?.updatedAt || '');
            return u > max ? u : max;
          }, '')
        : '';
      const legacyUpdated = String(legacyData?.updatedAt || '');
      const updatedAt = maxStudioUpdated > legacyUpdated ? maxStudioUpdated : legacyUpdated;
      return { albums: combined, updatedAt };
    })(),
  ]);

  const srv = serverRes.status === 'fulfilled' ? serverRes.value : null;
  const fb = firestoreRes.status === 'fulfilled' ? firestoreRes.value : null;
  const cached = readAlbumsCache();

  // Prefer Express server response directly when available because it atomically excludes paused/disabled studio albums
  if (srv) {
    const merged = mergeStaticAndServerAlbums(srv.albums);
    writeAlbumsCache(merged, srv.updatedAt);
    return merged;
  }

  if (fb) {
    const merged = mergeStaticAndServerAlbums(fb.albums);
    writeAlbumsCache(merged, fb.updatedAt);
    return merged;
  }

  if (cached) {
    const merged = mergeStaticAndServerAlbums(cached.albums);
    return merged;
  }

  return mergeStaticAndServerAlbums([]);
}

export function subscribePublicGalleryAlbums(
  onUpdate: (albums: PublicGalleryAlbum[]) => void
): () => void {
  let active = true;
  let unsubscribeFirestore: (() => void) | null = null;
  let unsubscribeStudio: (() => void) | null = null;
  let channel: BroadcastChannel | null = null;

  (async () => {
    try {
      const { doc, onSnapshot, collection, query, where } = await import('firebase/firestore');
      const { db } = await import('../services/firebase.js');
      if (!active) return;
      unsubscribeFirestore = onSnapshot(
        doc(db, 'settings', 'public_gallery_albums'),
        () => {
          if (!active) return;
          void loadPublicGalleryAlbums().then((fresh) => {
            if (active) onUpdate(fresh);
          });
        },
        () => {}
      );
      unsubscribeStudio = onSnapshot(
        query(collection(db, 'studio_albums'), where('status', '==', 'published')),
        () => {
          if (!active) return;
          void loadPublicGalleryAlbums().then((fresh) => {
            if (active) onUpdate(fresh);
          });
        },
        () => {}
      );
    } catch {}
  })();

  if (typeof window !== 'undefined') {
    try {
      if ('BroadcastChannel' in window) {
        channel = new BroadcastChannel(ALBUMS_BROADCAST_CHANNEL);
        channel.onmessage = (event) => {
          if (!active) return;
          const list = sanitizeAlbums(event.data?.albums);
          if (list.length === 0) return;
          const merged = mergeStaticAndServerAlbums(list);
          writeAlbumsCache(merged, String(event.data?.updatedAt || ''));
          onUpdate(merged);
        };
      }
    } catch {}

    const handleStorage = (e: StorageEvent) => {
      if (!active || e.key !== ALBUMS_CACHE_KEY || !e.newValue) return;
      const cached = readAlbumsCache();
      if (cached) onUpdate(cached.albums);
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      active = false;
      unsubscribeFirestore?.();
      unsubscribeStudio?.();
      try {
        channel?.close();
      } catch {}
      window.removeEventListener('storage', handleStorage);
    };
  }

  return () => {
    active = false;
    unsubscribeFirestore?.();
    unsubscribeStudio?.();
  };
}

export async function savePublicGalleryAlbums(
  albums: PublicGalleryAlbum[]
): Promise<PublicGalleryAlbum[]> {
  const clean = mergeStaticAndServerAlbums(sanitizeAlbums(albums));
  const updatedAt = new Date().toISOString();
  writeAlbumsCache(clean, updatedAt);
  broadcastAlbumsUpdate(clean, updatedAt);

  let savedServer = false;
  let savedFirestore = false;
  let serverError = '';

  const [srvResult, fbResult] = await Promise.allSettled([
    (async () => {
      const res = await fetch('/api/gallery/albums', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ albums: clean, updatedAt }),
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && ct.includes('application/json')) {
        savedServer = true;
      } else if (ct.includes('application/json')) {
        const errData = await res.json().catch(() => ({}));
        serverError = String(errData?.error || '');
      }
    })(),
    (async () => {
      const { doc, setDoc } = await import('firebase/firestore');
      const { db } = await import('../services/firebase.js');
      await setDoc(
        doc(db, 'settings', 'public_gallery_albums'),
        {
          id: 'public_gallery_albums',
          albums: clean,
          updatedAt,
        },
        { merge: false }
      );
      savedFirestore = true;
    })(),
  ]);

  void srvResult;
  void fbResult;

  if (!savedServer && !savedFirestore) {
    throw new Error(
      serverError || 'Não foi possível salvar os álbuns. Verifique sua permissão e conexão.'
    );
  }

  return clean;
}

export interface DriveFolderMediaItem {
  id: string;
  fileId: string;
  title: string;
  filename: string;
  mediaType: 'photo' | 'video';
  mimeType: string;
  width?: number;
  height?: number;
  durationSec?: number;
  fileSize?: number;
  thumbnailUrl: string;
  mediaUrl: string;
  downloadUrl: string;
  folderName?: string;
}

export interface DriveFolderMediaResponse {
  folderId: string;
  items: DriveFolderMediaItem[];
  count: number;
  source: 'api' | 'manifest';
}

interface StaticManifest {
  generatedAt?: string;
  folders?: Record<string, { f: string; n: string; t: 'p' | 'v' }[]>;
}

let cachedManifestPromise: Promise<StaticManifest | null> | null = null;
let serverApiUnavailable = false;

function loadStaticManifest(): Promise<StaticManifest | null> {
  if (!cachedManifestPromise) {
    cachedManifestPromise = fetch('/gallery-drive-manifest.json', {
      cache: 'default',
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('json')) return null;
        return (await res.json()) as StaticManifest;
      })
      .catch(() => null);
  }
  return cachedManifestPromise;
}

// Optimized Full HD 1080p H.264 (+faststart) copies of the 4 Feliz 2027 iPhone 4K60 HEVC .MOV videos
// so they play instantaneously and smoothly inside the site on every Android and iPhone (both streaming & download).
const OPTIMIZED_VIRADA_VIDEO_URLS: Record<string, { url: string; filename: string }> = {
  '1xp_WSHhQdUa237rN0kzHCSKIPPAdLe2K': {
    url: '/videos/virada-2027/1xp_WSHhQdUa237rN0kzHCSKIPPAdLe2K.mp4',
    filename: 'IMG_9498.mp4',
  },
  '1f4XbziHQIxWP3ThB-5lELCMFACMgOqG-': {
    url: '/videos/virada-2027/1f4XbziHQIxWP3ThB-5lELCMFACMgOqG-.mp4',
    filename: 'IMG_9501.mp4',
  },
  '14rMtm6dghIWcnjplqye1W1KaDA10m0Ue': {
    url: '/videos/virada-2027/14rMtm6dghIWcnjplqye1W1KaDA10m0Ue.mp4',
    filename: 'IMG_9507.mp4',
  },
  '1H7WCcnB7V5EV5GQVLl1cvR7EIZDZEif1': {
    url: '/videos/virada-2027/1H7WCcnB7V5EV5GQVLl1cvR7EIZDZEif1.mp4',
    filename: 'IMG_9545.mp4',
  },
};

function mapManifestEntries(
  entries: { f: string; n: string; t: 'p' | 'v' }[]
): DriveFolderMediaItem[] {
  const out: DriveFolderMediaItem[] = [];
  for (const e of entries) {
    if (!e || !SAFE_DRIVE_ID_RE.test(e.f)) continue;
    const isVid = e.t === 'v';
    const optVid = isVid ? OPTIMIZED_VIRADA_VIDEO_URLS[e.f] : undefined;
    const mediaType: 'photo' | 'video' = isVid ? 'video' : 'photo';
    const filename = optVid
      ? optVid.filename
      : String(e.n || `${isVid ? 'video' : 'foto'}.${isVid ? 'mp4' : 'jpg'}`);
    out.push({
      id: `drv_${e.f}`,
      fileId: e.f,
      title: cleanMediaTitle(filename),
      filename,
      mediaType,
      mimeType: optVid ? 'video/mp4' : guessMimeType(filename, mediaType),
      // - Crisp w1000 thumbnails for fast high-DPI grids
      // - Full original =s0 for photos in lightbox & download
      // - Same-origin /api/gallery/drive/media proxy for videos (prevents Google Sec-Fetch-Site 403 on real browsers)
      thumbnailUrl: buildDirectDriveThumbUrl(e.f, mediaType),
      mediaUrl: optVid
        ? optVid.url
        : isVid
        ? buildProxyDriveMediaUrl(e.f)
        : buildDirectDrivePhotoFullUrl(e.f),
      downloadUrl: optVid
        ? optVid.url
        : isVid
        ? buildProxyDriveMediaUrl(e.f)
        : buildDirectDriveDownloadUrl(e.f),
    });
  }
  return out;
}

export async function fetchDriveFolderMedia(
  folderId: string,
  options: { forceRefresh?: boolean } = {}
): Promise<DriveFolderMediaResponse> {
  if (!SAFE_DRIVE_ID_RE.test(folderId || '')) {
    throw new Error('ID da pasta inválido.');
  }

  // 1. On static hosting (e.g. Vercel mpetb.vercel.app), load static manifest directly (instant!)
  if (!options.forceRefresh) {
    const manifest = await loadStaticManifest();
    const manifestEntries = manifest?.folders?.[folderId];
    if (Array.isArray(manifestEntries) && manifestEntries.length > 0) {
      const items = mapManifestEntries(manifestEntries);
      return {
        folderId,
        items,
        count: items.length,
        source: 'manifest',
      };
    }
  }

  // 2. When Express backend is available (AI Studio / Node server), use live Drive API proxy
  if (!serverApiUnavailable || options.forceRefresh) {
    try {
      const qs = options.forceRefresh ? '?refresh=1' : '';
      const res = await fetch(
        `/api/gallery/drive/list/${encodeURIComponent(folderId)}${qs}`,
        { credentials: 'same-origin' }
      );
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        // Running on static host (Vercel) without Express API routes
        serverApiUnavailable = true;
      } else {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data?.error || 'Não foi possível carregar os arquivos desta pasta.'
          );
        }
        const rawItems: any[] = Array.isArray(data?.items) ? data.items : [];
        const normalized: DriveFolderMediaItem[] = rawItems.map((item) => {
          const fileId = String(item.fileId || extractDriveFileIdFromRecordId(item.id) || '');
          const isVid = item.mediaType === 'video';
          const optVid = isVid ? OPTIMIZED_VIRADA_VIDEO_URLS[fileId] : undefined;
          const mediaType: 'photo' | 'video' = isVid ? 'video' : 'photo';
          return {
            id: String(item.id || `drv_${fileId}`),
            fileId,
            title: String(item.title || 'PTB Mídia'),
            filename: optVid
              ? optVid.filename
              : String(item.filename || `${fileId}.${isVid ? 'mp4' : 'jpg'}`),
            mediaType,
            mimeType: optVid
              ? 'video/mp4'
              : String(item.mimeType || guessMimeType(item.filename || '', mediaType)),
            width: item.width,
            height: item.height,
            durationSec: item.durationSec,
            fileSize: item.fileSize,
            // Use fast direct CDN URLs (=s0 JPEG, auto-converts HEIC) for photos and same-origin URLs for videos
            thumbnailUrl: fileId ? buildDirectDriveThumbUrl(fileId, mediaType) : item.thumbnailUrl,
            mediaUrl: optVid
              ? optVid.url
              : isVid && fileId
              ? buildProxyDriveMediaUrl(fileId)
              : !isVid && fileId
              ? buildDirectDrivePhotoFullUrl(fileId)
              : item.mediaUrl,
            downloadUrl: optVid
              ? optVid.url
              : fileId
              ? isVid
                ? buildProxyDriveMediaUrl(fileId)
                : buildDirectDriveDownloadUrl(fileId)
              : item.downloadUrl,
            folderName: item.folderName,
          };
        });
        return {
          folderId: String(data?.folderId || folderId),
          items: normalized,
          count: normalized.length,
          source: 'api',
        };
      }
    } catch (err: any) {
      if (String(err?.message || '').includes('privada')) {
        throw err;
      }
      // Do not mark serverApiUnavailable permanently on transient network/API errors
    }
  }

  // 3. Fallback to static manifest even after forceRefresh fails on static host
  const manifest = await loadStaticManifest();
  const manifestEntries = manifest?.folders?.[folderId];
  if (Array.isArray(manifestEntries) && manifestEntries.length > 0) {
    const items = mapManifestEntries(manifestEntries);
    return {
      folderId,
      items,
      count: items.length,
      source: 'manifest',
    };
  }

  throw new Error('Não foi possível carregar os arquivos desta pasta.');
}
