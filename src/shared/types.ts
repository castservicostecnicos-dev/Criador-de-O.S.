export type FuncaoEquipe = 'tecnico' | 'ajudante' | 'ambos';
export type AcompanhouTipo = 'sindico' | 'zelador' | 'portaria';
export type ModalidadeAtendimento = 'REMOTA' | 'PRESENCIAL' | 'HIBRIDA';

export const TIPOS_SERVICO = [
  'Corretiva',
  'Preventiva',
  'Organização',
  'Configurações',
  'Instalação',
  'Troca de Peças',
  'Testes',
] as const;

export type TipoServico = (typeof TIPOS_SERVICO)[number];

export const MODALIDADES: { value: ModalidadeAtendimento; label: string }[] = [
  { value: 'REMOTA', label: 'REMOTA' },
  { value: 'PRESENCIAL', label: 'PRESENCIAL' },
  { value: 'HIBRIDA', label: 'HÍBRIDA' },
];

export const DEFAULT_EMPRESA_ID = 'emp-alvo';

export const DEFAULT_EMPRESA_SEED = {
  id: DEFAULT_EMPRESA_ID,
  nome_fantasia: 'ALVO',
  subtitulo: 'SEGURANÇA FACILITIES',
  razao_social: 'Oliveira & Oliveira Serviços de Segurança LTDA',
  cnpj: '24.263.319/0002-59',
  telefone: '',
  email: '',
  endereco: '',
  titulo_documento: 'RELATÓRIO TÉCNICO',
  texto_validade: 'Válido como comprovante de serviço',
  logo_data_url: null as string | null,
  cor_topo: '#0A0A0A',
  cor_primaria: '#D91B23',
  cor_secundaria: '#0F2942',
  ativo: 1,
  padrao: 1,
} as const;

export const BRAND_COLOR_PRESETS = [
  {
    label: 'ALVO (Preto / Vermelho)',
    cor_topo: '#0A0A0A',
    cor_primaria: '#D91B23',
    cor_secundaria: '#0F2942',
  },
  {
    label: 'Azul Corporativo',
    cor_topo: '#0B1F3A',
    cor_primaria: '#1D4ED8',
    cor_secundaria: '#0F2942',
  },
  {
    label: 'Verde Esmeralda',
    cor_topo: '#071F19',
    cor_primaria: '#059669',
    cor_secundaria: '#064E3B',
  },
  {
    label: 'Grafite / Laranja',
    cor_topo: '#111827',
    cor_primaria: '#EA580C',
    cor_secundaria: '#1F2937',
  },
  {
    label: 'Marinho / Dourado',
    cor_topo: '#0F172A',
    cor_primaria: '#B45309',
    cor_secundaria: '#1E293B',
  },
] as const;

export interface Empresa {
  id: string;
  nome_fantasia: string;
  subtitulo: string;
  razao_social: string;
  cnpj: string;
  telefone: string;
  email: string;
  endereco: string;
  titulo_documento: string;
  texto_validade: string;
  logo_data_url: string | null;
  cor_topo: string;
  cor_primaria: string;
  cor_secundaria: string;
  ativo: number;
  padrao: number;
  created_at: string;
  updated_at: string;
}

export interface Condominio {
  id: string;
  empresa_id: string;
  nome: string;
  sindico: string;
  zelador: string;
  created_at: string;
  updated_at: string;
}

export interface MembroEquipe {
  id: string;
  empresa_id: string;
  nome: string;
  funcao: FuncaoEquipe;
  ativo: number;
  created_at: string;
  updated_at: string;
}

export interface Relatorio {
  id: string;
  client_id?: string | null;
  empresa_id: string;
  numero: string;
  data_servico: string;
  condominio_id: string | null;
  condominio_nome: string;
  tecnico_id: string | null;
  tecnico_nome: string;
  ajudante_id: string | null;
  ajudante_nome: string;
  acompanhou_tipo: AcompanhouTipo;
  acompanhou_nome: string;
  hora_abertura: string;
  hora_fechamento: string;
  duracao_texto: string;
  modalidade: ModalidadeAtendimento;
  tipos_servico: string[];
  descricao: string;
  foto_antes: string | null;
  foto_depois: string | null;
  assinatura_tecnico: string | null;
  assinatura_cliente: string | null;
  emitido_em: string;
  // Snapshot da identidade visual da empresa no momento da emissão
  empresa_nome: string;
  empresa_subtitulo: string;
  empresa_razao_social: string;
  empresa_cnpj: string;
  empresa_telefone: string;
  empresa_email: string;
  empresa_endereco: string;
  empresa_titulo_doc: string;
  empresa_texto_validade: string;
  empresa_logo: string | null;
  empresa_cor_topo: string;
  empresa_cor_primaria: string;
  empresa_cor_secundaria: string;
  created_at: string;
  updated_at: string;
  pendingSync?: boolean;
}

export interface AuthStatus {
  authenticated: boolean;
  needsSetup: boolean;
  envPasswordConfigured: boolean;
}
