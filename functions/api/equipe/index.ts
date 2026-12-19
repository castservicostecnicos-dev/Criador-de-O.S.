import type { CFContext } from '../../_lib/env';
import { requireAuth } from '../../_lib/auth';
import { cleanText, errorResponse, jsonResponse, makeId, readJsonBody } from '../../_lib/http';

const VALID_FUNCOES = new Set(['tecnico', 'ajudante', 'ambos']);

export async function onRequestGet({ request, env }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const url = new URL(request.url);
  const empresaId = cleanText(url.searchParams.get('empresa_id'), 80);

  const stmt = empresaId
    ? env.DB.prepare(
        'SELECT id, empresa_id, nome, funcao, ativo, created_at, updated_at FROM equipe WHERE empresa_id = ? ORDER BY nome COLLATE NOCASE ASC'
      ).bind(empresaId)
    : env.DB.prepare(
        'SELECT id, empresa_id, nome, funcao, ativo, created_at, updated_at FROM equipe ORDER BY nome COLLATE NOCASE ASC'
      );

  const { results } = await stmt.all();
  return jsonResponse({ equipe: results });
}

export async function onRequestPost({ request, env }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const body = await readJsonBody<{
    id?: string;
    empresa_id?: string;
    nome?: string;
    funcao?: string;
  }>(request);
  const empresaId = cleanText(body?.empresa_id, 80) || 'emp-alvo';
  const nome = cleanText(body?.nome, 140);
  const funcao = cleanText(body?.funcao, 20) || 'tecnico';

  if (!nome) return errorResponse('Informe o nome do profissional.', 400);
  if (!VALID_FUNCOES.has(funcao)) return errorResponse('Função inválida.', 400);

  const id = cleanText(body?.id, 80) || makeId('eq');
  const now = new Date().toISOString();

  await env.DB.prepare(
    'INSERT INTO equipe (id, empresa_id, nome, funcao, ativo, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)'
  )
    .bind(id, empresaId, nome, funcao, now, now)
    .run();

  return jsonResponse(
    {
      membro: {
        id,
        empresa_id: empresaId,
        nome,
        funcao,
        ativo: 1,
        created_at: now,
        updated_at: now,
      },
    },
    201
  );
}
