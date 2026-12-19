import type { Env } from './env';
import { errorResponse, verifyCsrfHeader } from './http';

const SESSION_COOKIE = 'alvo_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 dias por aparelho
const PASSWORD_KEY = 'admin_password_hash';

const encoder = new TextEncoder();

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.length % 2 === 0 ? hex : '0' + hex;
  const buffer = new ArrayBuffer(clean.length / 2);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function base64UrlEncode(input: string): string {
  return btoa(input).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? '' : '='.repeat(4 - (input.length % 4));
  return atob(input.replace(/-/g, '+').replace(/_/g, '/') + pad);
}

export async function sha256Bytes(text: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return new Uint8Array(digest);
}

export async function hashPasswordPbkdf2(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return `${toHex(salt)}:${toHex(bits)}`;
}

export async function verifyPasswordPbkdf2(password: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex] = stored.split(':');
  if (!saltHex || !hashHex) return false;
  const salt = fromHex(saltHex);
  const expected = fromHex(hashHex);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return timingSafeEqual(new Uint8Array(bits), expected);
}

async function getStoredPasswordHash(env: Env): Promise<string | null> {
  try {
    const row = await env.DB.prepare('SELECT value FROM app_config WHERE key = ?')
      .bind(PASSWORD_KEY)
      .first<{ value: string }>();
    return row?.value || null;
  } catch {
    return null;
  }
}

export async function setStoredPasswordHash(env: Env, hash: string): Promise<void> {
  const now = new Date().toISOString();
  await env.DB.prepare(
    'INSERT INTO app_config (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO NOTHING'
  )
    .bind(PASSWORD_KEY, hash, now)
    .run();
}

export async function getAuthConfig(env: Env): Promise<{
  envPasswordConfigured: boolean;
  hasStoredHash: boolean;
  needsSetup: boolean;
}> {
  const envPass = (env.APP_PASSWORD || '').trim();
  const envPasswordConfigured = envPass.length > 0;
  const storedHash = envPasswordConfigured ? null : await getStoredPasswordHash(env);
  const hasStoredHash = Boolean(storedHash);
  return {
    envPasswordConfigured,
    hasStoredHash,
    needsSetup: !envPasswordConfigured && !hasStoredHash,
  };
}

export async function verifyAppPassword(env: Env, candidate: string): Promise<boolean> {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  const envPass = (env.APP_PASSWORD || '').trim();
  if (envPass.length > 0) {
    const [a, b] = await Promise.all([sha256Bytes(trimmed), sha256Bytes(envPass)]);
    return timingSafeEqual(a, b);
  }
  const stored = await getStoredPasswordHash(env);
  if (!stored) return false;
  return verifyPasswordPbkdf2(trimmed, stored);
}

async function getSigningSecret(env: Env): Promise<string> {
  const explicit = (env.SESSION_SECRET || '').trim();
  if (explicit) return explicit;
  const envPass = (env.APP_PASSWORD || '').trim();
  if (envPass) {
    const d = await sha256Bytes(`alvo-session-key::${envPass}`);
    return toHex(d);
  }
  const stored = await getStoredPasswordHash(env);
  if (stored) {
    const d = await sha256Bytes(`alvo-session-key::${stored}`);
    return toHex(d);
  }
  throw new Error('Sessão não configurada.');
}

async function signPayload(payloadB64: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  return toHex(sig);
}

export async function issueSessionToken(env: Env): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS;
  const nonceBytes = new Uint8Array(12);
  crypto.getRandomValues(nonceBytes);
  const payload = JSON.stringify({ role: 'team', exp, n: toHex(nonceBytes) });
  const payloadB64 = base64UrlEncode(payload);
  const secret = await getSigningSecret(env);
  const sig = await signPayload(payloadB64, secret);
  return `${payloadB64}.${sig}`;
}

export async function verifySessionToken(env: Env, token: string): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigHex] = parts;
  if (!payloadB64 || !sigHex) return false;
  try {
    const secret = await getSigningSecret(env);
    const expectedSig = await signPayload(payloadB64, secret);
    if (!timingSafeEqual(fromHex(sigHex), fromHex(expectedSig))) return false;
    const payload = JSON.parse(base64UrlDecode(payloadB64)) as { exp?: number };
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}

export function extractTokenFromRequest(request: Request): string | null {
  const auth = request.headers.get('Authorization');
  if (auth?.startsWith('Bearer ')) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  const cookieHeader = request.headers.get('Cookie') || '';
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const name = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (name === SESSION_COOKIE && val) return decodeURIComponent(val);
  }
  return null;
}

export function buildSessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function buildClearSessionCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export async function requireAuth(request: Request, env: Env): Promise<Response | null> {
  if (!verifyCsrfHeader(request)) {
    return errorResponse('Requisição não autorizada.', 403);
  }
  const token = extractTokenFromRequest(request);
  if (!token) return errorResponse('Acesso não autenticado. Faça login novamente.', 401);
  const ok = await verifySessionToken(env, token);
  if (!ok) return errorResponse('Sessão expirada. Digite a senha novamente.', 401);
  return null;
}
