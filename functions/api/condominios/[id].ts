import type { CFContext } from '../../_lib/env';
import { requireAuth } from '../../_lib/auth';
import { cleanText, errorResponse, jsonResponse, readJsonBody } from '../../_lib/http';

export async function onRequestPut({ request, env, params }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const id = cleanText(params.id, 80);
  if (!id) return errorResponse('ID inválido.', 400);

  const body = await readJsonBody<{ nome?: string; sindico?: string; zelador?: string }>(request);
  const nome = cleanText(body?.nome, 140);
  const sindico = cleanText(body?.sindico, 140);
  const zelador = cleanText(body?.zelador, 140);
  if (!nome) return errorResponse('Informe o nome do condomínio/posto.', 400);

  const now = new Date().toISOString();
  try {
    const res = await env.DB.prepare(
      'UPDATE condominios SET nome = ?, sindico = ?, zelador = ?, updated_at = ? WHERE id = ?'
    )
      .bind(nome, sindico, zelador, now, id)
      .run();
    if (!res.meta?.changes) return errorResponse('Condomínio não encontrado.', 404);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      return errorResponse('Já existe outro condomínio com esse nome.', 409);
    }
    return errorResponse('Erro ao atualizar condomínio.', 500);
  }

  const row = await env.DB.prepare(
    'SELECT id, nome, sindico, zelador, created_at, updated_at FROM condominios WHERE id = ?'
  )
    .bind(id)
    .first();
  return jsonResponse({ condominio: row });
}

export async function onRequestDelete({ request, env, params }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const id = cleanText(params.id, 80);
  if (!id) return errorResponse('ID inválido.', 400);

  const res = await env.DB.prepare('DELETE FROM condominios WHERE id = ?').bind(id).run();
  if (!res.meta?.changes) return errorResponse('Condomínio não encontrado.', 404);
  return jsonResponse({ ok: true });
}
