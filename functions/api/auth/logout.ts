import type { CFContext } from '../../_lib/env';
import { buildClearSessionCookie } from '../../_lib/auth';
import { jsonResponse } from '../../_lib/http';

export async function onRequestPost(_ctx: CFContext): Promise<Response> {
  return jsonResponse({ ok: true }, 200, { 'Set-Cookie': buildClearSessionCookie() });
}
