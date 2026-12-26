export interface GalleryDriveFolder {
  id: string;
  name: string;
  folderId: string;
  url: string;
  createdAt: string;
}

const SAFE_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;

/**
 * Optional permanent Drive folders configured directly in the app.
 * These remain available on both dev and published URLs without using Firestore quota
 * and regardless of server restarts.
 */
export const STATIC_GALLERY_DRIVE_FOLDERS: GalleryDriveFolder[] = [];

export function extractGoogleDriveFolderId(rawInput: string): string | null {
  const input = (rawInput || '').trim();
  if (!input) return null;

  if (SAFE_DRIVE_ID_RE.test(input)) {
    return input;
  }

  try {
    const parsed = new URL(input);
    const host = parsed.hostname.toLowerCase();
    if (
      host !== 'drive.google.com' &&
      host !== 'www.drive.google.com' &&
      host !== 'docs.google.com'
    ) {
      return null;
    }

    // /drive/folders/ID, /drive/u/0/folders/ID, /drive/mobile/folders/ID
    const folderMatch = parsed.pathname.match(/\/folders\/([a-zA-Z0-9_-]{10,120})/);
    if (folderMatch && SAFE_DRIVE_ID_RE.test(folderMatch[1])) {
      return folderMatch[1];
    }

    // /embeddedfolderview?id=ID or /open?id=ID
    const idParam = parsed.searchParams.get('id');
    if (idParam && SAFE_DRIVE_ID_RE.test(idParam)) {
      return idParam;
    }
  } catch {
    const fallbackMatch = input.match(/\/folders\/([a-zA-Z0-9_-]{10,120})/);
    if (fallbackMatch && SAFE_DRIVE_ID_RE.test(fallbackMatch[1])) {
      return fallbackMatch[1];
    }
  }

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

function sanitizeFolders(raw: unknown): GalleryDriveFolder[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: GalleryDriveFolder[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rawId = String((item as any).folderId || extractGoogleDriveFolderId(String((item as any).url || '')) || '');
    if (!SAFE_DRIVE_ID_RE.test(rawId) || seen.has(rawId)) continue;
    seen.add(rawId);
    out.push({
      id: String((item as any).id || `drv_${rawId.slice(0, 12)}`),
      name: String((item as any).name || 'Pasta Midia Fire').trim().slice(0, 80) || 'Pasta Midia Fire',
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
    if (!res.ok) return mergeStaticAndServerFolders([]);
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
  if (!res.ok) {
    throw new Error('Não foi possível salvar as pastas do Google Drive no servidor.');
  }
  return mergeStaticAndServerFolders(clean);
}
