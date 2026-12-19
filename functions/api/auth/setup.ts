import type { CFContext } from '../../_lib/env';
import {
  buildSessionCookie,
  getAuthConfig,
  hashPasswordPbkdf2,
  issueSessionToken,
  setStoredPasswordHash,
} from '../../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody, verifyCsrfHeader } from '../../_lib/http';

export async function onRequestPost({ request, env }: CFContext): Promise<Response> {
  if (!verifyCsrfHeader(request)) return errorResponse('Requisição não autorizada.', 403);
  const cfg = await getAuthConfig(env);
  if (!cfg.needsSetup) {
    return errorResponse('A senha de acesso já está configurada.', 409);
  }
  const body = await readJsonBody<{ password?: string }>(request);
  const password = typeof body?.password === 'string' ? body.password.trim() : '';
  if (password.length < 4 || password.length > 100) {
    return errorResponse('A senha deve ter entre 4 e 100 caracteres.', 400);
  }

  const hash = await hashPasswordPbkdf2(password);
  await setStoredPasswordHash(env, hash);

  const token = await issueSessionToken(env);
  return jsonResponse(
    { ok: true, token },
    201,
    { 'Set-Cookie': buildSessionCookie(token) }
  );
}
