import type { CFContext } from '../_lib/env';
import { requireAuth } from '../_lib/auth';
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
} from '../_lib/http';

interface SyncOp {
  opId: string;
  type:
    | 'create_relatorio'
    | 'delete_relatorio'
    | 'upsert_condominio'
    | 'patch_acompanhante'
    | 'upsert_equipe'
    | 'upsert_empresa';
  payload: Record<string, unknown>;
}

const VALID_MODALIDADES = new Set(['REMOTA', 'PRESENCIAL', 'HIBRIDA']);
const VALID_ACOMPANHOU = new Set(['sindico', 'zelador', 'portaria']);
const VALID_FUNCOES = new Set(['tecnico', 'ajudante', 'ambos']);

export async function onRequestPost({ request, env }: CFContext): Promise<Response> {
  const denied = await requireAuth(request, env);
  if (denied) return denied;

  const body = await readJsonBody<{ ops?: SyncOp[] }>(request);
  if (!body || !Array.isArray(body.ops)) {
    return errorResponse('Lote de sincronização inválido.', 400);
  }

  const processed: string[] = [];
  const failed: { opId: string; error: string }[] = [];
  const now = new Date().toISOString();

  for (const op of body.ops.slice(0, 50)) {
    const p = op.payload || {};
    try {
      if (op.type === 'upsert_empresa') {
        const id = cleanText(p.id, 80) || makeId('emp');
        const nomeFantasia = cleanText(p.nome_fantasia, 120);
        if (!nomeFantasia) throw new Error('Nome da empresa ausente.');
        await env.DB.prepare(
          `INSERT INTO empresas (
            id, nome_fantasia, subtitulo, razao_social, cnpj, telefone, email, endereco,
            titulo_documento, texto_validade, logo_data_url,
            cor_topo, cor_primaria, cor_secundaria, ativo, padrao, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            nome_fantasia = excluded.nome_fantasia,
            subtitulo = excluded.subtitulo,
            razao_social = excluded.razao_social,
            cnpj = excluded.cnpj,
            telefone = excluded.telefone,
            email = excluded.email,
            endereco = excluded.endereco,
            titulo_documento = excluded.titulo_documento,
            texto_validade = excluded.texto_validade,
            logo_data_url = excluded.logo_data_url,
            cor_topo = excluded.cor_topo,
            cor_primaria = excluded.cor_primaria,
            cor_secundaria = excluded.cor_secundaria,
            padrao = excluded.padrao,
            updated_at = excluded.updated_at`
        )
          .bind(
            id,
            nomeFantasia,
            cleanText(p.subtitulo, 120),
            cleanText(p.razao_social, 180),
            cleanText(p.cnpj, 30),
            cleanText(p.telefone, 40),
            cleanText(p.email, 120),
            cleanText(p.endereco, 240),
            cleanText(p.titulo_documento, 80) || 'RELATÓRIO TÉCNICO',
            cleanText(p.texto_validade, 160) || 'Válido como comprovante de serviço',
            isValidDataImage(p.logo_data_url) ? p.logo_data_url : null,
            cleanHexColor(p.cor_topo, '#0A0A0A'),
            cleanHexColor(p.cor_primaria, '#D91B23'),
            cleanHexColor(p.cor_secundaria, '#0F2942'),
            p.padrao ? 1 : 0,
            now,
            now
          )
          .run();
      } else if (op.type === 'upsert_condominio') {
        const id = cleanText(p.id, 80) || makeId('posto');
        const empresaId = cleanText(p.empresa_id, 80) || 'emp-alvo';
        const nome = cleanText(p.nome, 140);
        if (!nome) throw new Error('Nome do condomínio ausente.');
        await env.DB.prepare(
          `INSERT INTO condominios (id, empresa_id, nome, sindico, zelador, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET nome = excluded.nome, sindico = excluded.sindico, zelador = excluded.zelador, updated_at = excluded.updated_at`
        )
          .bind(id, empresaId, nome, cleanText(p.sindico, 140), cleanText(p.zelador, 140), now, now)
          .run();
      } else if (op.type === 'patch_acompanhante') {
        const id = cleanText(p.id, 80);
        const tipo = p.tipo === 'sindico' || p.tipo === 'zelador' ? p.tipo : null;
        const nome = cleanText(p.nome, 140);
        if (!id || !tipo || !nome) throw new Error('Dados de acompanhante inválidos.');
        if (tipo === 'sindico') {
          await env.DB.prepare('UPDATE condominios SET sindico = ?, updated_at = ? WHERE id = ?')
            .bind(nome, now, id)
            .run();
        } else {
          await env.DB.prepare('UPDATE condominios SET zelador = ?, updated_at = ? WHERE id = ?')
            .bind(nome, now, id)
            .run();
        }
      } else if (op.type === 'upsert_equipe') {
        const id = cleanText(p.id, 80) || makeId('eq');
        const empresaId = cleanText(p.empresa_id, 80) || 'emp-alvo';
        const nome = cleanText(p.nome, 140);
        const funcao = cleanText(p.funcao, 20) || 'tecnico';
        const ativo = p.ativo === 0 ? 0 : 1;
        if (!nome || !VALID_FUNCOES.has(funcao)) throw new Error('Dados de equipe inválidos.');
        await env.DB.prepare(
          `INSERT INTO equipe (id, empresa_id, nome, funcao, ativo, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET nome = excluded.nome, funcao = excluded.funcao, ativo = excluded.ativo, updated_at = excluded.updated_at`
        )
          .bind(id, empresaId, nome, funcao, ativo, now, now)
          .run();
      } else if (op.type === 'create_relatorio') {
        const clientId = cleanText(p.client_id, 100) || op.opId;
        const empresaId = cleanText(p.empresa_id, 80) || 'emp-alvo';
        const dataServico = cleanText(p.data_servico, 12);
        const condominioNome = cleanText(p.condominio_nome, 140);
        const tecnicoNome = cleanText(p.tecnico_nome, 140);
        const acompanhouTipo = cleanText(p.acompanhou_tipo, 20);
        const modalidade = cleanText(p.modalidade, 20);
        if (
          !dataServico ||
          !condominioNome ||
          !tecnicoNome ||
          !VALID_ACOMPANHOU.has(acompanhouTipo) ||
          !VALID_MODALIDADES.has(modalidade)
        ) {
          throw new Error('Relatório incompleto.');
        }
        const horaAbertura = cleanText(p.hora_abertura, 10);
        const horaFechamento = cleanText(p.hora_fechamento, 10);
        const tiposServico = Array.isArray(p.tipos_servico)
          ? p.tipos_servico.map((t) => cleanText(t, 50)).filter(Boolean)
          : [];
        await env.DB.prepare(
          `INSERT OR IGNORE INTO relatorios (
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
            cleanText(p.id, 80) || makeId('rel'),
            clientId,
            empresaId,
            cleanText(p.numero, 40) || makeReportNumber(dataServico),
            dataServico,
            cleanText(p.condominio_id, 80) || null,
            condominioNome,
            cleanText(p.tecnico_id, 80) || null,
            tecnicoNome,
            cleanText(p.ajudante_id, 80) || null,
            cleanText(p.ajudante_nome, 140),
            acompanhouTipo,
            acompanhouTipo === 'portaria' ? 'Portaria' : cleanText(p.acompanhou_nome, 140),
            horaAbertura,
            horaFechamento,
            calcDurationText(horaAbertura, horaFechamento),
            modalidade,
            JSON.stringify(tiposServico),
            cleanText(p.descricao, 4000),
            isValidDataImage(p.foto_antes) ? p.foto_antes : null,
            isValidDataImage(p.foto_depois) ? p.foto_depois : null,
            isValidDataImage(p.assinatura_tecnico) ? p.assinatura_tecnico : null,
            isValidDataImage(p.assinatura_cliente) ? p.assinatura_cliente : null,
            cleanText(p.emitido_em, 40) || now,
            cleanText(p.empresa_nome, 120) || 'ALVO',
            cleanText(p.empresa_subtitulo, 120),
            cleanText(p.empresa_razao_social, 180),
            cleanText(p.empresa_cnpj, 30),
            cleanText(p.empresa_telefone, 40),
            cleanText(p.empresa_email, 120),
            cleanText(p.empresa_endereco, 240),
            cleanText(p.empresa_titulo_doc, 80) || 'RELATÓRIO TÉCNICO',
            cleanText(p.empresa_texto_validade, 160) || 'Válido como comprovante de serviço',
            isValidDataImage(p.empresa_logo) ? p.empresa_logo : null,
            cleanHexColor(p.empresa_cor_topo, '#0A0A0A'),
            cleanHexColor(p.empresa_cor_primaria, '#D91B23'),
            cleanHexColor(p.empresa_cor_secundaria, '#0F2942'),
            now,
            now
          )
          .run();
      } else if (op.type === 'delete_relatorio') {
        const id = cleanText(p.id, 80);
        if (id) {
          await env.DB.prepare('DELETE FROM relatorios WHERE id = ? OR client_id = ?')
            .bind(id, id)
            .run();
        }
      }
      processed.push(op.opId);
    } catch (err) {
      failed.push({ opId: op.opId, error: err instanceof Error ? err.message : 'Erro ao sincronizar.' });
    }
  }

  return jsonResponse({ processed, failed });
}
