import type { CFContext } from '../../../_lib/env';
import { requireAuth } from '../../../_lib/auth';
import { cleanText, errorResponse, jsonResponse, readJsonBody } from '../../../_lib/http';

export async function onRequestPatch({ request, env, params }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const id = cleanText(params.id, 80);
  if (!id) return errorResponse('ID inválido.', 400);

  const body = await readJsonBody<{ tipo?: string; nome?: string }>(request);
  const tipo = body?.tipo === 'sindico' || body?.tipo === 'zelador' ? body.tipo : null;
  const nome = cleanText(body?.nome, 140);

  if (!tipo) return errorResponse('Cargo inválido. Use síndico ou zelador.', 400);
  if (!nome) return errorResponse('Informe o nome da pessoa.', 400);

  const now = new Date().toISOString();
  const stmt =
    tipo === 'sindico'
      ? env.DB.prepare('UPDATE condominios SET sindico = ?, updated_at = ? WHERE id = ?').bind(nome, now, id)
      : env.DB.prepare('UPDATE condominios SET zelador = ?, updated_at = ? WHERE id = ?').bind(nome, now, id);

  const res = await stmt.run();
  if (!res.meta?.changes) return errorResponse('Condomínio não encontrado.', 404);

  const row = await env.DB.prepare(
    'SELECT id, nome, sindico, zelador, created_at, updated_at FROM condominios WHERE id = ?'
  )
    .bind(id)
    .first();
  return jsonResponse({ condominio: row });
}
