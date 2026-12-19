import type { CFContext } from '../../_lib/env';
import { requireAuth } from '../../_lib/auth';
import {
  calcDurationText,
  cleanHexColor,
  cleanText,
  errorResponse,
  isValidDataImage,
  jsonResponse,
  makeId,
  makeReportNumber,
  readJsonBody,
} from '../../_lib/http';

const VALID_MODALIDADES = new Set(['REMOTA', 'PRESENCIAL', 'HIBRIDA']);
const VALID_ACOMPANHOU = new Set(['sindico', 'zelador', 'portaria']);

function parseRow(row: Record<string, unknown>) {
  let tipos: string[] = [];
  try {
    const parsed = JSON.parse(String(row.tipos_servico || '[]'));
    if (Array.isArray(parsed)) tipos = parsed.map((v) => String(v));
  } catch {
    tipos = [];
  }
  return { ...row, tipos_servico: tipos };
}

export async function onRequestGet({ request, env }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const url = new URL(request.url);
  const empresaId = cleanText(url.searchParams.get('empresa_id'), 80);

  const stmt = empresaId
    ? env.DB.prepare(
        'SELECT * FROM relatorios WHERE empresa_id = ? ORDER BY data_servico DESC, created_at DESC LIMIT 250'
      ).bind(empresaId)
    : env.DB.prepare(
        'SELECT * FROM relatorios ORDER BY data_servico DESC, created_at DESC LIMIT 250'
      );

  const { results } = await stmt.all<Record<string, unknown>>();
  return jsonResponse({ relatorios: results.map(parseRow) });
}

export async function onRequestPost({ request, env }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const body = await readJsonBody<Record<string, unknown>>(request);
  if (!body) return errorResponse('Dados do relatório inválidos.', 400);

  const clientId = cleanText(body.client_id, 100) || null;
  const empresaId = cleanText(body.empresa_id, 80) || 'emp-alvo';
  const dataServico = cleanText(body.data_servico, 12);
  const condominioId = cleanText(body.condominio_id, 80) || null;
  const condominioNome = cleanText(body.condominio_nome, 140);
  const tecnicoId = cleanText(body.tecnico_id, 80) || null;
  const tecnicoNome = cleanText(body.tecnico_nome, 140);
  const ajudanteId = cleanText(body.ajudante_id, 80) || null;
  const ajudanteNome = cleanText(body.ajudante_nome, 140);
  const acompanhouTipo = cleanText(body.acompanhou_tipo, 20);
  const acompanhouNome =
    acompanhouTipo === 'portaria' ? 'Portaria' : cleanText(body.acompanhou_nome, 140);
  const horaAbertura = cleanText(body.hora_abertura, 10);
  const horaFechamento = cleanText(body.hora_fechamento, 10);
  const modalidade = cleanText(body.modalidade, 20);
  const descricao = cleanText(body.descricao, 4000);

  if (!dataServico || !condominioNome || !tecnicoNome) {
    return errorResponse('Preencha data, condomínio/posto e técnico.', 400);
  }
  if (!VALID_ACOMPANHOU.has(acompanhouTipo)) {
    return errorResponse('Informe quem acompanhou o serviço.', 400);
  }
  if (!VALID_MODALIDADES.has(modalidade)) {
    return errorResponse('Tipo de atendimento inválido.', 400);
  }

  const tiposRaw = Array.isArray(body.tipos_servico) ? body.tipos_servico : [];
  const tiposServico = tiposRaw
    .map((t) => cleanText(t, 50))
    .filter(Boolean)
    .slice(0, 12);

  const fotoAntes = isValidDataImage(body.foto_antes) ? body.foto_antes : null;
  const fotoDepois = isValidDataImage(body.foto_depois) ? body.foto_depois : null;
  const assinaturaTecnico = isValidDataImage(body.assinatura_tecnico) ? body.assinatura_tecnico : null;
  const assinaturaCliente = isValidDataImage(body.assinatura_cliente) ? body.assinatura_cliente : null;

  // Snapshot da identidade visual da empresa no momento da emissão
  const empRow = await env.DB.prepare('SELECT * FROM empresas WHERE id = ?')
    .bind(empresaId)
    .first<Record<string, unknown>>();

  const empresaNome = cleanText(body.empresa_nome, 120) || String(empRow?.nome_fantasia || 'ALVO');
  const empresaSubtitulo = cleanText(body.empresa_subtitulo, 120) || String(empRow?.subtitulo || '');
  const empresaRazao = cleanText(body.empresa_razao_social, 180) || String(empRow?.razao_social || '');
  const empresaCnpj = cleanText(body.empresa_cnpj, 30) || String(empRow?.cnpj || '');
  const empresaTelefone = cleanText(body.empresa_telefone, 40) || String(empRow?.telefone || '');
  const empresaEmail = cleanText(body.empresa_email, 120) || String(empRow?.email || '');
  const empresaEndereco = cleanText(body.empresa_endereco, 240) || String(empRow?.endereco || '');
  const empresaTituloDoc =
    cleanText(body.empresa_titulo_doc, 80) || String(empRow?.titulo_documento || 'RELATÓRIO TÉCNICO');
  const empresaTextoValidade =
    cleanText(body.empresa_texto_validade, 160) ||
    String(empRow?.texto_validade || 'Válido como comprovante de serviço');
  const empresaLogo = isValidDataImage(body.empresa_logo)
    ? body.empresa_logo
    : isValidDataImage(empRow?.logo_data_url)
    ? empRow.logo_data_url
    : null;
  const empresaCorTopo = cleanHexColor(body.empresa_cor_topo ?? empRow?.cor_topo, '#0A0A0A');
  const empresaCorPrimaria = cleanHexColor(body.empresa_cor_primaria ?? empRow?.cor_primaria, '#D91B23');
  const empresaCorSecundaria = cleanHexColor(
    body.empresa_cor_secundaria ?? empRow?.cor_secundaria,
    '#0F2942'
  );

  const duracaoTexto = calcDurationText(horaAbertura, horaFechamento);
  const now = new Date().toISOString();
  const id = makeId('rel');
  const numero = cleanText(body.numero, 40) || makeReportNumber(dataServico);
  const emitidoEm = cleanText(body.emitido_em, 40) || now;

  if (clientId) {
    const existing = await env.DB.prepare('SELECT * FROM relatorios WHERE client_id = ?')
      .bind(clientId)
      .first<Record<string, unknown>>();
    if (existing) {
      return jsonResponse({ relatorio: parseRow(existing), duplicate: true }, 200);
    }
  }

  await env.DB.prepare(
    `INSERT INTO relatorios (
      id, client_id, empresa_id, numero, data_servico, condominio_id, condominio_nome,
      tecnico_id, tecnico_nome, ajudante_id, ajudante_nome,
      acompanhou_tipo, acompanhou_nome, hora_abertura, hora_fechamento,
      duracao_texto, modalidade, tipos_servico, descricao,
      foto_antes, foto_depois, assinatura_tecnico, assinatura_cliente,
      emitido_em,
      empresa_nome, empresa_subtitulo, empresa_razao_social, empresa_cnpj,
      empresa_telefone, empresa_email, empresa_endereco,
      empresa_titulo_doc, empresa_texto_validade, empresa_logo,
      empresa_cor_topo, empresa_cor_primaria, empresa_cor_secundaria,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      clientId,
      empresaId,
      numero,
      dataServico,
      condominioId,
      condominioNome,
      tecnicoId,
      tecnicoNome,
      ajudanteId,
      ajudanteNome,
      acompanhouTipo,
      acompanhouNome,
      horaAbertura,
      horaFechamento,
      duracaoTexto,
      modalidade,
      JSON.stringify(tiposServico),
      descricao,
      fotoAntes,
      fotoDepois,
      assinaturaTecnico,
      assinaturaCliente,
      emitidoEm,
      empresaNome,
      empresaSubtitulo,
      empresaRazao,
      empresaCnpj,
      empresaTelefone,
      empresaEmail,
      empresaEndereco,
      empresaTituloDoc,
      empresaTextoValidade,
      empresaLogo,
      empresaCorTopo,
      empresaCorPrimaria,
      empresaCorSecundaria,
      now,
      now
    )
    .run();

  const saved = {
    id,
    client_id: clientId,
    empresa_id: empresaId,
    numero,
    data_servico: dataServico,
    condominio_id: condominioId,
    condominio_nome: condominioNome,
    tecnico_id: tecnicoId,
    tecnico_nome: tecnicoNome,
    ajudante_id: ajudanteId,
    ajudante_nome: ajudanteNome,
    acompanhou_tipo: acompanhouTipo,
    acompanhou_nome: acompanhouNome,
    hora_abertura: horaAbertura,
    hora_fechamento: horaFechamento,
    duracao_texto: duracaoTexto,
    modalidade,
    tipos_servico: tiposServico,
    descricao,
    foto_antes: fotoAntes,
    foto_depois: fotoDepois,
    assinatura_tecnico: assinaturaTecnico,
    assinatura_cliente: assinaturaCliente,
    emitido_em: emitidoEm,
    empresa_nome: empresaNome,
    empresa_subtitulo: empresaSubtitulo,
    empresa_razao_social: empresaRazao,
    empresa_cnpj: empresaCnpj,
    empresa_telefone: empresaTelefone,
    empresa_email: empresaEmail,
    empresa_endereco: empresaEndereco,
    empresa_titulo_doc: empresaTituloDoc,
    empresa_texto_validade: empresaTextoValidade,
    empresa_logo: empresaLogo,
    empresa_cor_topo: empresaCorTopo,
    empresa_cor_primaria: empresaCorPrimaria,
    empresa_cor_secundaria: empresaCorSecundaria,
    created_at: now,
    updated_at: now,
  };

  return jsonResponse({ relatorio: saved }, 201);
}
