import type { CFContext } from '../../_lib/env';
import { requireAuth } from '../../_lib/auth';
import { cleanText, errorResponse, jsonResponse, readJsonBody } from '../../_lib/http';

const VALID_FUNCOES = new Set(['tecnico', 'ajudante', 'ambos']);

export async function onRequestPut({ request, env, params }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const id = cleanText(params.id, 80);
  if (!id) return errorResponse('ID inválido.', 400);

  const body = await readJsonBody<{ nome?: string; funcao?: string; ativo?: number }>(request);
  const nome = cleanText(body?.nome, 140);
  const funcao = cleanText(body?.funcao, 20) || 'tecnico';
  const ativo = body?.ativo === 0 ? 0 : 1;

  if (!nome) return errorResponse('Informe o nome do profissional.', 400);
  if (!VALID_FUNCOES.has(funcao)) return errorResponse('Função inválida.', 400);

  const now = new Date().toISOString();
  const res = await env.DB.prepare(
    'UPDATE equipe SET nome = ?, funcao = ?, ativo = ?, updated_at = ? WHERE id = ?'
  )
    .bind(nome, funcao, ativo, now, id)
    .run();
  if (!res.meta?.changes) return errorResponse('Profissional não encontrado.', 404);

  const row = await env.DB.prepare(
    'SELECT id, nome, funcao, ativo, created_at, updated_at FROM equipe WHERE id = ?'
  )
    .bind(id)
    .first();
  return jsonResponse({ membro: row });
}

export async function onRequestDelete({ request, env, params }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const id = cleanText(params.id, 80);
  if (!id) return errorResponse('ID inválido.', 400);

  const res = await env.DB.prepare('DELETE FROM equipe WHERE id = ?').bind(id).run();
  if (!res.meta?.changes) return errorResponse('Profissional não encontrado.', 404);
  return jsonResponse({ ok: true });
}
