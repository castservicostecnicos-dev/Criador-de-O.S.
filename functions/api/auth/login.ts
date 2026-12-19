import type { CFContext } from '../../_lib/env';
import {
  buildSessionCookie,
  getAuthConfig,
  issueSessionToken,
  verifyAppPassword,
} from '../../_lib/auth';
import { errorResponse, jsonResponse, readJsonBody, verifyCsrfHeader } from '../../_lib/http';

export async function onRequestPost({ request, env }: CFContext): Promise<Response> {
  if (!verifyCsrfHeader(request)) return errorResponse('Requisição não autorizada.', 403);
  const cfg = await getAuthConfig(env);
  if (cfg.needsSetup) {
    return errorResponse('Defina a senha inicial da equipe antes de entrar.', 409);
  }
  const body = await readJsonBody<{ password?: string }>(request);
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!password) return errorResponse('Informe a senha de acesso.', 400);

  const ok = await verifyAppPassword(env, password);
  if (!ok) return errorResponse('Senha incorreta.', 401);

  const token = await issueSessionToken(env);
  return jsonResponse(
    { ok: true, token },
    200,
    { 'Set-Cookie': buildSessionCookie(token) }
  );
}
