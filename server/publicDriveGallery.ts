import type { Request, Response } from 'express';
import { Readable } from 'node:stream';

const SAFE_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v|3gp|3g2|mkv|avi|ogv)$/i;
const IMAGE_EXT_RE = /\.(jpg|jpeg|png|webp|gif|bmp|avif|heic|heif|tif|tiff)$/i;
const CACHE_TTL_MS = 5 * 60 * 1000;

export interface PublicDriveGalleryItem {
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

interface FolderCacheEntry {
  items: PublicDriveGalleryItem[];
  source: 'api_v3' | 'public_folder';
  fetchedAt: number;
}

const folderCache = new Map<string, FolderCacheEntry>();

export function isSafeDriveId(id: string): boolean {
  return SAFE_DRIVE_ID_RE.test((id || '').trim());
}

function isAllowedDriveHost(hostname: string): boolean {
  const host = (hostname || '').toLowerCase();
  return (
    host === 'drive.google.com' ||
    host === 'www.drive.google.com' ||
    host === 'drive.usercontent.google.com' ||
    host === 'www.googleapis.com' ||
    host === 'lh3.googleusercontent.com' ||
    host.endsWith('.googleusercontent.com')
  );
}

function decodeHtmlEntities(str: string): string {
  return (str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_m, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => {
      const code = parseInt(h, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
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

function sanitizeDownloadFilename(rawName: string, fallback: string): string {
  const cleaned = (rawName || fallback)
    .replace(/[\r\n\t"\\/:*?<>|]+/g, '_')
    .trim()
    .slice(0, 140);
  return cleaned || fallback;
}

function guessMimeType(filename: string, mediaType: 'photo' | 'video'): string {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  if (mediaType === 'video') {
    if (ext === 'mov') return 'video/quicktime';
    if (ext === 'webm') return 'video/webm';
    if (ext === 'm4v') return 'video/x-m4v';
    if (ext === '3gp') return 'video/3gpp';
    if (ext === 'mkv') return 'video/x-matroska';
    return 'video/mp4';
  }
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'heic' || ext === 'heif') return 'image/heic';
  return 'image/jpeg';
}

function buildItem(params: {
  fileId: string;
  filename: string;
  mediaType: 'photo' | 'video';
  mimeType?: string;
  width?: number;
  height?: number;
  durationSec?: number;
  fileSize?: number;
  folderName?: string;
}): PublicDriveGalleryItem {
  const safeName = sanitizeDownloadFilename(
    params.filename,
    `${params.mediaType === 'video' ? 'video' : 'foto'}_${params.fileId.slice(-6)}.${
      params.mediaType === 'video' ? 'mp4' : 'jpg'
    }`
  );
  return {
    id: `drv_${params.fileId}`,
    fileId: params.fileId,
    title: cleanMediaTitle(params.filename),
    filename: safeName,
    mediaType: params.mediaType,
    mimeType: params.mimeType || guessMimeType(safeName, params.mediaType),
    ...(params.width ? { width: params.width } : {}),
    ...(params.height ? { height: params.height } : {}),
    ...(params.durationSec ? { durationSec: params.durationSec } : {}),
    ...(params.fileSize ? { fileSize: params.fileSize } : {}),
    thumbnailUrl: `/api/gallery/drive/thumb/${encodeURIComponent(params.fileId)}`,
    mediaUrl:
      params.mediaType === 'photo'
        ? `https://lh3.googleusercontent.com/d/${encodeURIComponent(params.fileId)}=s0`
        : `/api/gallery/drive/media/${encodeURIComponent(params.fileId)}`,
    downloadUrl: `/api/gallery/drive/media/${encodeURIComponent(
      params.fileId
    )}?download=1&name=${encodeURIComponent(safeName)}`,
    ...(params.folderName ? { folderName: params.folderName } : {}),
  };
}

async function fetchDriveWithSafeRedirects(
  initialUrl: string,
  init: RequestInit = {},
  maxRedirects = 5
): Promise<{ response: globalThis.Response; finalUrl: string }> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !isAllowedDriveHost(parsed.hostname)) {
      throw new Error('Endereço de redirecionamento do Google Drive não permitido.');
    }

    const res = await fetch(currentUrl, {
      ...init,
      redirect: 'manual',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        ...(init.headers || {}),
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        return { response: res, finalUrl: currentUrl };
      }
      const nextUrl = new URL(location, currentUrl).toString();
      if (nextUrl.includes('accounts.google.com')) {
        const err: any = new Error(
          'Essa pasta está privada no Google Drive. Altere o compartilhamento para "Qualquer pessoa com o link pode ver".'
        );
        err.statusCode = 403;
        throw err;
      }
      currentUrl = nextUrl;
      continue;
    }

    return { response: res, finalUrl: currentUrl };
  }

  throw new Error('Muitos redirecionamentos ao acessar o Google Drive.');
}

async function listViaApiV3(
  folderId: string,
  apiKey: string,
  folderName?: string,
  depth = 0
): Promise<PublicDriveGalleryItem[]> {
  const items: PublicDriveGalleryItem[] = [];
  const subfolders: { id: string; name: string }[] = [];
  let pageToken = '';

  for (let page = 0; page < 10; page++) {
    const q = `'${folderId}' in parents and trashed = false`;
    const url = new URL('https://www.googleapis.com/drive/v3/files');
    url.searchParams.set('q', q);
    url.searchParams.set('pageSize', '100');
    url.searchParams.set('orderBy', 'name');
    url.searchParams.set(
      'fields',
      'nextPageToken,files(id,name,mimeType,size,imageMediaMetadata(width,height),videoMediaMetadata(width,height,durationMillis))'
    );
    url.searchParams.set('key', apiKey);
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(12000) });
    if (res.status === 403 || res.status === 404) {
      const err: any = new Error(
        'Não foi possível acessar a pasta pela API do Google Drive. Verifique se ela está pública.'
      );
      err.statusCode = res.status;
      throw err;
    }
    if (!res.ok) {
      throw new Error(`Erro ${res.status} ao consultar API do Google Drive.`);
    }

    const data: any = await res.json();
    const files: any[] = Array.isArray(data?.files) ? data.files : [];
    for (const f of files) {
      if (!isSafeDriveId(f?.id)) continue;
      const mime = String(f?.mimeType || '');
      const name = String(f?.name || f.id);
      if (mime === 'application/vnd.google-apps.folder') {
        subfolders.push({ id: f.id, name });
        continue;
      }
      const isVid = mime.startsWith('video/') || VIDEO_EXT_RE.test(name);
      const isImg = mime.startsWith('image/') || IMAGE_EXT_RE.test(name);
      if (!isVid && !isImg) continue;

      const meta = isVid ? f?.videoMediaMetadata : f?.imageMediaMetadata;
      const durMs = Number(f?.videoMediaMetadata?.durationMillis || 0);
      items.push(
        buildItem({
          fileId: f.id,
          filename: name,
          mediaType: isVid ? 'video' : 'photo',
          mimeType: mime || undefined,
          width: Number(meta?.width) || undefined,
          height: Number(meta?.height) || undefined,
          durationSec: durMs > 0 ? durMs / 1000 : undefined,
          fileSize: Number(f?.size) || undefined,
          folderName,
        })
      );
    }

    pageToken = String(data?.nextPageToken || '');
    if (!pageToken || items.length >= 800) break;
  }

  if (depth < 1) {
    for (const sub of subfolders.slice(0, 15)) {
      if (items.length >= 800) break;
      const nested = await listViaApiV3(sub.id, apiKey, sub.name, depth + 1);
      items.push(...nested);
    }
  }

  return items;
}

function parseEmbeddedFolderHtml(html: string): {
  files: { id: string; name: string; mediaType: 'photo' | 'video' }[];
  subfolders: { id: string; name: string }[];
} {
  const files: { id: string; name: string; mediaType: 'photo' | 'video' }[] = [];
  const subfolders: { id: string; name: string }[] = [];
  const seen = new Set<string>();

  const entryRe = /id="entry-([a-zA-Z0-9_-]{10,120})"([\s\S]*?)(?=id="entry-|<\/body>|$)/g;
  let match: RegExpExecArray | null;

  while ((match = entryRe.exec(html)) !== null) {
    const id = match[1];
    const block = match[2] || '';
    if (!isSafeDriveId(id) || seen.has(id)) continue;
    seen.add(id);

    const titleMatch = block.match(/class="flip-entry-title"[^>]*>([\s\S]*?)<\/div>/i);
    const rawTitle = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '').trim()) : '';
    const hrefMatch = block.match(/href="([^"]+)"/i);
    const href = hrefMatch ? decodeHtmlEntities(hrefMatch[1]) : '';
    const iconMatch = block.match(/class="flip-entry-list-icon"[\s\S]*?src="([^"]+)"/i);
    const iconUrl = iconMatch ? iconMatch[1].toLowerCase() : '';

    if (
      href.includes('/drive/folders/') ||
      iconUrl.includes('folder') ||
      block.includes('application/vnd.google-apps.folder')
    ) {
      subfolders.push({ id, name: rawTitle || 'Subpasta' });
      continue;
    }

    const lowerName = rawTitle.toLowerCase();
    const isVid =
      VIDEO_EXT_RE.test(lowerName) ||
      iconUrl.includes('video') ||
      iconUrl.includes('movie');
    const isImg =
      IMAGE_EXT_RE.test(lowerName) ||
      iconUrl.includes('image') ||
      iconUrl.includes('photo');

    // Include images & videos; if Google doesn't label icon clearly, accept only known extensions
    if (!isVid && !isImg) continue;

    files.push({
      id,
      name: rawTitle || `${isVid ? 'video' : 'foto'}_${id.slice(-6)}.${isVid ? 'mp4' : 'jpg'}`,
      mediaType: isVid ? 'video' : 'photo',
    });
  }

  return { files, subfolders };
}

async function listViaPublicEmbeddedView(
  folderId: string,
  folderName?: string,
  depth = 0
): Promise<PublicDriveGalleryItem[]> {
  const url = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;
  const { response } = await fetchDriveWithSafeRedirects(url, {
    signal: AbortSignal.timeout(15000),
  });

  if (response.status === 403 || response.status === 401) {
    const err: any = new Error(
      'Essa pasta está privada no Google Drive. Altere o compartilhamento para "Qualquer pessoa com o link pode ver".'
    );
    err.statusCode = 403;
    throw err;
  }
  if (response.status === 404) {
    const err: any = new Error('Pasta do Google Drive não encontrada. Confira o link.');
    err.statusCode = 404;
    throw err;
  }
  if (!response.ok) {
    throw new Error(`Google Drive retornou status ${response.status}.`);
  }

  const html = await response.text();
  if (
    html.includes('ServiceLogin') ||
    html.includes('Sign in - Google Accounts') ||
    html.includes('Você precisa ter permissão') ||
    html.includes('You need access')
  ) {
    const err: any = new Error(
      'Essa pasta está privada no Google Drive. Altere o compartilhamento para "Qualquer pessoa com o link pode ver".'
    );
    err.statusCode = 403;
    throw err;
  }

  const parsed = parseEmbeddedFolderHtml(html);
  const items: PublicDriveGalleryItem[] = parsed.files.map((f) =>
    buildItem({
      fileId: f.id,
      filename: f.name,
      mediaType: f.mediaType,
      folderName,
    })
  );

  if (depth < 1) {
    for (const sub of parsed.subfolders.slice(0, 15)) {
      if (items.length >= 800) break;
      try {
        const nested = await listViaPublicEmbeddedView(sub.id, sub.name, depth + 1);
        items.push(...nested);
      } catch {
        // Skip unreadable subfolder without failing the whole folder
      }
    }
  }

  return items;
}

export async function listPublicDriveFolder(
  folderId: string,
  options: { forceRefresh?: boolean } = {}
): Promise<{ items: PublicDriveGalleryItem[]; source: 'api_v3' | 'public_folder'; cached: boolean }> {
  if (!isSafeDriveId(folderId)) {
    const err: any = new Error('ID da pasta do Google Drive inválido.');
    err.statusCode = 400;
    throw err;
  }

  const cached = folderCache.get(folderId);
  if (!options.forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return { items: cached.items, source: cached.source, cached: true };
  }

  const apiKey = (process.env.GOOGLE_DRIVE_API_KEY || '').trim();
  let items: PublicDriveGalleryItem[] = [];
  let source: 'api_v3' | 'public_folder' = 'public_folder';

  if (apiKey) {
    try {
      items = await listViaApiV3(folderId, apiKey);
      source = 'api_v3';
    } catch {
      // Fallback transparently to public embedded listing
      items = await listViaPublicEmbeddedView(folderId);
      source = 'public_folder';
    }
  } else {
    items = await listViaPublicEmbeddedView(folderId);
    source = 'public_folder';
  }

  folderCache.set(folderId, {
    items,
    source,
    fetchedAt: Date.now(),
  });

  return { items, source, cached: false };
}

function pipeWebStreamToRes(
  upstream: globalThis.Response,
  res: Response
) {
  if (!upstream.body) {
    res.end();
    return;
  }
  const nodeStream = Readable.fromWeb(upstream.body as any);
  nodeStream.on('error', () => {
    if (!res.headersSent) {
      res.status(502).end();
    } else {
      res.end();
    }
  });
  res.on('close', () => {
    try {
      nodeStream.destroy();
    } catch {}
  });
  nodeStream.pipe(res);
}

export async function streamPublicDriveThumbnail(fileId: string, res: Response): Promise<void> {
  if (!isSafeDriveId(fileId)) {
    res.status(400).json({ error: 'ID inválido.' });
    return;
  }

  const candidates = [
    `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w800`,
    `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w800`,
  ];

  for (const candidate of candidates) {
    try {
      const { response } = await fetchDriveWithSafeRedirects(candidate, {
        signal: AbortSignal.timeout(12000),
      });
      const ct = (response.headers.get('content-type') || '').toLowerCase();
      if (response.ok && ct.startsWith('image/')) {
        res.setHeader('Content-Type', ct);
        res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        const cl = response.headers.get('content-length');
        if (cl) res.setHeader('Content-Length', cl);
        pipeWebStreamToRes(response, res);
        return;
      }
      // Consume unused body so socket can be reused
      await response.arrayBuffer().catch(() => {});
    } catch {
      // Try next candidate
    }
  }

  res.status(404).end();
}

function extractDriveConfirmUrl(html: string, fileId: string): string | null {
  const actionMatch = html.match(/action="(https:\/\/drive\.usercontent\.google\.com\/download[^"]*)"/i);
  const confirmMatch = html.match(/name="confirm"\s+value="([^"]+)"/i);
  const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/i);
  if (actionMatch || confirmMatch || uuidMatch) {
    const url = new URL(
      actionMatch ? decodeHtmlEntities(actionMatch[1]) : 'https://drive.usercontent.google.com/download'
    );
    url.searchParams.set('id', fileId);
    url.searchParams.set('export', 'download');
    url.searchParams.set('confirm', confirmMatch ? confirmMatch[1] : 't');
    if (uuidMatch) url.searchParams.set('uuid', uuidMatch[1]);
    return url.toString();
  }
  return null;
}

export async function streamPublicDriveMedia(
  fileId: string,
  req: Request,
  res: Response,
  options: { download?: boolean; filename?: string } = {}
): Promise<void> {
  if (!isSafeDriveId(fileId)) {
    res.status(400).json({ error: 'ID inválido.' });
    return;
  }

  const upstreamHeaders: Record<string, string> = {};
  if (typeof req.headers.range === 'string') {
    const trimmedRange = req.headers.range.trim();
    if (/^bytes=\d*-\d*$/.test(trimmedRange)) {
      upstreamHeaders.Range = trimmedRange;
    }
  }

  let targetUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
    fileId
  )}&export=download&confirm=t`;

  let { response } = await fetchDriveWithSafeRedirects(targetUrl, {
    headers: upstreamHeaders,
  });

  // Handle Google Drive large-file virus scan confirmation HTML transparently
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (response.ok && contentType.includes('text/html')) {
    const html = await response.text();
    const confirmUrl = extractDriveConfirmUrl(html, fileId);
    if (confirmUrl) {
      ({ response } = await fetchDriveWithSafeRedirects(confirmUrl, {
        headers: upstreamHeaders,
      }));
    } else {
      res.status(403).json({
        error: 'Arquivo privado ou indisponível no Google Drive.',
      });
      return;
    }
  }

  if (!response.ok && response.status !== 206) {
    res.status(response.status === 404 ? 404 : response.status === 416 ? 416 : 502).json({
      error: 'Não foi possível carregar o arquivo do Google Drive.',
    });
    return;
  }

  const rawCt = (response.headers.get('content-type') || 'application/octet-stream').toLowerCase();
  if (rawCt.includes('text/html')) {
    res.status(403).json({
      error: 'Não foi possível reproduzir este arquivo diretamente.',
    });
    return;
  }

  const safeName = sanitizeDownloadFilename(
    options.filename || '',
    `midia_fire_${fileId.slice(-6)}`
  );
  const lowerName = safeName.toLowerCase();
  const finalCt =
    rawCt && rawCt !== 'application/octet-stream'
      ? rawCt
      : lowerName.endsWith('.mov')
      ? 'video/quicktime'
      : lowerName.endsWith('.mp4') || lowerName.endsWith('.m4v')
      ? 'video/mp4'
      : lowerName.endsWith('.webm')
      ? 'video/webm'
      : lowerName.endsWith('.3gp')
      ? 'video/3gpp'
      : lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')
      ? 'image/jpeg'
      : lowerName.endsWith('.png')
      ? 'image/png'
      : lowerName.endsWith('.webp')
      ? 'image/webp'
      : rawCt;

  res.status(response.status);
  res.setHeader('Content-Type', finalCt);
  res.setHeader('Accept-Ranges', response.headers.get('accept-ranges') || 'bytes');
  res.setHeader('Vary', 'Range');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const cl = response.headers.get('content-length');
  if (cl) res.setHeader('Content-Length', cl);
  const cr = response.headers.get('content-range');
  if (cr) res.setHeader('Content-Range', cr);

  res.setHeader(
    'Content-Disposition',
    `${options.download ? 'attachment' : 'inline'}; filename="${safeName}"`
  );

  pipeWebStreamToRes(response, res);
}
