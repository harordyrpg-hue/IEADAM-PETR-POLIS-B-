const SAFE_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;
const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v|3gp|3g2|mkv|avi|ogv)$/i;
const IMAGE_EXT_RE = /\.(jpg|jpeg|png|webp|gif|bmp|avif|heic|heif|tif|tiff)$/i;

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

async function fetchDriveWithSafeRedirects(
  initialUrl: string,
  maxRedirects = 5
): Promise<Response> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !isAllowedDriveHost(parsed.hostname)) {
      throw new Error('Endereço de redirecionamento não permitido.');
    }

    const res = await fetch(currentUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) return res;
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

    return res;
  }

  throw new Error('Muitos redirecionamentos ao acessar o Google Drive.');
}

function parseEmbeddedFolderHtml(html: string) {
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
    const rawTitle = titleMatch
      ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, '').trim())
      : '';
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

    if (!isVid && !isImg) continue;

    files.push({
      id,
      name: rawTitle || `${isVid ? 'video' : 'foto'}_${id.slice(-6)}.${isVid ? 'mp4' : 'jpg'}`,
      mediaType: isVid ? 'video' : 'photo',
    });
  }

  return { files, subfolders };
}

async function listViaPublicEmbeddedView(folderId: string, folderName?: string, depth = 0) {
  const url = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;
  const response = await fetchDriveWithSafeRedirects(url);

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
  const items = parsed.files.map((f) => {
    const safeName = sanitizeDownloadFilename(
      f.name,
      `${f.mediaType === 'video' ? 'video' : 'foto'}_${f.id.slice(-6)}.${
        f.mediaType === 'video' ? 'mp4' : 'jpg'
      }`
    );
    return {
      id: `drv_${f.id}`,
      fileId: f.id,
      title: cleanMediaTitle(f.name),
      filename: safeName,
      mediaType: f.mediaType,
      mimeType: guessMimeType(safeName, f.mediaType),
      thumbnailUrl: `/api/gallery/drive/thumb/${encodeURIComponent(f.id)}`,
      mediaUrl:
        f.mediaType === 'photo'
          ? `https://lh3.googleusercontent.com/d/${encodeURIComponent(f.id)}=s0`
          : `/api/gallery/drive/media/${encodeURIComponent(f.id)}`,
      downloadUrl: `/api/gallery/drive/media/${encodeURIComponent(
        f.id
      )}?download=1&name=${encodeURIComponent(safeName)}`,
      ...(folderName ? { folderName } : {}),
    };
  });

  if (depth < 1) {
    for (const sub of parsed.subfolders.slice(0, 15)) {
      if (items.length >= 800) break;
      try {
        const nested = await listViaPublicEmbeddedView(sub.id, sub.name, depth + 1);
        items.push(...nested);
      } catch {}
    }
  }

  return items;
}

export default async function handler(req: any, res: any) {
  if (String(req.method || 'GET').toUpperCase() !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const rawId = Array.isArray(req.query?.folderId) ? req.query.folderId[0] : req.query?.folderId;
  const folderId = String(rawId || '').trim();
  if (!isSafeDriveId(folderId)) {
    return res.status(400).json({ error: 'ID da pasta do Google Drive inválido.' });
  }

  try {
    const items = await listViaPublicEmbeddedView(folderId);
    res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300');
    return res.status(200).json({
      folderId,
      items,
      count: items.length,
      source: 'public_folder',
      cached: false,
    });
  } catch (err: any) {
    const status = Number(err?.statusCode) || 502;
    return res.status(status).json({
      error: err?.message || 'Não foi possível ler os arquivos desta pasta do Google Drive.',
    });
  }
}
