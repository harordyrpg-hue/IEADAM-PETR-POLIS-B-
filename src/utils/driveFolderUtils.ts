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

const VIDEO_DOWNLOAD_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB chunks (safely below Vercel 4.5 MB cap)

export async function fetchCompleteVideoBlob(
  proxyUrl: string,
  options: { signal?: AbortSignal; onProgress?: (percent: number) => void } = {}
): Promise<Blob> {
  const chunks: Uint8Array[] = [];
  let start = 0;
  let total = Infinity;
  let mimeType = 'video/mp4';

  for (let i = 0; i < 120; i++) {
    const end =
      total !== Infinity
        ? Math.min(start + VIDEO_DOWNLOAD_CHUNK_BYTES - 1, total - 1)
        : start + VIDEO_DOWNLOAD_CHUNK_BYTES - 1;

    const res = await fetch(proxyUrl, {
      credentials: 'same-origin',
      headers: { Range: `bytes=${start}-${end}` },
      signal: options.signal,
    });

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if ((!res.ok && res.status !== 206) || ct.includes('text/html')) {
      throw new Error('Não foi possível baixar o vídeo agora.');
    }

    if (i === 0 && ct.startsWith('video/')) {
      mimeType = ct.split(';')[0];
    }

    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength === 0) break;
    chunks.push(buf);

    const cr = res.headers.get('content-range') || '';
    const crMatch = /bytes\s+(\d+)-(\d+)\/(\d+|\*)/i.exec(cr);
    if (crMatch) {
      const rangeEnd = Number(crMatch[2]);
      const parsedTotal = crMatch[3] === '*' ? Infinity : Number(crMatch[3]);
      if (Number.isFinite(parsedTotal)) total = parsedTotal;
      start = rangeEnd + 1;
      if (total !== Infinity) {
        options.onProgress?.(Math.min(99, Math.round((start / total) * 100)));
        if (start >= total) break;
      }
    } else {
      // Server returned full 200 response
      break;
    }

    if (res.status === 200) break;
  }

  if (chunks.length === 0) {
    throw new Error('Vídeo vazio ou indisponível.');
  }
  options.onProgress?.(100);
  return new Blob(chunks as BlobPart[], { type: mimeType });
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
  themeColor?: 'default' | 'soft-yellow';
  isDefault?: boolean;
  createdAt: string;
  driveFolders: GalleryDriveFolder[];
}

export const DEFAULT_ALBUM_SLUG = 'fire-midia';
export const CULTO_FAMILIA_ALBUM_SLUG = 'culto-da-familia-27-12';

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

export function buildAlbumPublicPath(slug: string): string {
  if (!slug) return buildAlbumsHubPublicPath();
  return `/?galeria=1&album=${encodeURIComponent(slug)}`;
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
      rawTheme === 'soft-yellow'
        ? ('soft-yellow' as const)
        : rawTheme === 'default'
        ? ('default' as const)
        : undefined;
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
        existing.isDefault || existing.slug === CULTO_FAMILIA_ALBUM_SLUG
          ? [...existing.driveFolders, ...srv.driveFolders]
          : [...srv.driveFolders];
      for (const f of baseList) {
        if (!SAFE_DRIVE_ID_RE.test(f.folderId) || seenFolders.has(f.folderId)) continue;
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
      const { doc, getDoc } = await import('firebase/firestore');
      const { db } = await import('../services/firebase.js');
      const snap = await getDoc(doc(db, 'settings', 'public_gallery_albums'));
      if (!snap.exists()) return null;
      const fbData = snap.data() as any;
      const list = sanitizeAlbums(fbData?.albums);
      if (list.length === 0) return null;
      return {
        albums: list,
        updatedAt: String(fbData?.updatedAt || ''),
      };
    })(),
  ]);

  const srv = serverRes.status === 'fulfilled' ? serverRes.value : null;
  const fb = firestoreRes.status === 'fulfilled' ? firestoreRes.value : null;
  const cached = readAlbumsCache();

  const candidates: Array<{ albums: PublicGalleryAlbum[]; updatedAt: string; priority: number }> = [];
  if (fb) candidates.push({ ...fb, priority: 3 });
  if (srv) candidates.push({ ...srv, priority: 2 });
  if (cached) candidates.push({ ...cached, priority: 1 });

  candidates.sort((a, b) => {
    const cmp = b.updatedAt.localeCompare(a.updatedAt);
    if (cmp !== 0) return cmp;
    return b.priority - a.priority;
  });

  const winner = candidates[0];
  if (winner) {
    const merged = mergeStaticAndServerAlbums(winner.albums);
    writeAlbumsCache(merged, winner.updatedAt);
    return merged;
  }

  return mergeStaticAndServerAlbums([]);
}

export function subscribePublicGalleryAlbums(
  onUpdate: (albums: PublicGalleryAlbum[]) => void
): () => void {
  let active = true;
  let unsubscribeFirestore: (() => void) | null = null;
  let channel: BroadcastChannel | null = null;

  (async () => {
    try {
      const { doc, onSnapshot } = await import('firebase/firestore');
      const { db } = await import('../services/firebase.js');
      if (!active) return;
      unsubscribeFirestore = onSnapshot(
        doc(db, 'settings', 'public_gallery_albums'),
        (snap) => {
          if (!active || !snap.exists()) return;
          const fbData = snap.data() as any;
          const list = sanitizeAlbums(fbData?.albums);
          if (list.length === 0) return;
          const merged = mergeStaticAndServerAlbums(list);
          writeAlbumsCache(merged, String(fbData?.updatedAt || ''));
          onUpdate(merged);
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
      try {
        channel?.close();
      } catch {}
      window.removeEventListener('storage', handleStorage);
    };
  }

  return () => {
    active = false;
    unsubscribeFirestore?.();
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

function mapManifestEntries(
  entries: { f: string; n: string; t: 'p' | 'v' }[]
): DriveFolderMediaItem[] {
  const out: DriveFolderMediaItem[] = [];
  for (const e of entries) {
    if (!e || !SAFE_DRIVE_ID_RE.test(e.f)) continue;
    const isVid = e.t === 'v';
    const mediaType: 'photo' | 'video' = isVid ? 'video' : 'photo';
    const filename = String(e.n || `${isVid ? 'video' : 'foto'}.${isVid ? 'mp4' : 'jpg'}`);
    out.push({
      id: `drv_${e.f}`,
      fileId: e.f,
      title: cleanMediaTitle(filename),
      filename,
      mediaType,
      mimeType: guessMimeType(filename, mediaType),
      // - Crisp w1000 thumbnails for fast high-DPI grids
      // - Full original =s0 for photos in lightbox & download
      // - Same-origin /api/gallery/drive/media proxy for videos (prevents Google Sec-Fetch-Site 403 on real browsers)
      thumbnailUrl: buildDirectDriveThumbUrl(e.f, mediaType),
      mediaUrl: isVid
        ? buildProxyDriveMediaUrl(e.f)
        : buildDirectDrivePhotoFullUrl(e.f),
      downloadUrl: isVid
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
          const mediaType: 'photo' | 'video' = isVid ? 'video' : 'photo';
          return {
            id: String(item.id || `drv_${fileId}`),
            fileId,
            title: String(item.title || 'PTB Mídia'),
            filename: String(item.filename || `${fileId}.${isVid ? 'mp4' : 'jpg'}`),
            mediaType,
            mimeType: String(item.mimeType || guessMimeType(item.filename || '', mediaType)),
            width: item.width,
            height: item.height,
            durationSec: item.durationSec,
            fileSize: item.fileSize,
            // Use fast direct CDN URLs for photos/thumbnails and same-origin proxy for videos
            thumbnailUrl: fileId ? buildDirectDriveThumbUrl(fileId, mediaType) : item.thumbnailUrl,
            mediaUrl: isVid && fileId ? buildProxyDriveMediaUrl(fileId) : item.mediaUrl,
            downloadUrl: fileId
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
