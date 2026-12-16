import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Readable } from 'stream';
import type { Request, Response } from 'express';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DRIVE_TOKEN_FILE = path.join(DATA_DIR, 'drive_oauth_tokens.json');
const DRIVE_FOLDER_NAME = 'PT-B Mídia';
const DRIVE_THUMBS_SUBFOLDER_NAME = '_Miniaturas';
const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
].join(' ');

const EPHEMERAL_STATE_SECRET = crypto.randomBytes(32).toString('hex');

export interface ServerDriveTokenRecord {
  id: string;
  refresh_token: string;
  access_token?: string | null;
  access_token_expires_at?: string | null;
  account_email?: string | null;
  account_name?: string | null;
  folder_id?: string | null;
  folder_name?: string | null;
  thumbs_folder_id?: string | null;
  scope?: string | null;
  created_at?: string;
  updated_at?: string;
}

let inMemoryTokenCache: ServerDriveTokenRecord | null | undefined = undefined;
let stateCacheLock = Promise.resolve();
let folderSyncLock = Promise.resolve();

function withDriveTokenLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = stateCacheLock.then(fn, fn);
  stateCacheLock = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function withDriveFolderSyncLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = folderSyncLock.then(fn, fn);
  folderSyncLock = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export function escapeDriveQueryValue(value: string): string {
  return String(value || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function isDriveServerConnected(): Promise<boolean> {
  const token = await loadDriveTokenRecord();
  return Boolean(token?.refresh_token);
}

function getOAuthCredentials() {
  const clientId = (
    process.env.GOOGLE_DRIVE_CLIENT_ID ||
    process.env.GOOGLE_CLIENT_ID ||
    ''
  ).trim();
  const clientSecret = (
    process.env.GOOGLE_DRIVE_CLIENT_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    ''
  ).trim();
  return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
}

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return {
    url,
    serviceKey,
    enabled: Boolean(url && serviceKey && !url.includes('MY_SUPABASE')),
  };
}

export function getAppBaseUrl(req?: Request): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  if (req) {
    const proto =
      String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000')
      .split(',')[0]
      .trim();
    return `${proto}://${host}`.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}

export function getDriveRedirectUri(req?: Request): string {
  return `${getAppBaseUrl(req)}/api/drive/oauth/callback`;
}

function getStateSigningKey(): string {
  return (process.env.DRIVE_OAUTH_STATE_SECRET || '').trim() || EPHEMERAL_STATE_SECRET;
}

export function createSignedOAuthState(payload: { uid?: string; email?: string }): string {
  const body = Buffer.from(
    JSON.stringify({
      nonce: crypto.randomBytes(12).toString('hex'),
      ts: Date.now(),
      uid: payload.uid || '',
      email: payload.email || '',
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getStateSigningKey())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifySignedOAuthState(state: string): boolean {
  if (!state || typeof state !== 'string' || !state.includes('.')) return false;
  const [body, sig] = state.split('.');
  if (!body || !sig) return false;
  const expected = crypto
    .createHmac('sha256', getStateSigningKey())
    .update(body)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (typeof decoded.ts !== 'number') return false;
    // Valid for 15 minutes
    return Date.now() - decoded.ts <= 15 * 60 * 1000;
  } catch {
    return false;
  }
}

async function checkSupabaseDriveTable(): Promise<{ ready: boolean; error?: string }> {
  const supa = getSupabaseConfig();
  if (!supa.enabled) return { ready: true };
  try {
    const res = await fetch(`${supa.url}/rest/v1/google_drive_tokens?select=id&limit=1`, {
      headers: {
        apikey: supa.serviceKey,
        Authorization: `Bearer ${supa.serviceKey}`,
      },
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) return { ready: true };
    const text = await res.text().catch(() => '');
    return { ready: false, error: `HTTP ${res.status}: ${text}` };
  } catch (err: any) {
    return { ready: false, error: err?.message || 'Erro de conexão com Supabase' };
  }
}

async function loadDriveTokenRecord(): Promise<ServerDriveTokenRecord | null> {
  if (inMemoryTokenCache !== undefined && inMemoryTokenCache !== null) {
    return inMemoryTokenCache;
  }

  const supa = getSupabaseConfig();
  if (supa.enabled) {
    try {
      const res = await fetch(
        `${supa.url}/rest/v1/google_drive_tokens?id=eq.church_drive&select=*`,
        {
          headers: {
            apikey: supa.serviceKey,
            Authorization: `Bearer ${supa.serviceKey}`,
          },
          signal: AbortSignal.timeout(4000),
        }
      );
      if (res.ok) {
        const rows = (await res.json()) as ServerDriveTokenRecord[];
        if (Array.isArray(rows) && rows.length > 0 && rows[0]?.refresh_token) {
          inMemoryTokenCache = rows[0];
          return rows[0];
        }
        inMemoryTokenCache = null;
        return null;
      }
    } catch (err) {
      console.warn('[Drive Token] Supabase read fallback note:', err);
    }
  }

  try {
    if (fs.existsSync(DRIVE_TOKEN_FILE)) {
      const raw = fs.readFileSync(DRIVE_TOKEN_FILE, 'utf8');
      const parsed = JSON.parse(raw) as ServerDriveTokenRecord;
      if (parsed?.refresh_token) {
        inMemoryTokenCache = parsed;
        return parsed;
      }
    }
  } catch {}

  return null;
}

async function saveDriveTokenRecord(record: ServerDriveTokenRecord): Promise<void> {
  const now = new Date().toISOString();
  const payload: ServerDriveTokenRecord = {
    ...record,
    id: 'church_drive',
    folder_name: record.folder_name || DRIVE_FOLDER_NAME,
    created_at: record.created_at || now,
    updated_at: now,
  };

  const supa = getSupabaseConfig();
  if (supa.enabled) {
    const res = await fetch(`${supa.url}/rest/v1/google_drive_tokens?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: supa.serviceKey,
        Authorization: `Bearer ${supa.serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(
        `Falha ao gravar token na tabela public.google_drive_tokens do Supabase (${res.status}): ${text}. Verifique se executou o SQL de supabase_drive_tokens.sql no Supabase.`
      );
    }
    inMemoryTokenCache = payload;
    return;
  }

  // Fallback local protegido apenas quando Supabase não está configurado
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmp = `${DRIVE_TOKEN_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, DRIVE_TOKEN_FILE);
  inMemoryTokenCache = payload;
}

export async function clearDriveTokenRecord(): Promise<void> {
  return withDriveTokenLock(async () => {
    inMemoryTokenCache = null;
    const supa = getSupabaseConfig();
    if (supa.enabled) {
      await fetch(`${supa.url}/rest/v1/google_drive_tokens?id=eq.church_drive`, {
        method: 'DELETE',
        headers: {
          apikey: supa.serviceKey,
          Authorization: `Bearer ${supa.serviceKey}`,
        },
      }).catch(() => {});
    }
    if (fs.existsSync(DRIVE_TOKEN_FILE)) {
      fs.unlinkSync(DRIVE_TOKEN_FILE);
    }
  });
}

export async function getPublicDriveStatus(req?: Request) {
  const creds = getOAuthCredentials();
  const supa = getSupabaseConfig();
  const token = await loadDriveTokenRecord();
  const supaCheck = supa.enabled && !token ? await checkSupabaseDriveTable() : { ready: true };
  return {
    configured: creds.configured,
    connected: Boolean(token?.refresh_token),
    accountEmail: token?.account_email || null,
    accountName: token?.account_name || null,
    folderId: token?.folder_id || null,
    folderName: token?.folder_name || DRIVE_FOLDER_NAME,
    thumbsFolderId: token?.thumbs_folder_id || null,
    tokenBackend: supa.enabled ? 'supabase' : 'server',
    supabaseTableReady: supa.enabled ? supaCheck.ready : true,
    supabaseError: supa.enabled && !supaCheck.ready ? supaCheck.error || null : null,
    redirectUri: getDriveRedirectUri(req),
    updatedAt: token?.updated_at || null,
  };
}

export function buildDriveOAuthUrl(req: Request, caller: { uid?: string; email?: string }) {
  const creds = getOAuthCredentials();
  if (!creds.configured) {
    throw new Error(
      'Credenciais OAuth do servidor não configuradas (GOOGLE_DRIVE_CLIENT_ID e GOOGLE_DRIVE_CLIENT_SECRET).'
    );
  }
  const redirectUri = getDriveRedirectUri(req);
  const state = createSignedOAuthState(caller);
  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: DRIVE_SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return {
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    redirectUri,
  };
}

export async function getValidDriveAccessToken(): Promise<{
  accessToken: string;
  tokenRecord: ServerDriveTokenRecord;
}> {
  return withDriveTokenLock(async () => {
    const token = await loadDriveTokenRecord();
    if (!token?.refresh_token) {
      throw new Error('Google Drive da igreja ainda não está conectado.');
    }

    const expiresAtMs = token.access_token_expires_at
      ? new Date(token.access_token_expires_at).getTime()
      : 0;
    if (token.access_token && expiresAtMs > Date.now() + 90_000) {
      return { accessToken: token.access_token, tokenRecord: token };
    }

    const creds = getOAuthCredentials();
    if (!creds.configured) {
      throw new Error(
        'Credenciais OAuth do Google Drive ausentes no servidor para renovar o token.'
      );
    }

    const body = new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      refresh_token: token.refresh_token,
      grant_type: 'refresh_token',
    });

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const data = (await res.json().catch(() => ({}))) as any;
    if (!res.ok || !data?.access_token) {
      throw new Error(
        data?.error_description || data?.error || `Falha ao renovar access token do Drive (${res.status}).`
      );
    }

    const expiresInSec = Number(data.expires_in || 3500);
    const updated: ServerDriveTokenRecord = {
      ...token,
      access_token: data.access_token,
      access_token_expires_at: new Date(Date.now() + expiresInSec * 1000).toISOString(),
    };
    await saveDriveTokenRecord(updated);
    return { accessToken: data.access_token, tokenRecord: updated };
  });
}

async function driveJsonFetch(
  accessToken: string,
  url: string,
  init?: RequestInit
): Promise<any> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  let json: any = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(json?.error?.message || json?.error || `Google Drive API erro ${res.status}`);
  }
  return json;
}

async function driveJsonFetchWithStatus(
  accessToken: string,
  url: string,
  init?: RequestInit
): Promise<{ status: number; ok: boolean; json: any }> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  let json: any = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  return { status: res.status, ok: res.ok, json };
}

async function findOrCreateDriveFolder(
  accessToken: string,
  folderName: string,
  parentId?: string | null
): Promise<string> {
  const escaped = escapeDriveQueryValue(folderName);
  let q = `name = '${escaped}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  if (parentId) {
    q += ` and '${escapeDriveQueryValue(parentId)}' in parents`;
  }
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&fields=files(id,name)&pageSize=5`;
  const searchRes = await driveJsonFetch(accessToken, searchUrl);
  if (Array.isArray(searchRes.files) && searchRes.files.length > 0 && searchRes.files[0]?.id) {
    return searchRes.files[0].id as string;
  }

  const created = await driveJsonFetch(
    accessToken,
    'https://www.googleapis.com/drive/v3/files?fields=id,name',
    {
      method: 'POST',
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
        ...(parentId ? { parents: [parentId] } : {}),
      }),
    }
  );
  return created.id as string;
}

async function verifyFolderExists(accessToken: string, folderId?: string | null): Promise<boolean> {
  if (!folderId) return false;
  try {
    const meta = await driveJsonFetch(
      accessToken,
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?fields=id,trashed`
    );
    return Boolean(meta?.id && !meta?.trashed);
  } catch {
    return false;
  }
}

export async function ensureDriveWorkspaceFolders(): Promise<{
  accessToken: string;
  folderId: string;
  thumbsFolderId: string;
  tokenRecord: ServerDriveTokenRecord;
}> {
  const { accessToken, tokenRecord } = await getValidDriveAccessToken();

  let folderId = tokenRecord.folder_id || null;
  let thumbsFolderId = tokenRecord.thumbs_folder_id || null;
  let changed = false;

  if (!(await verifyFolderExists(accessToken, folderId))) {
    folderId = await findOrCreateDriveFolder(accessToken, DRIVE_FOLDER_NAME);
    changed = true;
  }

  if (!(await verifyFolderExists(accessToken, thumbsFolderId))) {
    thumbsFolderId = await findOrCreateDriveFolder(
      accessToken,
      DRIVE_THUMBS_SUBFOLDER_NAME,
      folderId
    );
    changed = true;
  }

  if (changed) {
    const updated: ServerDriveTokenRecord = {
      ...tokenRecord,
      folder_id: folderId,
      folder_name: DRIVE_FOLDER_NAME,
      thumbs_folder_id: thumbsFolderId,
    };
    await withDriveTokenLock(async () => {
      await saveDriveTokenRecord(updated);
    });
    return {
      accessToken,
      folderId: folderId!,
      thumbsFolderId: thumbsFolderId!,
      tokenRecord: updated,
    };
  }

  return {
    accessToken,
    folderId: folderId!,
    thumbsFolderId: thumbsFolderId!,
    tokenRecord,
  };
}

export async function handleDriveOAuthCallback(req: Request) {
  const code = String(req.query.code || '').trim();
  const state = String(req.query.state || '').trim();
  const oauthError = String(req.query.error || '').trim();

  if (oauthError) {
    throw new Error(`Autorização Google Drive cancelada ou recusada: ${oauthError}`);
  }
  if (!code || !verifySignedOAuthState(state)) {
    throw new Error('Estado OAuth inválido ou expirado. Tente conectar novamente.');
  }

  const creds = getOAuthCredentials();
  if (!creds.configured) {
    throw new Error('GOOGLE_DRIVE_CLIENT_ID e GOOGLE_DRIVE_CLIENT_SECRET não configurados.');
  }

  const redirectUri = getDriveRedirectUri(req);
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  const tokenData = (await tokenRes.json().catch(() => ({}))) as any;
  if (!tokenRes.ok || !tokenData?.access_token) {
    throw new Error(
      tokenData?.error_description || tokenData?.error || `Falha na troca do código OAuth (${tokenRes.status}).`
    );
  }

  const existing = await loadDriveTokenRecord();
  const refreshToken = String(tokenData.refresh_token || existing?.refresh_token || '');
  if (!refreshToken) {
    throw new Error(
      'O Google não retornou refresh_token. Remova a permissão anterior em myaccount.google.com/permissions e reconecte.'
    );
  }

  let accountEmail: string | null = existing?.account_email || null;
  let accountName: string | null = existing?.account_name || null;
  try {
    const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (userRes.ok) {
      const info = (await userRes.json()) as any;
      accountEmail = info?.email || accountEmail;
      accountName = info?.name || accountName;
    }
  } catch {}

  if (!accountEmail) {
    try {
      const aboutRes = await fetch(
        'https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress)',
        { headers: { Authorization: `Bearer ${tokenData.access_token}` } }
      );
      if (aboutRes.ok) {
        const about = (await aboutRes.json()) as any;
        accountEmail = about?.user?.emailAddress || accountEmail;
        accountName = about?.user?.displayName || accountName;
      }
    } catch {}
  }

  const expiresInSec = Number(tokenData.expires_in || 3500);
  const folderId = await findOrCreateDriveFolder(tokenData.access_token, DRIVE_FOLDER_NAME);
  const thumbsFolderId = await findOrCreateDriveFolder(
    tokenData.access_token,
    DRIVE_THUMBS_SUBFOLDER_NAME,
    folderId
  );

  const saved: ServerDriveTokenRecord = {
    id: 'church_drive',
    refresh_token: refreshToken,
    access_token: tokenData.access_token,
    access_token_expires_at: new Date(Date.now() + expiresInSec * 1000).toISOString(),
    account_email: accountEmail,
    account_name: accountName,
    folder_id: folderId,
    folder_name: DRIVE_FOLDER_NAME,
    thumbs_folder_id: thumbsFolderId,
    scope: tokenData.scope || DRIVE_SCOPES,
    created_at: existing?.created_at,
  };

  await withDriveTokenLock(async () => {
    await saveDriveTokenRecord(saved);
  });

  return {
    connected: true,
    accountEmail,
    accountName,
    folderId,
    folderName: DRIVE_FOLDER_NAME,
  };
}

export async function findExistingMigratedDriveFile(
  ptbFileId: string
): Promise<{
  id: string;
  name: string;
  size: number;
  mimeType: string;
  parents?: string[];
  trashed?: boolean;
} | null> {
  if (!ptbFileId) return null;
  const { accessToken } = await getValidDriveAccessToken();
  const escaped = escapeDriveQueryValue(ptbFileId);
  const q = `appProperties has { key='ptbFileId' and value='${escaped}' } and mimeType != 'application/vnd.google-apps.folder' and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&fields=files(id,name,size,mimeType,parents,trashed)&pageSize=5`;
  const res = await driveJsonFetch(accessToken, url);
  const first = Array.isArray(res.files) ? res.files[0] : null;
  if (!first?.id) return null;
  return {
    id: String(first.id),
    name: String(first.name || ''),
    size: Number(first.size || 0),
    mimeType: String(first.mimeType || 'application/octet-stream'),
    parents: Array.isArray(first.parents) ? first.parents.map(String) : undefined,
    trashed: Boolean(first.trashed),
  };
}

export async function createDriveResumableSession(params: {
  name: string;
  mimeType: string;
  size: number;
  origin?: string;
  isThumbnail?: boolean;
  ptbFileId?: string;
  parentDriveFolderId?: string | null;
  folderChain?: DriveFolderNodeInput[];
}): Promise<{
  alreadyExists?: boolean;
  existingFile?: { id: string; name: string; size: number; mimeType: string };
  sessionUri?: string;
  folderId: string;
  folderName: string;
  resolvedFolders?: Record<string, string>;
}> {
  const { accessToken, folderId, thumbsFolderId } = await ensureDriveWorkspaceFolders();

  let targetParent = params.isThumbnail ? thumbsFolderId : folderId;
  let targetFolderName = params.isThumbnail ? DRIVE_THUMBS_SUBFOLDER_NAME : DRIVE_FOLDER_NAME;
  let resolvedFolders: Record<string, string> | undefined;

  if (!params.isThumbnail) {
    if (Array.isArray(params.folderChain) && params.folderChain.length > 0) {
      const chainRes = await ensureDriveFolderChain(params.folderChain);
      resolvedFolders = chainRes.resolvedFolders;
      if (chainRes.leafDriveFolderId) {
        targetParent = chainRes.leafDriveFolderId;
        targetFolderName =
          params.folderChain[params.folderChain.length - 1]?.name || DRIVE_FOLDER_NAME;
      }
    } else if (params.parentDriveFolderId) {
      const exists = await verifyFolderExists(accessToken, params.parentDriveFolderId);
      if (exists) {
        targetParent = params.parentDriveFolderId;
      }
    }
  }

  // Dedup protection for safe resumable migration & uploads
  if (params.ptbFileId && !params.isThumbnail) {
    const existing = await findExistingMigratedDriveFile(params.ptbFileId).catch(() => null);
    if (existing && !existing.trashed && existing.size === params.size) {
      // Ensure existing file is placed under targetParent if it moved/changed folder
      await moveDriveItemParents(accessToken, existing.id, existing.parents, targetParent).catch(
        () => {}
      );
      return {
        alreadyExists: true,
        existingFile: {
          id: existing.id,
          name: existing.name,
          size: existing.size,
          mimeType: existing.mimeType,
        },
        folderId: targetParent,
        folderName: targetFolderName,
        ...(resolvedFolders ? { resolvedFolders } : {}),
      };
    }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json; charset=UTF-8',
    'X-Upload-Content-Type': params.mimeType || 'application/octet-stream',
    'X-Upload-Content-Length': String(Math.max(0, Math.floor(params.size || 0))),
  };
  if (params.origin) {
    headers['Origin'] = params.origin;
  }

  const initRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,mimeType',
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name: params.name,
        mimeType: params.mimeType || 'application/octet-stream',
        parents: [targetParent],
        ...(params.ptbFileId
          ? { appProperties: { ptbFileId: params.ptbFileId } }
          : {}),
      }),
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text().catch(() => '');
    throw new Error(`Falha ao iniciar sessão resumível no Google Drive (${initRes.status}): ${errText}`);
  }

  const sessionUri = initRes.headers.get('location');
  if (!sessionUri) {
    throw new Error('Google Drive não retornou a URL da sessão de upload (Location header).');
  }

  return {
    alreadyExists: false,
    sessionUri,
    folderId: targetParent,
    folderName: targetFolderName,
    ...(resolvedFolders ? { resolvedFolders } : {}),
  };
}

export async function getDriveFileMetadata(driveFileId: string): Promise<{
  id: string;
  name: string;
  size: number;
  mimeType: string;
  trashed?: boolean;
}> {
  const { accessToken } = await getValidDriveAccessToken();
  const meta = await driveJsonFetch(
    accessToken,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      driveFileId
    )}?fields=id,name,size,mimeType,trashed`
  );
  return {
    id: String(meta.id),
    name: String(meta.name || ''),
    size: meta.size !== undefined && meta.size !== null ? Number(meta.size) : -1,
    mimeType: String(meta.mimeType || 'application/octet-stream'),
    trashed: Boolean(meta.trashed),
  };
}

function encodeContentDispositionFilename(filename: string, inline: boolean): string {
  const fallback = filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_') || 'arquivo';
  const encoded = encodeURIComponent(filename);
  const type = inline ? 'inline' : 'attachment';
  return `${type}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

export async function streamDriveFileToResponse(
  driveFileId: string,
  req: Request,
  res: Response,
  options: { inline: boolean; filename?: string; mimeType?: string }
): Promise<void> {
  const { accessToken } = await getValidDriveAccessToken();
  const rangeHeader = req.headers.range;
  const controller = new AbortController();
  res.on('close', () => {
    try {
      controller.abort();
    } catch {}
  });

  const upstreamHeaders: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
  };
  if (rangeHeader) {
    upstreamHeaders['Range'] = String(rangeHeader);
  }

  const driveRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`,
    {
      headers: upstreamHeaders,
      signal: controller.signal,
    }
  );

  if (!driveRes.ok && driveRes.status !== 206) {
    const errText = await driveRes.text().catch(() => '');
    res.status(driveRes.status === 404 ? 404 : 502).json({
      error: `Erro ao transmitir arquivo do Google Drive (${driveRes.status}): ${errText.slice(0, 180)}`,
    });
    return;
  }

  const contentType =
    driveRes.headers.get('content-type') || options.mimeType || 'application/octet-stream';
  const contentLength = driveRes.headers.get('content-length');
  const contentRange = driveRes.headers.get('content-range');
  const acceptRanges = driveRes.headers.get('accept-ranges') || 'bytes';

  res.status(driveRes.status);
  res.setHeader('Content-Type', contentType);
  res.setHeader('Accept-Ranges', acceptRanges);
  if (contentLength) res.setHeader('Content-Length', contentLength);
  if (contentRange) res.setHeader('Content-Range', contentRange);
  res.setHeader(
    'Content-Disposition',
    encodeContentDispositionFilename(options.filename || driveFileId, options.inline)
  );
  res.setHeader('Cache-Control', options.inline ? 'private, max-age=300' : 'no-store');

  if (!driveRes.body) {
    res.end();
    return;
  }

  const nodeStream = Readable.fromWeb(driveRes.body as any);
  nodeStream.on('error', () => {
    try {
      res.end();
    } catch {}
  });
  nodeStream.pipe(res);
}

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
  mkv: 'video/x-matroska',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  pdf: 'application/pdf',
};

export function streamDiskFileWithRange(
  diskPath: string,
  req: Request,
  res: Response,
  options: { inline: boolean; filename: string; mimeType?: string }
): void {
  const stat = fs.statSync(diskPath);
  const totalSize = stat.size;
  const ext = path.extname(options.filename || diskPath).replace('.', '').toLowerCase();
  const contentType =
    options.mimeType || MIME_BY_EXT[ext] || 'application/octet-stream';

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader(
    'Content-Disposition',
    encodeContentDispositionFilename(options.filename, options.inline)
  );

  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
      return;
    }
    const start = match[1] ? parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(totalSize - 1, parseInt(match[2], 10)) : totalSize - 1;
    if (isNaN(start) || isNaN(end) || start > end || start >= totalSize) {
      res.status(416).setHeader('Content-Range', `bytes */${totalSize}`).end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
    res.setHeader('Content-Length', String(end - start + 1));
    fs.createReadStream(diskPath, { start, end }).pipe(res);
    return;
  }

  res.status(200);
  res.setHeader('Content-Length', String(totalSize));
  fs.createReadStream(diskPath).pipe(res);
}

export function isAllowedLegacyFirebaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'firebasestorage.googleapis.com' ||
      host === 'storage.googleapis.com' ||
      host.endsWith('.firebasestorage.app')
    );
  } catch {
    return false;
  }
}

// ==========================================
// ESPELHAMENTO SITE -> GOOGLE DRIVE (SENTIDO ÚNICO, POR ID, SEM EXCLUSÃO DEFINITIVA)
// ==========================================

export interface DriveFolderNodeInput {
  id: string;
  name: string;
  parentId?: string | null;
  driveFolderId?: string | null;
  parentDriveFolderId?: string | null;
  inTrash?: boolean;
}

interface ResolvedDriveItemMeta {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  trashed: boolean;
  appProperties: Record<string, string>;
}

function sanitizeDriveFolderName(rawName: string): string {
  const clean = String(rawName ?? '').replace(/[\r\n]+/g, ' ').trim();
  return clean || 'Pasta sem nome';
}

function normalizeDriveMeta(raw: any): ResolvedDriveItemMeta {
  return {
    id: String(raw.id),
    name: String(raw.name || ''),
    mimeType: String(raw.mimeType || ''),
    parents: Array.isArray(raw.parents) ? raw.parents.map(String) : [],
    trashed: Boolean(raw.trashed),
    appProperties:
      raw.appProperties && typeof raw.appProperties === 'object' ? { ...raw.appProperties } : {},
  };
}

async function getDriveItemMetaById(
  accessToken: string,
  driveItemId: string
): Promise<ResolvedDriveItemMeta | null> {
  if (!driveItemId) return null;
  const res = await driveJsonFetchWithStatus(
    accessToken,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      driveItemId
    )}?fields=id,name,mimeType,parents,trashed,appProperties`
  );
  if (res.status === 404) return null;
  if (!res.ok || !res.json?.id) {
    throw new Error(res.json?.error?.message || `Erro ao consultar item no Drive (${res.status}).`);
  }
  return normalizeDriveMeta(res.json);
}

async function findDriveFolderBySiteId(
  accessToken: string,
  siteFolderId: string,
  knownDriveFolderId?: string | null
): Promise<ResolvedDriveItemMeta | null> {
  if (knownDriveFolderId) {
    const byId = await getDriveItemMetaById(accessToken, knownDriveFolderId).catch(() => null);
    if (byId && byId.mimeType === 'application/vnd.google-apps.folder') {
      return byId;
    }
  }

  if (!siteFolderId) return null;
  const escapedId = escapeDriveQueryValue(siteFolderId);
  const q = `appProperties has { key='ptbFolderId' and value='${escapedId}' } and mimeType = 'application/vnd.google-apps.folder'`;
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&fields=files(id,name,mimeType,parents,trashed,appProperties)&pageSize=5`;
  const searchRes = await driveJsonFetch(accessToken, searchUrl);
  const files = Array.isArray(searchRes.files) ? searchRes.files : [];
  if (files.length === 0) return null;

  const preferred = files.find((f: any) => !f.trashed) || files[0];
  return preferred?.id ? normalizeDriveMeta(preferred) : null;
}

async function findDriveFileBySiteOrDriveId(
  accessToken: string,
  siteFileId: string,
  knownDriveFileId?: string | null
): Promise<ResolvedDriveItemMeta | null> {
  if (knownDriveFileId) {
    const byId = await getDriveItemMetaById(accessToken, knownDriveFileId).catch(() => null);
    if (byId && byId.mimeType !== 'application/vnd.google-apps.folder') {
      return byId;
    }
  }

  if (!siteFileId) return null;
  const escapedId = escapeDriveQueryValue(siteFileId);
  const q = `appProperties has { key='ptbFileId' and value='${escapedId}' } and mimeType != 'application/vnd.google-apps.folder'`;
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&fields=files(id,name,mimeType,parents,trashed,appProperties)&pageSize=5`;
  const searchRes = await driveJsonFetch(accessToken, searchUrl);
  const files = Array.isArray(searchRes.files) ? searchRes.files : [];
  if (files.length === 0) return null;

  const preferred = files.find((f: any) => !f.trashed) || files[0];
  return preferred?.id ? normalizeDriveMeta(preferred) : null;
}

async function moveDriveItemParents(
  accessToken: string,
  driveItemId: string,
  currentParents: string[] | undefined,
  targetParentDriveId: string,
  patchBody?: Record<string, any>
): Promise<boolean> {
  const prev = Array.isArray(currentParents) ? currentParents : [];
  const needsAdd = !prev.includes(targetParentDriveId);
  const toRemove = prev.filter((p) => p !== targetParentDriveId);
  const hasBody = Boolean(patchBody && Object.keys(patchBody).length > 0);

  if (!needsAdd && toRemove.length === 0 && !hasBody) {
    return false;
  }

  const qs = new URLSearchParams({
    fields: 'id,name,parents,trashed,appProperties',
  });
  if (needsAdd) qs.set('addParents', targetParentDriveId);
  if (toRemove.length > 0) qs.set('removeParents', toRemove.join(','));

  await driveJsonFetch(
    accessToken,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveItemId)}?${qs.toString()}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patchBody || {}),
    }
  );
  return needsAdd || toRemove.length > 0;
}

async function ensureSingleDriveFolder(
  accessToken: string,
  rootDriveFolderId: string,
  node: DriveFolderNodeInput,
  resolvedParentMap: Record<string, string>
): Promise<{
  driveFolderId: string;
  created: boolean;
  moved: boolean;
}> {
  const safeName = sanitizeDriveFolderName(node.name);
  const targetParentId =
    (node.parentId && resolvedParentMap[node.parentId]) ||
    node.parentDriveFolderId ||
    rootDriveFolderId;

  const existing = await findDriveFolderBySiteId(accessToken, node.id, node.driveFolderId);

  if (existing) {
    const patchBody: Record<string, any> = {};
    if (existing.name !== safeName) {
      patchBody.name = safeName;
    }
    if (typeof node.inTrash === 'boolean' && existing.trashed !== node.inTrash) {
      patchBody.trashed = node.inTrash;
    }
    if (existing.appProperties?.ptbFolderId !== node.id) {
      patchBody.appProperties = { ptbFolderId: node.id };
    }

    const moved = await moveDriveItemParents(
      accessToken,
      existing.id,
      existing.parents,
      targetParentId,
      patchBody
    );

    return {
      driveFolderId: existing.id,
      created: false,
      moved,
    };
  }

  const created = await driveJsonFetch(
    accessToken,
    'https://www.googleapis.com/drive/v3/files?fields=id,name,parents,trashed,appProperties',
    {
      method: 'POST',
      body: JSON.stringify({
        name: safeName,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [targetParentId],
        appProperties: { ptbFolderId: node.id },
      }),
    }
  );

  const createdId = String(created.id);
  if (node.inTrash === true) {
    await driveJsonFetch(
      accessToken,
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(createdId)}?fields=id,trashed`,
      {
        method: 'PATCH',
        body: JSON.stringify({ trashed: true }),
      }
    );
  }

  return {
    driveFolderId: createdId,
    created: true,
    moved: false,
  };
}

/**
 * Garante no Google Drive toda a cadeia de pastas (da raiz PT-B Mídia até a pasta-folha),
 * identificando cada pasta exclusivamente por ID / appProperties.ptbFolderId (nunca por nome).
 */
export async function ensureDriveFolderChain(chain: DriveFolderNodeInput[]): Promise<{
  rootFolderId: string;
  leafDriveFolderId: string | null;
  resolvedFolders: Record<string, string>;
  createdIds: string[];
  movedIds: string[];
}> {
  return withDriveFolderSyncLock(async () => {
    const { accessToken, folderId: rootFolderId } = await ensureDriveWorkspaceFolders();
    const resolvedFolders: Record<string, string> = {};
    const createdIds: string[] = [];
    const movedIds: string[] = [];

    for (const node of chain || []) {
      if (!node?.id) continue;
      if (node.driveFolderId) {
        resolvedFolders[node.id] = node.driveFolderId;
      }
    }

    let leafDriveFolderId: string | null = null;
    for (const node of chain || []) {
      if (!node?.id) continue;
      const res = await ensureSingleDriveFolder(accessToken, rootFolderId, node, resolvedFolders);
      resolvedFolders[node.id] = res.driveFolderId;
      leafDriveFolderId = res.driveFolderId;
      if (res.created) createdIds.push(node.id);
      if (res.moved) movedIds.push(node.id);
    }

    return {
      rootFolderId,
      leafDriveFolderId,
      resolvedFolders,
      createdIds,
      movedIds,
    };
  });
}

export async function renameDriveFolderItem(params: {
  siteFolderId: string;
  driveFolderId?: string | null;
  name: string;
  chain?: DriveFolderNodeInput[];
}): Promise<{ driveFolderId: string; name: string; resolvedFolders?: Record<string, string> }> {
  return withDriveFolderSyncLock(async () => {
    const { accessToken } = await ensureDriveWorkspaceFolders();
    const safeName = sanitizeDriveFolderName(params.name);
    const existing = await findDriveFolderBySiteId(
      accessToken,
      params.siteFolderId,
      params.driveFolderId
    );

    if (existing) {
      await driveJsonFetch(
        accessToken,
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existing.id)}?fields=id,name`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: safeName,
            ...(existing.appProperties?.ptbFolderId !== params.siteFolderId
              ? { appProperties: { ptbFolderId: params.siteFolderId } }
              : {}),
          }),
        }
      );
      return { driveFolderId: existing.id, name: safeName };
    }

    if (Array.isArray(params.chain) && params.chain.length > 0) {
      const updatedChain = params.chain.map((n) =>
        n.id === params.siteFolderId ? { ...n, name: safeName } : n
      );
      // Already holding lock? Run single-step resolution inside lock directly
      const { folderId: rootFolderId } = await ensureDriveWorkspaceFolders();
      const resolvedFolders: Record<string, string> = {};
      for (const n of updatedChain) {
        if (n.driveFolderId) resolvedFolders[n.id] = n.driveFolderId;
      }
      let targetId = '';
      for (const n of updatedChain) {
        const res = await ensureSingleDriveFolder(accessToken, rootFolderId, n, resolvedFolders);
        resolvedFolders[n.id] = res.driveFolderId;
        if (n.id === params.siteFolderId) targetId = res.driveFolderId;
      }
      return {
        driveFolderId: targetId || resolvedFolders[params.siteFolderId],
        name: safeName,
        resolvedFolders,
      };
    }

    throw new Error('Pasta não encontrada no Google Drive para renomear.');
  });
}

export async function moveDriveFolderItem(params: {
  siteFolderId: string;
  driveFolderId?: string | null;
  name: string;
  inTrash?: boolean;
  targetParentChain?: DriveFolderNodeInput[];
}): Promise<{
  driveFolderId: string;
  parentDriveFolderId: string;
  resolvedFolders: Record<string, string>;
}> {
  return withDriveFolderSyncLock(async () => {
    const { accessToken, folderId: rootFolderId } = await ensureDriveWorkspaceFolders();
    const resolvedFolders: Record<string, string> = {};

    let targetParentDriveId = rootFolderId;
    if (Array.isArray(params.targetParentChain) && params.targetParentChain.length > 0) {
      for (const n of params.targetParentChain) {
        if (n.driveFolderId) resolvedFolders[n.id] = n.driveFolderId;
      }
      for (const n of params.targetParentChain) {
        const res = await ensureSingleDriveFolder(accessToken, rootFolderId, n, resolvedFolders);
        resolvedFolders[n.id] = res.driveFolderId;
        targetParentDriveId = res.driveFolderId;
      }
    }

    const leafParentId =
      params.targetParentChain && params.targetParentChain.length > 0
        ? params.targetParentChain[params.targetParentChain.length - 1].id
        : null;

    const ensured = await ensureSingleDriveFolder(
      accessToken,
      rootFolderId,
      {
        id: params.siteFolderId,
        name: params.name,
        parentId: leafParentId,
        driveFolderId: params.driveFolderId,
        parentDriveFolderId: targetParentDriveId,
        inTrash: params.inTrash,
      },
      resolvedFolders
    );
    resolvedFolders[params.siteFolderId] = ensured.driveFolderId;

    return {
      driveFolderId: ensured.driveFolderId,
      parentDriveFolderId: targetParentDriveId,
      resolvedFolders,
    };
  });
}

export async function setDriveFolderTrashedState(params: {
  siteFolderId: string;
  driveFolderId?: string | null;
  trashed: boolean;
  childFolders?: Array<{ id: string; driveFolderId?: string | null }>;
  childFiles?: Array<{ id: string; driveFileId?: string | null }>;
  restoreChain?: DriveFolderNodeInput[];
}): Promise<{
  driveFolderId: string | null;
  trashed: boolean;
  resolvedFolders: Record<string, string>;
}> {
  return withDriveFolderSyncLock(async () => {
    const { accessToken, folderId: rootFolderId } = await ensureDriveWorkspaceFolders();
    const resolvedFolders: Record<string, string> = {};

    // Quando restaurar da lixeira, garante que ancestrais existam e estejam fora da lixeira
    if (!params.trashed && Array.isArray(params.restoreChain) && params.restoreChain.length > 0) {
      for (const n of params.restoreChain) {
        if (n.driveFolderId) resolvedFolders[n.id] = n.driveFolderId;
      }
      for (const n of params.restoreChain) {
        const res = await ensureSingleDriveFolder(
          accessToken,
          rootFolderId,
          { ...n, inTrash: false },
          resolvedFolders
        );
        resolvedFolders[n.id] = res.driveFolderId;
      }
    }

    const folderMeta = await findDriveFolderBySiteId(
      accessToken,
      params.siteFolderId,
      resolvedFolders[params.siteFolderId] || params.driveFolderId
    );
    if (folderMeta) {
      resolvedFolders[params.siteFolderId] = folderMeta.id;
      if (folderMeta.trashed !== params.trashed) {
        await driveJsonFetch(
          accessToken,
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderMeta.id)}?fields=id,trashed`,
          {
            method: 'PATCH',
            body: JSON.stringify({ trashed: Boolean(params.trashed) }),
          }
        );
      }
    }

    for (const childF of params.childFolders || []) {
      const childMeta = await findDriveFolderBySiteId(
        accessToken,
        childF.id,
        childF.driveFolderId
      ).catch(() => null);
      if (childMeta && childMeta.trashed !== params.trashed) {
        await driveJsonFetch(
          accessToken,
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(childMeta.id)}?fields=id,trashed`,
          {
            method: 'PATCH',
            body: JSON.stringify({ trashed: Boolean(params.trashed) }),
          }
        ).catch(() => {});
      }
    }

    for (const childFile of params.childFiles || []) {
      const fileMeta = await findDriveFileBySiteOrDriveId(
        accessToken,
        childFile.id,
        childFile.driveFileId
      ).catch(() => null);
      if (fileMeta && fileMeta.trashed !== params.trashed) {
        await driveJsonFetch(
          accessToken,
          `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileMeta.id)}?fields=id,trashed`,
          {
            method: 'PATCH',
            body: JSON.stringify({ trashed: Boolean(params.trashed) }),
          }
        ).catch(() => {});
      }
    }

    return {
      driveFolderId: resolvedFolders[params.siteFolderId] || null,
      trashed: Boolean(params.trashed),
      resolvedFolders,
    };
  });
}

export async function syncDriveFileMutation(params: {
  siteFileId: string;
  driveFileId?: string | null;
  action: 'rename' | 'move' | 'trash' | 'restore';
  name?: string;
  folderChain?: DriveFolderNodeInput[];
}): Promise<{
  found: boolean;
  driveFileId: string | null;
  resolvedFolders: Record<string, string>;
}> {
  return withDriveFolderSyncLock(async () => {
    const { accessToken, folderId: rootFolderId } = await ensureDriveWorkspaceFolders();
    const resolvedFolders: Record<string, string> = {};

    const fileMeta = await findDriveFileBySiteOrDriveId(
      accessToken,
      params.siteFileId,
      params.driveFileId
    );
    if (!fileMeta) {
      return { found: false, driveFileId: null, resolvedFolders };
    }

    let targetParentDriveId = rootFolderId;
    if (Array.isArray(params.folderChain) && params.folderChain.length > 0) {
      for (const n of params.folderChain) {
        if (n.driveFolderId) resolvedFolders[n.id] = n.driveFolderId;
      }
      for (const n of params.folderChain) {
        const res = await ensureSingleDriveFolder(
          accessToken,
          rootFolderId,
          params.action === 'restore' ? { ...n, inTrash: false } : n,
          resolvedFolders
        );
        resolvedFolders[n.id] = res.driveFolderId;
        targetParentDriveId = res.driveFolderId;
      }
    }

    const patchBody: Record<string, any> = {};
    if (fileMeta.appProperties?.ptbFileId !== params.siteFileId) {
      patchBody.appProperties = { ptbFileId: params.siteFileId };
    }
    if (params.name !== undefined) {
      const safeName = String(params.name).trim() || fileMeta.name;
      if (fileMeta.name !== safeName) {
        patchBody.name = safeName;
      }
    }
    if (params.action === 'trash' && !fileMeta.trashed) {
      patchBody.trashed = true;
    } else if (params.action === 'restore' && fileMeta.trashed) {
      patchBody.trashed = false;
    }

    if (params.action === 'move' || params.action === 'restore') {
      await moveDriveItemParents(
        accessToken,
        fileMeta.id,
        fileMeta.parents,
        targetParentDriveId,
        patchBody
      );
    } else if (Object.keys(patchBody).length > 0) {
      await driveJsonFetch(
        accessToken,
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileMeta.id)}?fields=id,name,parents,trashed`,
        {
          method: 'PATCH',
          body: JSON.stringify(patchBody),
        }
      );
    }

    return {
      found: true,
      driveFileId: fileMeta.id,
      resolvedFolders,
    };
  });
}

export async function organizeDriveFoldersBatch(params: {
  folders: DriveFolderNodeInput[];
  knownDriveFolderIds?: Record<string, string>;
}): Promise<{
  rootFolderId: string;
  resolvedFolders: Record<string, string>;
  createdIds: string[];
  syncedIds: string[];
  failures: Array<{ id: string; name: string; error: string }>;
}> {
  return withDriveFolderSyncLock(async () => {
    const { accessToken, folderId: rootFolderId } = await ensureDriveWorkspaceFolders();
    const resolvedFolders: Record<string, string> = { ...(params.knownDriveFolderIds || {}) };
    const createdIds: string[] = [];
    const syncedIds: string[] = [];
    const failures: Array<{ id: string; name: string; error: string }> = [];

    for (const node of params.folders || []) {
      if (!node?.id) continue;
      if (node.driveFolderId && !resolvedFolders[node.id]) {
        resolvedFolders[node.id] = node.driveFolderId;
      }
    }

    for (const node of params.folders || []) {
      if (!node?.id) continue;
      try {
        const res = await ensureSingleDriveFolder(accessToken, rootFolderId, node, resolvedFolders);
        resolvedFolders[node.id] = res.driveFolderId;
        if (res.created) {
          createdIds.push(node.id);
        } else {
          syncedIds.push(node.id);
        }
      } catch (err: any) {
        failures.push({
          id: node.id,
          name: node.name || node.id,
          error: err?.message || 'Falha ao criar/sincronizar pasta no Drive.',
        });
      }
    }

    return {
      rootFolderId,
      resolvedFolders,
      createdIds,
      syncedIds,
      failures,
    };
  });
}

export async function organizeDriveFilesBatch(params: {
  files: Array<{
    id: string;
    name: string;
    driveFileId?: string | null;
    targetParentDriveFolderId?: string | null;
    inTrash?: boolean;
  }>;
}): Promise<{
  movedIds: string[];
  alreadyInPlaceIds: string[];
  discoveredDriveFileIds: Record<string, string>;
  skippedIds: string[];
  failures: Array<{ id: string; name: string; error: string }>;
}> {
  const { accessToken, folderId: rootFolderId } = await ensureDriveWorkspaceFolders();
  const movedIds: string[] = [];
  const alreadyInPlaceIds: string[] = [];
  const discoveredDriveFileIds: Record<string, string> = {};
  const skippedIds: string[] = [];
  const failures: Array<{ id: string; name: string; error: string }> = [];

  for (const file of params.files || []) {
    if (!file?.id) continue;
    try {
      const meta = await findDriveFileBySiteOrDriveId(accessToken, file.id, file.driveFileId);
      if (!meta) {
        if (file.driveFileId) {
          failures.push({
            id: file.id,
            name: file.name || file.id,
            error: `Arquivo com driveFileId (${file.driveFileId}) não foi encontrado no Google Drive.`,
          });
        } else {
          skippedIds.push(file.id);
        }
        continue;
      }

      if (file.driveFileId !== meta.id) {
        discoveredDriveFileIds[file.id] = meta.id;
      }

      const targetParentId = file.targetParentDriveFolderId || rootFolderId;
      const patchBody: Record<string, any> = {};
      if (meta.appProperties?.ptbFileId !== file.id) {
        patchBody.appProperties = { ptbFileId: file.id };
      }
      if (typeof file.inTrash === 'boolean' && meta.trashed !== file.inTrash) {
        patchBody.trashed = file.inTrash;
      }

      const parentChanged = await moveDriveItemParents(
        accessToken,
        meta.id,
        meta.parents,
        targetParentId,
        patchBody
      );

      if (parentChanged) {
        movedIds.push(file.id);
      } else {
        alreadyInPlaceIds.push(file.id);
      }
    } catch (err: any) {
      failures.push({
        id: file.id,
        name: file.name || file.id,
        error: err?.message || 'Erro ao mover arquivo no Google Drive.',
      });
    }
  }

  return {
    movedIds,
    alreadyInPlaceIds,
    discoveredDriveFileIds,
    skippedIds,
    failures,
  };
}
