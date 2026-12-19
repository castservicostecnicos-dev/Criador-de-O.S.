-- Migração para bancos D1 já existentes antes do suporte multiempresa.
-- Execute apenas se você já havia criado as tabelas da versão anterior.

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

INSERT OR IGNORE INTO empresas (
  id, nome_fantasia, subtitulo, razao_social, cnpj, telefone, email, endereco,
  titulo_documento, texto_validade, logo_data_url,
  cor_topo, cor_primaria, cor_secundaria, ativo, padrao, created_at, updated_at
) VALUES (
  'emp-alvo',
  'ALVO',
  'SEGURANÇA FACILITIES',
  'Oliveira & Oliveira Serviços de Segurança LTDA',
  '24.263.319/0002-59',
  '',
  '',
  '',
  'RELATÓRIO TÉCNICO',
  'Válido como comprovante de serviço',
  NULL,
  '#0A0A0A',
  '#D91B23',
  '#0F2942',
  1,
  1,
  datetime('now'),
  datetime('now')
);

ALTER TABLE condominios ADD COLUMN empresa_id TEXT NOT NULL DEFAULT 'emp-alvo';
ALTER TABLE equipe ADD COLUMN empresa_id TEXT NOT NULL DEFAULT 'emp-alvo';
ALTER TABLE relatorios ADD COLUMN empresa_id TEXT NOT NULL DEFAULT 'emp-alvo';
ALTER TABLE relatorios ADD COLUMN empresa_nome TEXT NOT NULL DEFAULT 'ALVO';
ALTER TABLE relatorios ADD COLUMN empresa_subtitulo TEXT NOT NULL DEFAULT 'SEGURANÇA FACILITIES';
ALTER TABLE relatorios ADD COLUMN empresa_razao_social TEXT NOT NULL DEFAULT 'Oliveira & Oliveira Serviços de Segurança LTDA';
ALTER TABLE relatorios ADD COLUMN empresa_cnpj TEXT NOT NULL DEFAULT '24.263.319/0002-59';
ALTER TABLE relatorios ADD COLUMN empresa_telefone TEXT NOT NULL DEFAULT '';
ALTER TABLE relatorios ADD COLUMN empresa_email TEXT NOT NULL DEFAULT '';
ALTER TABLE relatorios ADD COLUMN empresa_endereco TEXT NOT NULL DEFAULT '';
ALTER TABLE relatorios ADD COLUMN empresa_titulo_doc TEXT NOT NULL DEFAULT 'RELATÓRIO TÉCNICO';
ALTER TABLE relatorios ADD COLUMN empresa_texto_validade TEXT NOT NULL DEFAULT 'Válido como comprovante de serviço';
ALTER TABLE relatorios ADD COLUMN empresa_logo TEXT;
ALTER TABLE relatorios ADD COLUMN empresa_cor_topo TEXT NOT NULL DEFAULT '#0A0A0A';
ALTER TABLE relatorios ADD COLUMN empresa_cor_primaria TEXT NOT NULL DEFAULT '#D91B23';
ALTER TABLE relatorios ADD COLUMN empresa_cor_secundaria TEXT NOT NULL DEFAULT '#0F2942';
