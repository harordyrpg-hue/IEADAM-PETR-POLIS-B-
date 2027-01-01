import { Readable } from 'node:stream';

const SAFE_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const RANGE_HEADER_RE = /^bytes=(\d*)-(\d*)$/;
// Keep each serverless 206 chunk safely below Vercel Hobby's 4.5 MB response payload limit
const MAX_RANGE_CHUNK_BYTES = 4 * 1024 * 1024;

function inferMediaMimeType(upstreamCt: string, filename: string): string {
  const clean = (upstreamCt || '').split(';')[0].trim().toLowerCase();
  if (clean && clean !== 'application/octet-stream') return clean;
  const lower = (filename || '').trim().toLowerCase();
  if (lower.endsWith('.mov')) return 'video/quicktime';
  if (lower.endsWith('.mp4') || lower.endsWith('.m4v')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.3gp')) return 'video/3gpp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return clean || 'video/mp4';
}

function isSafeDriveId(id: string): boolean {
  return SAFE_DRIVE_ID_RE.test((id || '').trim());
}

function isAllowedDriveHost(hostname: string): boolean {
  const host = (hostname || '').toLowerCase();
  return (
    host === 'drive.google.com' ||
    host === 'www.drive.google.com' ||
    host === 'drive.usercontent.google.com' ||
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
    .replace(/&#x27;/gi, "'");
}

function sanitizeDownloadFilename(rawName: string, fallback: string): string {
  const cleaned = (rawName || fallback)
    .replace(/[\r\n\t"\\/:*?<>|]+/g, '_')
    .trim()
    .slice(0, 140);
  return cleaned || fallback;
}

function extractDriveConfirmUrl(html: string, fileId: string): string | null {
  const actionMatch = html.match(/action="(https:\/\/drive\.usercontent\.google\.com\/download[^"]*)"/i);
  const confirmMatch = html.match(/name="confirm"\s+value="([^"]+)"/i);
  const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/i);
  if (actionMatch || confirmMatch || uuidMatch) {
    const url = new URL(
      actionMatch ? decodeHtmlEntities(actionMatch[1]) : 'https://drive.usercontent.google.com/download'
    );
    if (url.protocol !== 'https:' || !isAllowedDriveHost(url.hostname)) {
      return null;
    }
    url.searchParams.set('id', fileId);
    url.searchParams.set('export', 'download');
    url.searchParams.set('confirm', confirmMatch ? confirmMatch[1] : 't');
    if (uuidMatch) url.searchParams.set('uuid', uuidMatch[1]);
    return url.toString();
  }
  return null;
}

function buildClampedRangeHeader(rawRange: string | undefined, isDownload: boolean): string | null {
  const trimmed = (rawRange || '').trim();
  if (!trimmed) {
    return isDownload ? null : `bytes=0-${MAX_RANGE_CHUNK_BYTES - 1}`;
  }

  const match = RANGE_HEADER_RE.exec(trimmed);
  if (!match) {
    return isDownload ? null : `bytes=0-${MAX_RANGE_CHUNK_BYTES - 1}`;
  }

  const [, startStr, endStr] = match;
  if (startStr === '' && endStr !== '') {
    const suffix = Math.min(Number(endStr), MAX_RANGE_CHUNK_BYTES);
    return suffix > 0 ? `bytes=-${suffix}` : `bytes=0-${MAX_RANGE_CHUNK_BYTES - 1}`;
  }

  const start = Number(startStr || 0);
  if (!Number.isFinite(start) || start < 0) {
    return `bytes=0-${MAX_RANGE_CHUNK_BYTES - 1}`;
  }

  const maxEnd = start + MAX_RANGE_CHUNK_BYTES - 1;
  if (endStr !== '') {
    const requestedEnd = Number(endStr);
    if (Number.isFinite(requestedEnd) && requestedEnd >= start) {
      return `bytes=${start}-${Math.min(requestedEnd, maxEnd)}`;
    }
  }

  return `bytes=${start}-${maxEnd}`;
}

async function fetchDriveWithSafeRedirects(
  initialUrl: string,
  init: RequestInit = {},
  maxRedirects = 5
): Promise<Response> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !isAllowedDriveHost(parsed.hostname)) {
      throw new Error('Endereço de redirecionamento não permitido.');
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
      if (!location) return res;
      const nextUrl = new URL(location, currentUrl).toString();
      if (nextUrl.includes('accounts.google.com')) {
        const err: any = new Error('Arquivo privado no Google Drive.');
        err.statusCode = 403;
        throw err;
      }
      currentUrl = nextUrl;
      continue;
    }

    return res;
  }

  throw new Error('Muitos redirecionamentos ao acessar o Google Drive.');
}

export default async function handler(req: any, res: any) {
  const method = String(req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const rawId = Array.isArray(req.query?.fileId) ? req.query.fileId[0] : req.query?.fileId;
  const fileId = String(rawId || '').trim();
  if (!isSafeDriveId(fileId)) {
    return res.status(400).json({ error: 'ID inválido.' });
  }

  const isDownload = req.query?.download === '1';
  const rawName = Array.isArray(req.query?.name) ? req.query.name[0] : req.query?.name;
  const safeName = sanitizeDownloadFilename(
    typeof rawName === 'string' ? rawName : '',
    `midia_fire_${fileId.slice(-6)}.mp4`
  );

  const clampedRange = buildClampedRangeHeader(
    typeof req.headers?.range === 'string' ? req.headers.range : undefined,
    isDownload
  );
  const upstreamHeaders: Record<string, string> = {};
  if (clampedRange) {
    upstreamHeaders.Range = clampedRange;
  }

  const targetUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(
    fileId
  )}&export=download&confirm=t`;

  try {
    let upstream = await fetchDriveWithSafeRedirects(targetUrl, {
      method: method === 'HEAD' ? 'HEAD' : 'GET',
      headers: upstreamHeaders,
      signal: AbortSignal.timeout(25000),
    });

    const initialCt = (upstream.headers.get('content-type') || '').toLowerCase();
    if (method === 'GET' && upstream.ok && initialCt.includes('text/html')) {
      const html = await upstream.text();
      const confirmUrl = extractDriveConfirmUrl(html, fileId);
      if (!confirmUrl) {
        return res.status(403).json({
          error: 'Arquivo privado ou indisponível no Google Drive.',
        });
      }
      upstream = await fetchDriveWithSafeRedirects(confirmUrl, {
        method: 'GET',
        headers: upstreamHeaders,
        signal: AbortSignal.timeout(25000),
      });
    }

    const finalCt = (upstream.headers.get('content-type') || '').toLowerCase();
    if (finalCt.includes('text/html')) {
      return res.status(403).json({
        error: 'Não foi possível reproduzir este arquivo diretamente.',
      });
    }

    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status === 404 ? 404 : upstream.status === 416 ? 416 : 502).json({
        error: 'Não foi possível carregar o arquivo do Google Drive.',
      });
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', inferMediaMimeType(finalCt, safeName));
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    res.setHeader('Vary', 'Range');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `${isDownload ? 'attachment' : 'inline'}; filename="${safeName}"`
    );

    const cr = upstream.headers.get('content-range');
    if (cr) res.setHeader('Content-Range', cr);
    const cl = upstream.headers.get('content-length');
    if (cl) res.setHeader('Content-Length', cl);

    if (method === 'HEAD') {
      return res.end();
    }

    if (!upstream.body) {
      return res.end();
    }

    const nodeStream = Readable.fromWeb(upstream.body as any);
    nodeStream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).end();
      } else {
        res.end();
      }
    });
    req.on('close', () => {
      try {
        nodeStream.destroy();
      } catch {}
    });
    nodeStream.pipe(res);
  } catch (err: any) {
    if (!res.headersSent) {
      const status = Number(err?.statusCode) || 502;
      return res.status(status).json({
        error: err?.message || 'Não foi possível carregar o arquivo do Google Drive.',
      });
    }
  }
}
