const SAFE_DRIVE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;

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

async function fetchDriveWithSafeRedirects(initialUrl: string, maxRedirects = 5): Promise<Response> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' || !isAllowedDriveHost(parsed.hostname)) {
      throw new Error('Host inválido.');
    }
    const res = await fetch(currentUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(12000),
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
        const err: any = new Error('Privado');
        err.statusCode = 403;
        throw err;
      }
      currentUrl = nextUrl;
      continue;
    }
    return res;
  }
  throw new Error('Muitos redirecionamentos.');
}

export default async function handler(req: any, res: any) {
  const rawId = Array.isArray(req.query?.fileId) ? req.query.fileId[0] : req.query?.fileId;
  const fileId = String(rawId || '').trim();
  if (!isSafeDriveId(fileId)) {
    return res.status(400).json({ error: 'ID inválido.' });
  }

  const candidates = [
    `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w1000`,
    `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w1000`,
  ];

  for (const candidate of candidates) {
    try {
      const upstream = await fetchDriveWithSafeRedirects(candidate);
      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (upstream.ok && ct.startsWith('image/')) {
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.setHeader('Content-Type', ct);
        res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=604800');
        res.setHeader('Content-Length', String(buf.byteLength));
        return res.status(200).send(buf);
      }
    } catch {}
  }

  return res.status(404).end();
}
