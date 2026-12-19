import type { CFContext } from '../../_lib/env';
import { requireAuth } from '../../_lib/auth';
import {
  cleanHexColor,
  cleanText,
  errorResponse,
  isValidDataImage,
  jsonResponse,
  makeId,
  readJsonBody,
} from '../../_lib/http';

export async function onRequestGet({ request, env }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const { results } = await env.DB.prepare(
    'SELECT * FROM empresas ORDER BY padrao DESC, nome_fantasia COLLATE NOCASE ASC'
  ).all();
  return jsonResponse({ empresas: results });
}

export async function onRequestPost({ request, env }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const body = await readJsonBody<Record<string, unknown>>(request);
  if (!body) return errorResponse('Dados inválidos.', 400);

  const nomeFantasia = cleanText(body.nome_fantasia, 120);
  if (!nomeFantasia) return errorResponse('Informe o nome da empresa.', 400);

  const id = cleanText(body.id, 80) || makeId('emp');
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

  await env.DB.prepare(
    `INSERT INTO empresas (
      id, nome_fantasia, subtitulo, razao_social, cnpj, telefone, email, endereco,
      titulo_documento, texto_validade, logo_data_url,
      cor_topo, cor_primaria, cor_secundaria, ativo, padrao, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
  )
    .bind(
      id,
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
      now
    )
    .run();

  return jsonResponse(
    {
      empresa: {
        id,
        nome_fantasia: nomeFantasia,
        subtitulo,
        razao_social: razaoSocial,
        cnpj,
        telefone,
        email,
        endereco,
        titulo_documento: tituloDocumento,
        texto_validade: textoValidade,
        logo_data_url: logoDataUrl,
        cor_topo: corTopo,
        cor_primaria: corPrimaria,
        cor_secundaria: corSecundaria,
        ativo: 1,
        padrao,
        created_at: now,
        updated_at: now,
      },
    },
    201
  );
}
