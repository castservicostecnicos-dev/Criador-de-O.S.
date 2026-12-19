import type { CFContext } from '../../_lib/env';
import { requireAuth } from '../../_lib/auth';
import { cleanText, errorResponse, jsonResponse } from '../../_lib/http';

export async function onRequestGet({ request, env, params }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const id = cleanText(params.id, 80);
  const row = await env.DB.prepare('SELECT * FROM relatorios WHERE id = ?')
    .bind(id)
    .first<Record<string, unknown>>();
  if (!row) return errorResponse('Relatório não encontrado.', 404);

  let tipos: string[] = [];
  try {
    const parsed = JSON.parse(String(row.tipos_servico || '[]'));
    if (Array.isArray(parsed)) tipos = parsed.map((v) => String(v));
  } catch {
    tipos = [];
  }
  return jsonResponse({ relatorio: { ...row, tipos_servico: tipos } });
}

export async function onRequestDelete({ request, env, params }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const id = cleanText(params.id, 80);
  const res = await env.DB.prepare('DELETE FROM relatorios WHERE id = ?').bind(id).run();
  if (!res.meta?.changes) return errorResponse('Relatório não encontrado.', 404);
  return jsonResponse({ ok: true });
}
