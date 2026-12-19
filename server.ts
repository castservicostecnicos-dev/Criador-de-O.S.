import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.resolve(DATA_DIR, 'alvo.sqlite');
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');

// Migração segura caso o arquivo alvo.sqlite já exista da versão anterior (single-company)
function tableExists(table: string): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(table) as { name?: string } | undefined;
  return Boolean(row?.name);
}

function hasColumn(table: string, col: string): boolean {
  if (!tableExists(table)) return true;
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as { name?: string }[];
  return rows.some((r) => r.name === col);
}

function addColumnIfMissing(table: string, col: string, definition: string): void {
  if (tableExists(table) && !hasColumn(table, col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${definition};`);
  }
}

// Precisa adicionar colunas ANTES de executar db/schema.sql (que cria índices em empresa_id)
addColumnIfMissing('condominios', 'empresa_id', "TEXT NOT NULL DEFAULT 'emp-alvo'");
addColumnIfMissing('equipe', 'empresa_id', "TEXT NOT NULL DEFAULT 'emp-alvo'");
addColumnIfMissing('relatorios', 'empresa_id', "TEXT NOT NULL DEFAULT 'emp-alvo'");
addColumnIfMissing('relatorios', 'empresa_nome', "TEXT NOT NULL DEFAULT 'ALVO'");
addColumnIfMissing('relatorios', 'empresa_subtitulo', "TEXT NOT NULL DEFAULT 'SEGURANÇA FACILITIES'");
addColumnIfMissing(
  'relatorios',
  'empresa_razao_social',
  "TEXT NOT NULL DEFAULT 'Oliveira & Oliveira Serviços de Segurança LTDA'"
);
addColumnIfMissing('relatorios', 'empresa_cnpj', "TEXT NOT NULL DEFAULT '24.263.319/0002-59'");
addColumnIfMissing('relatorios', 'empresa_telefone', "TEXT NOT NULL DEFAULT ''");
addColumnIfMissing('relatorios', 'empresa_email', "TEXT NOT NULL DEFAULT ''");
addColumnIfMissing('relatorios', 'empresa_endereco', "TEXT NOT NULL DEFAULT ''");
addColumnIfMissing('relatorios', 'empresa_titulo_doc', "TEXT NOT NULL DEFAULT 'RELATÓRIO TÉCNICO'");
addColumnIfMissing(
  'relatorios',
  'empresa_texto_validade',
  "TEXT NOT NULL DEFAULT 'Válido como comprovante de serviço'"
);
addColumnIfMissing('relatorios', 'empresa_logo', 'TEXT');
addColumnIfMissing('relatorios', 'empresa_cor_topo', "TEXT NOT NULL DEFAULT '#0A0A0A'");
addColumnIfMissing('relatorios', 'empresa_cor_primaria', "TEXT NOT NULL DEFAULT '#D91B23'");
addColumnIfMissing('relatorios', 'empresa_cor_secundaria', "TEXT NOT NULL DEFAULT '#0F2942'");

const schemaSql = fs.readFileSync(path.resolve(ROOT_DIR, 'db/schema.sql'), 'utf-8');
db.exec(schemaSql);

const empCountRow = db.prepare('SELECT COUNT(*) as total FROM empresas').get() as
  | { total: number }
  | undefined;
const condoCountRow = db.prepare('SELECT COUNT(*) as total FROM condominios').get() as
  | { total: number }
  | undefined;

if (!empCountRow || Number(empCountRow.total) === 0 || !condoCountRow || Number(condoCountRow.total) === 0) {
  const seedSql = fs.readFileSync(path.resolve(ROOT_DIR, 'db/seed.sql'), 'utf-8');
  db.exec(seedSql);
}

const SESSION_COOKIE = 'alvo_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const PASSWORD_KEY = 'admin_password_hash';
const FALLBACK_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

const VALID_FUNCOES = new Set(['tecnico', 'ajudante', 'ambos']);
const VALID_MODALIDADES = new Set(['REMOTA', 'PRESENCIAL', 'HIBRIDA']);
const VALID_ACOMPANHOU = new Set(['sindico', 'zelador', 'portaria']);

function cleanText(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function cleanHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toUpperCase() : fallback;
}

function makeId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(8).toString('hex')}`;
}

function makeReportNumber(dateStr: string): string {
  const cleanDate = dateStr.replace(/[^0-9]/g, '').slice(0, 8) || '00000000';
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `REL-${cleanDate}-${suffix}`;
}

function isValidDataImage(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

function calcDurationText(abertura: string, fechamento: string): string {
  const m1 = /^(\d{2}):(\d{2})$/.exec(abertura);
  const m2 = /^(\d{2}):(\d{2})$/.exec(fechamento);
  if (!m1 || !m2) return '0min';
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

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPasswordScrypt(password: string, stored: string): boolean {
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;
  const derived = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(hashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getStoredPasswordHash(): string | null {
  const row = db.prepare('SELECT value FROM app_config WHERE key = ?').get(PASSWORD_KEY) as
    | { value?: string }
    | undefined;
  return row?.value || null;
}

function setStoredPasswordHash(hash: string): void {
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO app_config (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO NOTHING'
  ).run(PASSWORD_KEY, hash, now);
}

function getAuthConfig() {
  const envPass = (process.env.APP_PASSWORD || '').trim();
  const envPasswordConfigured = envPass.length > 0;
  const storedHash = envPasswordConfigured ? null : getStoredPasswordHash();
  const hasStoredHash = Boolean(storedHash);
  return {
    envPasswordConfigured,
    hasStoredHash,
    needsSetup: !envPasswordConfigured && !hasStoredHash,
  };
}

function verifyAppPassword(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;
  const envPass = (process.env.APP_PASSWORD || '').trim();
  if (envPass.length > 0) {
    const a = crypto.createHash('sha256').update(trimmed).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    return crypto.timingSafeEqual(a, b);
  }
  const stored = getStoredPasswordHash();
  if (!stored) return false;
  return verifyPasswordScrypt(trimmed, stored);
}

function getSigningSecret(): string {
  const explicit = (process.env.SESSION_SECRET || '').trim();
  if (explicit) return explicit;
  const envPass = (process.env.APP_PASSWORD || '').trim();
  if (envPass) {
    return crypto.createHash('sha256').update(`alvo-session-key::${envPass}`).digest('hex');
  }
  const stored = getStoredPasswordHash();
  if (stored) {
    return crypto.createHash('sha256').update(`alvo-session-key::${stored}`).digest('hex');
  }
  return FALLBACK_SESSION_SECRET;
}

function issueSessionToken(): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS;
  const payload = Buffer.from(
    JSON.stringify({ role: 'team', exp, n: crypto.randomBytes(12).toString('hex') }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sigHex] = parts;
  if (!payload || !sigHex) return false;
  try {
    const expectedHex = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('hex');
    const a = Buffer.from(sigHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      exp?: number;
    };
    return Boolean(decoded.exp && decoded.exp >= Math.floor(Date.now() / 1000));
  } catch {
    return false;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function extractToken(req: Request): string | null {
  const auth = req.header('Authorization');
  if (auth && auth.startsWith('Bearer ')) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  const cookies = parseCookies(req.header('Cookie'));
  return cookies[SESSION_COOKIE] || null;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.header('X-Forwarded-Proto') === 'https';
  const flags = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
    'HttpOnly',
    isHttps ? 'Secure' : '',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
    isHttps ? 'Partitioned' : '',
  ]
    .filter(Boolean)
    .join('; ');
  res.setHeader('Set-Cookie', flags);
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.header('X-Forwarded-Proto') === 'https';
  const flags = [
    `${SESSION_COOKIE}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    isHttps ? 'Secure' : '',
    isHttps ? 'SameSite=None' : 'SameSite=Lax',
    isHttps ? 'Partitioned' : '',
  ]
    .filter(Boolean)
    .join('; ');
  res.setHeader('Set-Cookie', flags);
}

function verifyCsrf(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.header('Authorization')?.startsWith('Bearer ')) return true;
  if (req.header('X-Requested-With') === 'ALVO') return true;
  const origin = req.header('Origin');
  const host = req.header('X-Forwarded-Host') || req.header('Host');
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!verifyCsrf(req)) {
    res.status(403).json({ error: 'Requisição não autorizada.' });
    return;
  }
  const token = extractToken(req);
  if (!token || !verifySessionToken(token)) {
    res.status(401).json({ error: 'Acesso não autenticado. Digite a senha da equipe.' });
    return;
  }
  next();
}

function parseRelatorioRow(row: Record<string, unknown>) {
  let tipos: string[] = [];
  try {
    const parsed = JSON.parse(String(row.tipos_servico || '[]'));
    if (Array.isArray(parsed)) tipos = parsed.map((v) => String(v));
  } catch {
    tipos = [];
  }
  return { ...row, tipos_servico: tipos };
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '8mb' }));

// --- Auth Routes ---
app.get('/api/auth/status', (req: Request, res: Response) => {
  const cfg = getAuthConfig();
  let authenticated = false;
  if (!cfg.needsSetup) {
    const token = extractToken(req);
    if (token) authenticated = verifySessionToken(token);
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    authenticated,
    needsSetup: cfg.needsSetup,
    envPasswordConfigured: cfg.envPasswordConfigured,
  });
});

app.post('/api/auth/setup', (req: Request, res: Response) => {
  if (!verifyCsrf(req)) {
    res.status(403).json({ error: 'Requisição não autorizada.' });
    return;
  }
  const cfg = getAuthConfig();
  if (!cfg.needsSetup) {
    res.status(409).json({ error: 'A senha de acesso já foi configurada.' });
    return;
  }
  const password = cleanText(req.body?.password, 100);
  if (password.length < 4) {
    res.status(400).json({ error: 'A senha deve ter pelo menos 4 caracteres.' });
    return;
  }
  setStoredPasswordHash(hashPasswordScrypt(password));
  const token = issueSessionToken();
  setSessionCookie(req, res, token);
  res.status(201).json({ ok: true, token });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  if (!verifyCsrf(req)) {
    res.status(403).json({ error: 'Requisição não autorizada.' });
    return;
  }
  const cfg = getAuthConfig();
  if (cfg.needsSetup) {
    res.status(409).json({ error: 'Configure a senha inicial antes de entrar.' });
    return;
  }
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) {
    res.status(400).json({ error: 'Informe a senha de acesso.' });
    return;
  }
  if (!verifyAppPassword(password)) {
    res.status(401).json({ error: 'Senha incorreta.' });
    return;
  }
  const token = issueSessionToken();
  setSessionCookie(req, res, token);
  res.json({ ok: true, token });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// --- Empresas (Multiempresa / White-Label) ---
app.get('/api/empresas', requireAuth, (_req: Request, res: Response) => {
  const rows = db
    .prepare('SELECT * FROM empresas ORDER BY padrao DESC, nome_fantasia COLLATE NOCASE ASC')
    .all();
  res.json({ empresas: rows });
});

app.post('/api/empresas', requireAuth, (req: Request, res: Response) => {
  const nomeFantasia = cleanText(req.body?.nome_fantasia, 120);
  if (!nomeFantasia) {
    res.status(400).json({ error: 'Informe o nome da empresa.' });
    return;
  }
  const id = cleanText(req.body?.id, 80) || makeId('emp');
  const subtitulo = cleanText(req.body?.subtitulo, 120);
  const razaoSocial = cleanText(req.body?.razao_social, 180);
  const cnpj = cleanText(req.body?.cnpj, 30);
  const telefone = cleanText(req.body?.telefone, 40);
  const email = cleanText(req.body?.email, 120);
  const endereco = cleanText(req.body?.endereco, 240);
  const tituloDocumento = cleanText(req.body?.titulo_documento, 80) || 'RELATÓRIO TÉCNICO';
  const textoValidade =
    cleanText(req.body?.texto_validade, 160) || 'Válido como comprovante de serviço';
  const logoDataUrl = isValidDataImage(req.body?.logo_data_url) ? req.body.logo_data_url : null;
  const corTopo = cleanHexColor(req.body?.cor_topo, '#0A0A0A');
  const corPrimaria = cleanHexColor(req.body?.cor_primaria, '#D91B23');
  const corSecundaria = cleanHexColor(req.body?.cor_secundaria, '#0F2942');
  const padrao = req.body?.padrao ? 1 : 0;
  const now = new Date().toISOString();

  if (padrao === 1) {
    db.prepare('UPDATE empresas SET padrao = 0').run();
  }

  db.prepare(
    `INSERT INTO empresas (
      id, nome_fantasia, subtitulo, razao_social, cnpj, telefone, email, endereco,
      titulo_documento, texto_validade, logo_data_url,
      cor_topo, cor_primaria, cor_secundaria, ativo, padrao, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
  ).run(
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
  );

  res.status(201).json({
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
  });
});

app.put('/api/empresas/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const nomeFantasia = cleanText(req.body?.nome_fantasia, 120);
  if (!nomeFantasia) {
    res.status(400).json({ error: 'Informe o nome da empresa.' });
    return;
  }
  const subtitulo = cleanText(req.body?.subtitulo, 120);
  const razaoSocial = cleanText(req.body?.razao_social, 180);
  const cnpj = cleanText(req.body?.cnpj, 30);
  const telefone = cleanText(req.body?.telefone, 40);
  const email = cleanText(req.body?.email, 120);
  const endereco = cleanText(req.body?.endereco, 240);
  const tituloDocumento = cleanText(req.body?.titulo_documento, 80) || 'RELATÓRIO TÉCNICO';
  const textoValidade =
    cleanText(req.body?.texto_validade, 160) || 'Válido como comprovante de serviço';
  const logoDataUrl = isValidDataImage(req.body?.logo_data_url) ? req.body.logo_data_url : null;
  const corTopo = cleanHexColor(req.body?.cor_topo, '#0A0A0A');
  const corPrimaria = cleanHexColor(req.body?.cor_primaria, '#D91B23');
  const corSecundaria = cleanHexColor(req.body?.cor_secundaria, '#0F2942');
  const padrao = req.body?.padrao ? 1 : 0;
  const now = new Date().toISOString();

  if (padrao === 1) {
    db.prepare('UPDATE empresas SET padrao = 0').run();
  }

  const result = db
    .prepare(
      `UPDATE empresas SET
        nome_fantasia = ?, subtitulo = ?, razao_social = ?, cnpj = ?,
        telefone = ?, email = ?, endereco = ?, titulo_documento = ?,
        texto_validade = ?, logo_data_url = ?, cor_topo = ?, cor_primaria = ?,
        cor_secundaria = ?, padrao = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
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
    );

  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Empresa não encontrada.' });
    return;
  }
  const row = db.prepare('SELECT * FROM empresas WHERE id = ?').get(id);
  res.json({ empresa: row });
});

app.delete('/api/empresas/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const count = db.prepare('SELECT COUNT(*) as total FROM empresas').get() as { total: number };
  if (Number(count?.total || 0) <= 1) {
    res.status(400).json({ error: 'Mantenha pelo menos uma empresa cadastrada.' });
    return;
  }
  const result = db.prepare('DELETE FROM empresas WHERE id = ?').run(id);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Empresa não encontrada.' });
    return;
  }
  const hasDefault = db.prepare('SELECT id FROM empresas WHERE padrao = 1 LIMIT 1').get();
  if (!hasDefault) {
    const first = db.prepare('SELECT id FROM empresas ORDER BY created_at ASC LIMIT 1').get() as
      | { id?: string }
      | undefined;
    if (first?.id) {
      db.prepare('UPDATE empresas SET padrao = 1 WHERE id = ?').run(first.id);
    }
  }
  res.json({ ok: true });
});

// --- Condomínios / Postos ---
app.get('/api/condominios', requireAuth, (req: Request, res: Response) => {
  const empresaId = cleanText(req.query.empresa_id, 80);
  const rows = empresaId
    ? db
        .prepare(
          'SELECT id, empresa_id, nome, sindico, zelador, created_at, updated_at FROM condominios WHERE empresa_id = ? ORDER BY nome COLLATE NOCASE ASC'
        )
        .all(empresaId)
    : db
        .prepare(
          'SELECT id, empresa_id, nome, sindico, zelador, created_at, updated_at FROM condominios ORDER BY nome COLLATE NOCASE ASC'
        )
        .all();
  res.json({ condominios: rows });
});

app.post('/api/condominios', requireAuth, (req: Request, res: Response) => {
  const empresaId = cleanText(req.body?.empresa_id, 80) || 'emp-alvo';
  const nome = cleanText(req.body?.nome, 140);
  const sindico = cleanText(req.body?.sindico, 140);
  const zelador = cleanText(req.body?.zelador, 140);
  if (!nome) {
    res.status(400).json({ error: 'Informe o nome do condomínio/posto.' });
    return;
  }
  const id = cleanText(req.body?.id, 80) || makeId('posto');
  const now = new Date().toISOString();
  try {
    db.prepare(
      'INSERT INTO condominios (id, empresa_id, nome, sindico, zelador, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(id, empresaId, nome, sindico, zelador, now, now);
    res.status(201).json({
      condominio: { id, empresa_id: empresaId, nome, sindico, zelador, created_at: now, updated_at: now },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'Já existe um condomínio com esse nome nesta empresa.' });
      return;
    }
    res.status(500).json({ error: 'Erro ao cadastrar condomínio.' });
  }
});

app.put('/api/condominios/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const nome = cleanText(req.body?.nome, 140);
  const sindico = cleanText(req.body?.sindico, 140);
  const zelador = cleanText(req.body?.zelador, 140);
  if (!nome) {
    res.status(400).json({ error: 'Informe o nome do condomínio/posto.' });
    return;
  }
  const now = new Date().toISOString();
  try {
    const result = db
      .prepare('UPDATE condominios SET nome = ?, sindico = ?, zelador = ?, updated_at = ? WHERE id = ?')
      .run(nome, sindico, zelador, now, id);
    if (Number(result.changes) === 0) {
      res.status(404).json({ error: 'Condomínio não encontrado.' });
      return;
    }
    const row = db
      .prepare(
        'SELECT id, empresa_id, nome, sindico, zelador, created_at, updated_at FROM condominios WHERE id = ?'
      )
      .get(id);
    res.json({ condominio: row });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('UNIQUE')) {
      res.status(409).json({ error: 'Já existe outro condomínio com esse nome nesta empresa.' });
      return;
    }
    res.status(500).json({ error: 'Erro ao atualizar condomínio.' });
  }
});

app.patch('/api/condominios/:id/acompanhante', requireAuth, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const tipo = req.body?.tipo === 'sindico' || req.body?.tipo === 'zelador' ? req.body.tipo : null;
  const nome = cleanText(req.body?.nome, 140);
  if (!tipo) {
    res.status(400).json({ error: 'Cargo inválido. Use síndico ou zelador.' });
    return;
  }
  if (!nome) {
    res.status(400).json({ error: 'Informe o nome da pessoa.' });
    return;
  }
  const now = new Date().toISOString();
  const stmt =
    tipo === 'sindico'
      ? db.prepare('UPDATE condominios SET sindico = ?, updated_at = ? WHERE id = ?')
      : db.prepare('UPDATE condominios SET zelador = ?, updated_at = ? WHERE id = ?');
  const result = stmt.run(nome, now, id);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Condomínio não encontrado.' });
    return;
  }
  const row = db
    .prepare(
      'SELECT id, empresa_id, nome, sindico, zelador, created_at, updated_at FROM condominios WHERE id = ?'
    )
    .get(id);
  res.json({ condominio: row });
});

app.delete('/api/condominios/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const result = db.prepare('DELETE FROM condominios WHERE id = ?').run(id);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Condomínio não encontrado.' });
    return;
  }
  res.json({ ok: true });
});

// --- Equipe (Técnicos e Ajudantes) ---
app.get('/api/equipe', requireAuth, (req: Request, res: Response) => {
  const empresaId = cleanText(req.query.empresa_id, 80);
  const rows = empresaId
    ? db
        .prepare(
          'SELECT id, empresa_id, nome, funcao, ativo, created_at, updated_at FROM equipe WHERE empresa_id = ? ORDER BY nome COLLATE NOCASE ASC'
        )
        .all(empresaId)
    : db
        .prepare(
          'SELECT id, empresa_id, nome, funcao, ativo, created_at, updated_at FROM equipe ORDER BY nome COLLATE NOCASE ASC'
        )
        .all();
  res.json({ equipe: rows });
});

app.post('/api/equipe', requireAuth, (req: Request, res: Response) => {
  const empresaId = cleanText(req.body?.empresa_id, 80) || 'emp-alvo';
  const nome = cleanText(req.body?.nome, 140);
  const funcao = cleanText(req.body?.funcao, 20) || 'tecnico';
  if (!nome) {
    res.status(400).json({ error: 'Informe o nome do profissional.' });
    return;
  }
  if (!VALID_FUNCOES.has(funcao)) {
    res.status(400).json({ error: 'Função inválida.' });
    return;
  }
  const id = cleanText(req.body?.id, 80) || makeId('eq');
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO equipe (id, empresa_id, nome, funcao, ativo, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)'
  ).run(id, empresaId, nome, funcao, now, now);
  res
    .status(201)
    .json({ membro: { id, empresa_id: empresaId, nome, funcao, ativo: 1, created_at: now, updated_at: now } });
});

app.put('/api/equipe/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const nome = cleanText(req.body?.nome, 140);
  const funcao = cleanText(req.body?.funcao, 20) || 'tecnico';
  const ativo = req.body?.ativo === 0 ? 0 : 1;
  if (!nome) {
    res.status(400).json({ error: 'Informe o nome do profissional.' });
    return;
  }
  if (!VALID_FUNCOES.has(funcao)) {
    res.status(400).json({ error: 'Função inválida.' });
    return;
  }
  const now = new Date().toISOString();
  const result = db
    .prepare('UPDATE equipe SET nome = ?, funcao = ?, ativo = ?, updated_at = ? WHERE id = ?')
    .run(nome, funcao, ativo, now, id);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Profissional não encontrado.' });
    return;
  }
  const row = db
    .prepare('SELECT id, empresa_id, nome, funcao, ativo, created_at, updated_at FROM equipe WHERE id = ?')
    .get(id);
  res.json({ membro: row });
});

app.delete('/api/equipe/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const result = db.prepare('DELETE FROM equipe WHERE id = ?').run(id);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Profissional não encontrado.' });
    return;
  }
  res.json({ ok: true });
});

// --- Relatórios ---
app.get('/api/relatorios', requireAuth, (req: Request, res: Response) => {
  const empresaId = cleanText(req.query.empresa_id, 80);
  const rows = (
    empresaId
      ? db
          .prepare(
            'SELECT * FROM relatorios WHERE empresa_id = ? ORDER BY data_servico DESC, created_at DESC LIMIT 250'
          )
          .all(empresaId)
      : db
          .prepare('SELECT * FROM relatorios ORDER BY data_servico DESC, created_at DESC LIMIT 250')
          .all()
  ) as Record<string, unknown>[];
  res.json({ relatorios: rows.map(parseRelatorioRow) });
});

app.get('/api/relatorios/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const row = db.prepare('SELECT * FROM relatorios WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Relatório não encontrado.' });
    return;
  }
  res.json({ relatorio: parseRelatorioRow(row) });
});

app.post('/api/relatorios', requireAuth, (req: Request, res: Response) => {
  const body = (req.body || {}) as Record<string, unknown>;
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
    res.status(400).json({ error: 'Preencha data, condomínio/posto e técnico.' });
    return;
  }
  if (!VALID_ACOMPANHOU.has(acompanhouTipo)) {
    res.status(400).json({ error: 'Informe quem acompanhou o serviço.' });
    return;
  }
  if (!VALID_MODALIDADES.has(modalidade)) {
    res.status(400).json({ error: 'Tipo de atendimento inválido.' });
    return;
  }

  if (clientId) {
    const existing = db.prepare('SELECT * FROM relatorios WHERE client_id = ?').get(clientId) as
      | Record<string, unknown>
      | undefined;
    if (existing) {
      res.json({ relatorio: parseRelatorioRow(existing), duplicate: true });
      return;
    }
  }

  const empRow = db.prepare('SELECT * FROM empresas WHERE id = ?').get(empresaId) as
    | Record<string, unknown>
    | undefined;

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
    ? String(empRow?.logo_data_url)
    : null;
  const empresaCorTopo = cleanHexColor(body.empresa_cor_topo ?? empRow?.cor_topo, '#0A0A0A');
  const empresaCorPrimaria = cleanHexColor(
    body.empresa_cor_primaria ?? empRow?.cor_primaria,
    '#D91B23'
  );
  const empresaCorSecundaria = cleanHexColor(
    body.empresa_cor_secundaria ?? empRow?.cor_secundaria,
    '#0F2942'
  );

  const tiposServico = Array.isArray(body.tipos_servico)
    ? body.tipos_servico.map((t) => cleanText(t, 50)).filter(Boolean).slice(0, 12)
    : [];

  const fotoAntes = isValidDataImage(body.foto_antes) ? body.foto_antes : null;
  const fotoDepois = isValidDataImage(body.foto_depois) ? body.foto_depois : null;
  const assinaturaTecnico = isValidDataImage(body.assinatura_tecnico) ? body.assinatura_tecnico : null;
  const assinaturaCliente = isValidDataImage(body.assinatura_cliente) ? body.assinatura_cliente : null;
  const duracaoTexto = calcDurationText(horaAbertura, horaFechamento);
  const now = new Date().toISOString();
  const id = makeId('rel');
  const numero = cleanText(body.numero, 40) || makeReportNumber(dataServico);
  const emitidoEm = cleanText(body.emitido_em, 40) || now;

  db.prepare(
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
  ).run(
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
  );

  res.status(201).json({
    relatorio: {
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
    },
  });
});

app.delete('/api/relatorios/:id', requireAuth, (req: Request, res: Response) => {
  const id = cleanText(req.params.id, 80);
  const result = db.prepare('DELETE FROM relatorios WHERE id = ? OR client_id = ?').run(id, id);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Relatório não encontrado.' });
    return;
  }
  res.json({ ok: true });
});

// --- Offline Sync Batch ---
app.post('/api/sync', requireAuth, (req: Request, res: Response) => {
  const ops = Array.isArray(req.body?.ops) ? req.body.ops : null;
  if (!ops) {
    res.status(400).json({ error: 'Lote de sincronização inválido.' });
    return;
  }
  const processed: string[] = [];
  const failed: { opId: string; error: string }[] = [];
  const now = new Date().toISOString();

  for (const op of ops.slice(0, 50)) {
    const p = (op?.payload || {}) as Record<string, unknown>;
    const opId = cleanText(op?.opId, 100);
    const type = cleanText(op?.type, 40);
    try {
      if (type === 'upsert_empresa') {
        const id = cleanText(p.id, 80) || makeId('emp');
        const nomeFantasia = cleanText(p.nome_fantasia, 120);
        if (!nomeFantasia) throw new Error('Nome da empresa ausente.');
        db.prepare(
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
        ).run(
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
        );
      } else if (type === 'upsert_condominio') {
        const id = cleanText(p.id, 80) || makeId('posto');
        const empresaId = cleanText(p.empresa_id, 80) || 'emp-alvo';
        const nome = cleanText(p.nome, 140);
        if (!nome) throw new Error('Nome do condomínio ausente.');
        db.prepare(
          `INSERT INTO condominios (id, empresa_id, nome, sindico, zelador, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET nome = excluded.nome, sindico = excluded.sindico, zelador = excluded.zelador, updated_at = excluded.updated_at`
        ).run(id, empresaId, nome, cleanText(p.sindico, 140), cleanText(p.zelador, 140), now, now);
      } else if (type === 'patch_acompanhante') {
        const id = cleanText(p.id, 80);
        const tipo = p.tipo === 'sindico' || p.tipo === 'zelador' ? p.tipo : null;
        const nome = cleanText(p.nome, 140);
        if (!id || !tipo || !nome) throw new Error('Dados inválidos.');
        if (tipo === 'sindico') {
          db.prepare('UPDATE condominios SET sindico = ?, updated_at = ? WHERE id = ?').run(
            nome,
            now,
            id
          );
        } else {
          db.prepare('UPDATE condominios SET zelador = ?, updated_at = ? WHERE id = ?').run(
            nome,
            now,
            id
          );
        }
      } else if (type === 'upsert_equipe') {
        const id = cleanText(p.id, 80) || makeId('eq');
        const empresaId = cleanText(p.empresa_id, 80) || 'emp-alvo';
        const nome = cleanText(p.nome, 140);
        const funcao = cleanText(p.funcao, 20) || 'tecnico';
        const ativo = p.ativo === 0 ? 0 : 1;
        if (!nome || !VALID_FUNCOES.has(funcao)) throw new Error('Dados de equipe inválidos.');
        db.prepare(
          `INSERT INTO equipe (id, empresa_id, nome, funcao, ativo, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET nome = excluded.nome, funcao = excluded.funcao, ativo = excluded.ativo, updated_at = excluded.updated_at`
        ).run(id, empresaId, nome, funcao, ativo, now, now);
      } else if (type === 'create_relatorio') {
        const clientId = cleanText(p.client_id, 100) || opId;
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
        const tipos = Array.isArray(p.tipos_servico)
          ? p.tipos_servico.map((t) => cleanText(t, 50)).filter(Boolean)
          : [];
        db.prepare(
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
        ).run(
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
          JSON.stringify(tipos),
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
        );
      } else if (type === 'delete_relatorio') {
        const id = cleanText(p.id, 80);
        if (id) db.prepare('DELETE FROM relatorios WHERE id = ? OR client_id = ?').run(id, id);
      }
      processed.push(opId);
    } catch (err) {
      failed.push({ opId, error: err instanceof Error ? err.message : 'Erro ao sincronizar.' });
    }
  }

  res.json({ processed, failed });
});

async function start() {
  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-client-ws',
          enforce: 'post',
          transform(code, id) {
            if (!id.replace(/\\/g, '/').includes('/vite/dist/client/client.mjs')) {
              return null;
            }
            const next = code.replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* WebSocket disabled in middleware mode */'
            );
            return next === code ? null : { code: next, map: null };
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Relatório Técnico Multiempresa rodando em http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Erro ao iniciar servidor:', err);
  process.exit(1);
});
