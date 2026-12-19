import type { CFContext } from '../../_lib/env';
import { requireAuth } from '../../_lib/auth';
import { cleanText, errorResponse, jsonResponse, makeId, readJsonBody } from '../../_lib/http';

export async function onRequestGet({ request, env }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const url = new URL(request.url);
  const empresaId = cleanText(url.searchParams.get('empresa_id'), 80);

  const stmt = empresaId
    ? env.DB.prepare(
        'SELECT id, empresa_id, nome, sindico, zelador, created_at, updated_at FROM condominios WHERE empresa_id = ? ORDER BY nome COLLATE NOCASE ASC'
      ).bind(empresaId)
    : env.DB.prepare(
        'SELECT id, empresa_id, nome, sindico, zelador, created_at, updated_at FROM condominios ORDER BY nome COLLATE NOCASE ASC'
      );

  const { results } = await stmt.all();
  return jsonResponse({ condominios: results });
}

export async function onRequestPost({ request, env }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const body = await readJsonBody<{
    id?: string;
    empresa_id?: string;
    nome?: string;
    sindico?: string;
    zelador?: string;
  }>(request);
  const empresaId = cleanText(body?.empresa_id, 80) || 'emp-alvo';
  const nome = cleanText(body?.nome, 140);
  const sindico = cleanText(body?.sindico, 140);
  const zelador = cleanText(body?.zelador, 140);

  if (!nome) return errorResponse('Informe o nome do condomínio/posto.', 400);

  const id = cleanText(body?.id, 80) || makeId('posto');
  const now = new Date().toISOString();

  try {
    await env.DB.prepare(
      'INSERT INTO condominios (id, empresa_id, nome, sindico, zelador, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
      .bind(id, empresaId, nome, sindico, zelador, now, now)
      .run();
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      return errorResponse('Já existe um condomínio cadastrado com esse nome nesta empresa.', 409);
    }
    return errorResponse('Erro ao cadastrar condomínio.', 500);
  }

  return jsonResponse(
    {
      condominio: {
        id,
        empresa_id: empresaId,
        nome,
        sindico,
        zelador,
        created_at: now,
        updated_at: now,
      },
    },
    201
  );
}
