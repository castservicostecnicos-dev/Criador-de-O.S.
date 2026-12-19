import type { CFContext } from '../../_lib/env';
import { requireAuth } from '../../_lib/auth';
import {
  cleanHexColor,
  cleanText,
  errorResponse,
  isValidDataImage,
  jsonResponse,
  readJsonBody,
} from '../../_lib/http';

export async function onRequestPut({ request, env, params }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const id = cleanText(params.id, 80);
  if (!id) return errorResponse('ID inválido.', 400);

  const body = await readJsonBody<Record<string, unknown>>(request);
  if (!body) return errorResponse('Dados inválidos.', 400);

  const nomeFantasia = cleanText(body.nome_fantasia, 120);
  if (!nomeFantasia) return errorResponse('Informe o nome da empresa.', 400);

  const subtitulo = cleanText(body.subtitulo, 120);
  const razaoSocial = cleanText(body.razao_social, 180);
  const cnpj = cleanText(body.cnpj, 30);
  const telefone = cleanText(body.telefone, 40);
  const email = cleanText(body.email, 120);
  const endereco = cleanText(body.endereco, 240);
  const tituloDocumento = cleanText(body.titulo_documento, 80) || 'RELATÓRIO TÉCNICO';
  const textoValidade = cleanText(body.texto_validade, 160) || 'Válido como comprovante de serviço';
  const logoDataUrl = isValidDataImage(body.logo_data_url) ? body.logo_data_url : null;
  const corTopo = cleanHexColor(body.cor_topo, '#0A0A0A');
  const corPrimaria = cleanHexColor(body.cor_primaria, '#D91B23');
  const corSecundaria = cleanHexColor(body.cor_secundaria, '#0F2942');
  const padrao = body.padrao ? 1 : 0;
  const now = new Date().toISOString();

  if (padrao === 1) {
    await env.DB.prepare('UPDATE empresas SET padrao = 0').run();
  }

  const res = await env.DB.prepare(
    `UPDATE empresas SET
      nome_fantasia = ?, subtitulo = ?, razao_social = ?, cnpj = ?,
      telefone = ?, email = ?, endereco = ?, titulo_documento = ?,
      texto_validade = ?, logo_data_url = ?, cor_topo = ?, cor_primaria = ?,
      cor_secundaria = ?, padrao = ?, updated_at = ?
     WHERE id = ?`
  )
    .bind(
      nomeFantasia,
      subtitulo,
      razaoSocial,
      cnpj,
      telefone,
      email,
      endereco,
      tituloDocumento,
      textoValidade,
      logoDataUrl,
      corTopo,
      corPrimaria,
      corSecundaria,
      padrao,
      now,
      id
    )
    .run();

  if (!res.meta?.changes) return errorResponse('Empresa não encontrada.', 404);

  const row = await env.DB.prepare('SELECT * FROM empresas WHERE id = ?').bind(id).first();
  return jsonResponse({ empresa: row });
}

export async function onRequestDelete({ request, env, params }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const id = cleanText(params.id, 80);
  if (!id) return errorResponse('ID inválido.', 400);

  const countRow = await env.DB.prepare('SELECT COUNT(*) AS total FROM empresas').first<{
    total: number;
  }>();
  if (Number(countRow?.total || 0) <= 1) {
    return errorResponse('Mantenha pelo menos uma empresa cadastrada.', 400);
  }

  const res = await env.DB.prepare('DELETE FROM empresas WHERE id = ?').bind(id).run();
  if (!res.meta?.changes) return errorResponse('Empresa não encontrada.', 404);

  // Garante que sempre exista uma empresa padrão
  const hasDefault = await env.DB.prepare('SELECT id FROM empresas WHERE padrao = 1 LIMIT 1').first();
  if (!hasDefault) {
    const first = await env.DB.prepare('SELECT id FROM empresas ORDER BY created_at ASC LIMIT 1').first<{ id: string }>();
    if (first?.id) {
      await env.DB.prepare('UPDATE empresas SET padrao = 1 WHERE id = ?').bind(first.id).run();
    }
  }

  return jsonResponse({ ok: true });
}
