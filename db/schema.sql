-- Schema oficial Cloudflare D1 / SQLite (Multiempresa / White-Label)
-- Não armazena nome de porteiro: quem acompanhou é síndico, zelador ou "Portaria" (sem nome).

CREATE TABLE IF NOT EXISTS app_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS empresas (
  id TEXT PRIMARY KEY,
  nome_fantasia TEXT NOT NULL,
  subtitulo TEXT NOT NULL DEFAULT '',
  razao_social TEXT NOT NULL DEFAULT '',
  cnpj TEXT NOT NULL DEFAULT '',
  telefone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  endereco TEXT NOT NULL DEFAULT '',
  titulo_documento TEXT NOT NULL DEFAULT 'RELATÓRIO TÉCNICO',
  texto_validade TEXT NOT NULL DEFAULT 'Válido como comprovante de serviço',
  logo_data_url TEXT,
  cor_topo TEXT NOT NULL DEFAULT '#0A0A0A',
  cor_primaria TEXT NOT NULL DEFAULT '#D91B23',
  cor_secundaria TEXT NOT NULL DEFAULT '#0F2942',
  ativo INTEGER NOT NULL DEFAULT 1,
  padrao INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_empresas_nome ON empresas(nome_fantasia COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS condominios (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL DEFAULT 'emp-alvo',
  nome TEXT NOT NULL,
  sindico TEXT NOT NULL DEFAULT '',
  zelador TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(empresa_id, nome)
);

CREATE INDEX IF NOT EXISTS idx_condominios_empresa ON condominios(empresa_id, nome COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS equipe (
  id TEXT PRIMARY KEY,
  empresa_id TEXT NOT NULL DEFAULT 'emp-alvo',
  nome TEXT NOT NULL,
  funcao TEXT NOT NULL CHECK (funcao IN ('tecnico', 'ajudante', 'ambos')),
  ativo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_equipe_empresa ON equipe(empresa_id, nome COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS relatorios (
  id TEXT PRIMARY KEY,
  client_id TEXT UNIQUE,
  empresa_id TEXT NOT NULL DEFAULT 'emp-alvo',
  numero TEXT NOT NULL,
  data_servico TEXT NOT NULL,
  condominio_id TEXT,
  condominio_nome TEXT NOT NULL,
  tecnico_id TEXT,
  tecnico_nome TEXT NOT NULL,
  ajudante_id TEXT,
  ajudante_nome TEXT NOT NULL DEFAULT '',
  acompanhou_tipo TEXT NOT NULL CHECK (acompanhou_tipo IN ('sindico', 'zelador', 'portaria')),
  acompanhou_nome TEXT NOT NULL DEFAULT '',
  hora_abertura TEXT NOT NULL,
  hora_fechamento TEXT NOT NULL,
  duracao_texto TEXT NOT NULL,
  modalidade TEXT NOT NULL CHECK (modalidade IN ('REMOTA', 'PRESENCIAL', 'HIBRIDA')),
  tipos_servico TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',
  foto_antes TEXT,
  foto_depois TEXT,
  assinatura_tecnico TEXT,
  assinatura_cliente TEXT,
  emitido_em TEXT NOT NULL,
  empresa_nome TEXT NOT NULL DEFAULT 'ALVO',
  empresa_subtitulo TEXT NOT NULL DEFAULT 'SEGURANÇA FACILITIES',
  empresa_razao_social TEXT NOT NULL DEFAULT 'Oliveira & Oliveira Serviços de Segurança LTDA',
  empresa_cnpj TEXT NOT NULL DEFAULT '24.263.319/0002-59',
  empresa_telefone TEXT NOT NULL DEFAULT '',
  empresa_email TEXT NOT NULL DEFAULT '',
  empresa_endereco TEXT NOT NULL DEFAULT '',
  empresa_titulo_doc TEXT NOT NULL DEFAULT 'RELATÓRIO TÉCNICO',
  empresa_texto_validade TEXT NOT NULL DEFAULT 'Válido como comprovante de serviço',
  empresa_logo TEXT,
  empresa_cor_topo TEXT NOT NULL DEFAULT '#0A0A0A',
  empresa_cor_primaria TEXT NOT NULL DEFAULT '#D91B23',
  empresa_cor_secundaria TEXT NOT NULL DEFAULT '#0F2942',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_relatorios_empresa_data ON relatorios(empresa_id, data_servico DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_relatorios_condominio ON relatorios(condominio_id);
