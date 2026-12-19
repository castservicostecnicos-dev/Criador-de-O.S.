import type { AuthStatus, Condominio, Empresa, MembroEquipe, Relatorio } from '../shared/types';
import type { OutboxOp } from './offlineDb';

// Token mantido apenas em memória JS; a persistência no aparelho é feita via cookie HttpOnly seguro.
let inMemoryToken: string | null = null;

export function setMemoryToken(token: string | null): void {
  inMemoryToken = token;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  headers.set('X-Requested-With', 'ALVO');
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  const contentType = res.headers.get('Content-Type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(
      (data && typeof data.error === 'string' && data.error) || 'Erro na comunicação com o servidor.',
      res.status
    );
  }
  return data as T;
}

export interface EmpresaInput {
  id?: string;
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
  padrao?: number;
}

export const api = {
  getAuthStatus: () => apiFetch<AuthStatus>('/api/auth/status'),
  setupPassword: async (password: string) => {
    const res = await apiFetch<{ ok: boolean; token: string }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    setMemoryToken(res.token);
    return res;
  },
  login: async (password: string) => {
    const res = await apiFetch<{ ok: boolean; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    setMemoryToken(res.token);
    return res;
  },
  logout: async () => {
    await apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    setMemoryToken(null);
  },

  getEmpresas: () => apiFetch<{ empresas: Empresa[] }>('/api/empresas'),
  createEmpresa: (data: EmpresaInput) =>
    apiFetch<{ empresa: Empresa }>('/api/empresas', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateEmpresa: (id: string, data: EmpresaInput) =>
    apiFetch<{ empresa: Empresa }>(`/api/empresas/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteEmpresa: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/empresas/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getCondominios: (empresaId?: string) =>
    apiFetch<{ condominios: Condominio[] }>(
      empresaId
        ? `/api/condominios?empresa_id=${encodeURIComponent(empresaId)}`
        : '/api/condominios'
    ),
  createCondominio: (data: {
    id?: string;
    empresa_id: string;
    nome: string;
    sindico: string;
    zelador: string;
  }) =>
    apiFetch<{ condominio: Condominio }>('/api/condominios', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateCondominio: (id: string, data: { nome: string; sindico: string; zelador: string }) =>
    apiFetch<{ condominio: Condominio }>(`/api/condominios/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  patchAcompanhante: (id: string, tipo: 'sindico' | 'zelador', nome: string) =>
    apiFetch<{ condominio: Condominio }>(
      `/api/condominios/${encodeURIComponent(id)}/acompanhante`,
      {
        method: 'PATCH',
        body: JSON.stringify({ tipo, nome }),
      }
    ),
  deleteCondominio: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/condominios/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getEquipe: (empresaId?: string) =>
    apiFetch<{ equipe: MembroEquipe[] }>(
      empresaId ? `/api/equipe?empresa_id=${encodeURIComponent(empresaId)}` : '/api/equipe'
    ),
  createMembro: (data: { id?: string; empresa_id: string; nome: string; funcao: string }) =>
    apiFetch<{ membro: MembroEquipe }>('/api/equipe', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateMembro: (id: string, data: { nome: string; funcao: string; ativo?: number }) =>
    apiFetch<{ membro: MembroEquipe }>(`/api/equipe/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteMembro: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/equipe/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getRelatorios: (empresaId?: string) =>
    apiFetch<{ relatorios: Relatorio[] }>(
      empresaId
        ? `/api/relatorios?empresa_id=${encodeURIComponent(empresaId)}`
        : '/api/relatorios'
    ),
  createRelatorio: (data: Partial<Relatorio>) =>
    apiFetch<{ relatorio: Relatorio }>('/api/relatorios', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  deleteRelatorio: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/relatorios/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  syncOutbox: (ops: OutboxOp[]) =>
    apiFetch<{ processed: string[]; failed: { opId: string; error: string }[] }>('/api/sync', {
      method: 'POST',
      body: JSON.stringify({ ops }),
    }),
};
