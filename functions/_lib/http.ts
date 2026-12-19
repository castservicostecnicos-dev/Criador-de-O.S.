export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders?: Record<string, string>
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(JSON.stringify(data), { status, headers });
}

export function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}

export async function readJsonBody<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    const text = await request.text();
    if (!text) return null;
    if (text.length > 8_000_000) return null;
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

export function cleanText(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function makeId(prefix = 'id'): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${Date.now().toString(36)}-${hex}`;
}

export function makeReportNumber(dateStr: string): string {
  const cleanDate = dateStr.replace(/[^0-9]/g, '').slice(0, 8) || '00000000';
  const rand = new Uint8Array(2);
  crypto.getRandomValues(rand);
  const suffix = Array.from(rand, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `ALV-${cleanDate}-${suffix}`;
}

export function isValidDataImage(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (!value) return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

export function cleanHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

export function calcDurationText(abertura: string, fechamento: string): string {
  const m1 = /^(\d{2}):(\d{2})$/.exec(abertura);
  const m2 = /^(\d{2}):(\d{2})$/.exec(fechamento);
  if (!m1 || !m2) return '0min';
  let start = parseInt(m1[1], 10) * 60 + parseInt(m1[2], 10);
  let end = parseInt(m2[1], 10) * 60 + parseInt(m2[2], 10);
  if (end < start) end += 24 * 60;
  const diff = end - start;
  const h = Math.floor(diff / 60);
  const min = diff % 60;
  if (h === 0) return `${min}min`;
  if (min === 0) return `${h}h`;
  return `${h}h ${String(min).padStart(2, '0')}min`;
}

export function verifyCsrfHeader(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (request.headers.get('Authorization')?.startsWith('Bearer ')) return true;
  const xrw = request.headers.get('X-Requested-With');
  if (xrw === 'ALVO') return true;
  const origin = request.headers.get('Origin');
  const host = request.headers.get('X-Forwarded-Host') || request.headers.get('Host');
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}
