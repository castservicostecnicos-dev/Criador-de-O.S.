import type { Relatorio } from '../shared/types';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNowHHMM(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function formatDateBR(isoDate: string): string {
  if (!isoDate) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatDateTimeBR(isoString: string): string {
  const d = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(d.getTime())) return isoString;
  const datePart = d.toLocaleDateString('pt-BR');
  const timePart = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${datePart} às ${timePart}`;
}

export function calcDurationText(abertura: string, fechamento: string): string {
  const m1 = /^(\d{2}):(\d{2})$/.exec(abertura);
  const m2 = /^(\d{2}):(\d{2})$/.exec(fechamento);
  if (!m1 || !m2) return '—';
  let start = parseInt(m1[1], 10) * 60 + parseInt(m1[2], 10);
  let end = parseInt(m2[1], 10) * 60 + parseInt(m2[2], 10);
  if (end < start) end += 24 * 60;
  const diff = end - start;
  const h = Math.floor(diff / 60);
  const min = diff % 60;
  if (h === 0) return `${min}min`;
  if (min === 0) return `${h}h`;
  return `${h}h ${String(min).padStart(2, '0')}min`;
}

export function formatAcompanhante(tipo: string, nome: string): string {
  if (tipo === 'portaria') return 'Portaria';
  const roleLabel = tipo === 'sindico' ? 'Síndico' : 'Zelador';
  return nome ? `${roleLabel}: ${nome}` : roleLabel;
}

export function formatModalidade(modalidade: string): string {
  if (modalidade === 'HIBRIDA') return 'HÍBRIDA';
  return modalidade;
}

export function makeClientId(prefix = 'cli'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function makeLocalReportNumber(empresaNome: string, dateStr: string): string {
  const prefix =
    empresaNome
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 3) || 'REL';
  const clean = dateStr.replace(/[^0-9]/g, '').slice(0, 8) || '00000000';
  const suffix = Math.floor(1000 + Math.random() * 9000).toString(16).toUpperCase().slice(0, 4);
  return `${prefix}-${clean}-${suffix}`;
}

export function buildWhatsAppText(rel: Relatorio): string {
  const servicos = rel.tipos_servico.length > 0 ? rel.tipos_servico.join(', ') : 'Não informado';
  const equipe = rel.ajudante_nome
    ? `${rel.tecnico_nome} (Ajudante: ${rel.ajudante_nome})`
    : rel.tecnico_nome;

  const brandLine = rel.empresa_subtitulo
    ? `*${rel.empresa_nome} ${rel.empresa_subtitulo}*`
    : `*${rel.empresa_nome}*`;

  const footerParts = [
    rel.empresa_razao_social || rel.empresa_nome,
    rel.empresa_cnpj ? `CNPJ ${rel.empresa_cnpj}` : '',
    rel.empresa_telefone || '',
  ].filter(Boolean);

  const lines = [
    brandLine,
    `*${rel.empresa_titulo_doc || 'RELATÓRIO TÉCNICO'}*`,
    `Nº: ${rel.numero}`,
    '',
    `*Posto/Condomínio:* ${rel.condominio_nome}`,
    `*Data:* ${formatDateBR(rel.data_servico)}`,
    `*Horário:* ${rel.hora_abertura || '--:--'} às ${rel.hora_fechamento || '--:--'} (${rel.duracao_texto})`,
    `*Modalidade:* ${formatModalidade(rel.modalidade)}`,
    `*Equipe:* ${equipe}`,
    `*Acompanhou:* ${formatAcompanhante(rel.acompanhou_tipo, rel.acompanhou_nome)}`,
    `*Serviços:* ${servicos}`,
    '',
    `*Descrição do Serviço:*`,
    rel.descricao.trim() || 'Sem observações adicionais.',
    '',
    `Em anexo: PDF oficial com fotos e assinaturas.`,
    `_${footerParts.join(' — ')}_`,
  ];

  return lines.join('\n');
}

export function sanitizeFilenamePart(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'Posto'
  );
}

export function hexToRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const match = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec((hex || '').trim());
  if (!match) return fallback;
  return [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)];
}
