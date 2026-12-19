import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ChevronDown,
  FilePlus2,
  History,
  LogOut,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import {
  DEFAULT_EMPRESA_ID,
  DEFAULT_EMPRESA_SEED,
  type Condominio,
  type Empresa,
  type FuncaoEquipe,
  type MembroEquipe,
  type Relatorio,
} from './shared/types';
import { api, ApiError, type EmpresaInput } from './lib/api';
import { makeClientId } from './lib/format';
import { offlineDb } from './lib/offlineDb';
import { useOnlineStatus } from './lib/useOnlineStatus';
import { AuthGate } from './components/AuthGate';
import { CadastrosView } from './components/CadastrosView';
import { CompanyLogo } from './components/CompanyLogo';
import { HistoryView } from './components/HistoryView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReportFormView } from './components/ReportFormView';
import { ReportPreviewModal } from './components/ReportPreviewModal';

type AppTab = 'novo' | 'historico' | 'cadastros';

const OFFLINE_UNLOCK_KEY = 'alvo_device_unlocked';
const ACTIVE_EMPRESA_KEY = 'alvo_active_empresa_id';

const FALLBACK_EMPRESA: Empresa = {
  ...DEFAULT_EMPRESA_SEED,
  created_at: '',
  updated_at: '',
};

export default function App() {
  const isOnline = useOnlineStatus();

  const [authChecking, setAuthChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [tab, setTab] = useState<AppTab>('novo');
  const [formKey, setFormKey] = useState(0);

  const [empresas, setEmpresas] = useState<Empresa[]>([FALLBACK_EMPRESA]);
  const [activeEmpresaId, setActiveEmpresaId] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_EMPRESA_KEY) || DEFAULT_EMPRESA_ID;
    } catch {
      return DEFAULT_EMPRESA_ID;
    }
  });

  const [allCondominios, setAllCondominios] = useState<Condominio[]>([]);
  const [allEquipe, setAllEquipe] = useState<MembroEquipe[]>([]);
  const [allRelatorios, setAllRelatorios] = useState<Relatorio[]>([]);

  const [pendingOpsCount, setPendingOpsCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [previewReport, setPreviewReport] = useState<Relatorio | null>(null);
  const [toast, setToast] = useState<string>('');

  const activeEmpresa = useMemo(() => {
    return (
      empresas.find((e) => e.id === activeEmpresaId) ||
      empresas.find((e) => e.padrao === 1) ||
      empresas[0] ||
      FALLBACK_EMPRESA
    );
  }, [empresas, activeEmpresaId]);

  const condominios = useMemo(
    () => allCondominios.filter((c) => (c.empresa_id || DEFAULT_EMPRESA_ID) === activeEmpresa.id),
    [allCondominios, activeEmpresa.id]
  );

  const equipe = useMemo(
    () => allEquipe.filter((m) => (m.empresa_id || DEFAULT_EMPRESA_ID) === activeEmpresa.id),
    [allEquipe, activeEmpresa.id]
  );

  const relatorios = useMemo(
    () => allRelatorios.filter((r) => (r.empresa_id || DEFAULT_EMPRESA_ID) === activeEmpresa.id),
    [allRelatorios, activeEmpresa.id]
  );

  const handleSelectEmpresa = useCallback((id: string) => {
    setActiveEmpresaId(id);
    setFormKey((k) => k + 1);
    try {
      localStorage.setItem(ACTIVE_EMPRESA_KEY, id);
    } catch {
      // ignore
    }
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? '' : prev));
    }, 3500);
  }, []);

  const refreshPendingCount = useCallback(async () => {
    const outbox = await offlineDb.getOutbox();
    setPendingOpsCount(outbox.length);
  }, []);

  const loadOfflineCache = useCallback(async () => {
    const [cachedEmp, cachedCondos, cachedEquipe, cachedRels, outbox] = await Promise.all([
      offlineDb.getEmpresas(),
      offlineDb.getCondominios(),
      offlineDb.getEquipe(),
      offlineDb.getRelatorios(),
      offlineDb.getOutbox(),
    ]);
    if (cachedEmp.length > 0) {
      cachedEmp.sort(
        (a, b) => b.padrao - a.padrao || a.nome_fantasia.localeCompare(b.nome_fantasia, 'pt-BR')
      );
      setEmpresas(cachedEmp);
    }
    cachedCondos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    cachedEquipe.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    cachedRels.sort((a, b) =>
      `${b.data_servico}T${b.created_at}`.localeCompare(`${a.data_servico}T${a.created_at}`)
    );
    setAllCondominios(cachedCondos);
    setAllEquipe(cachedEquipe);
    setAllRelatorios(cachedRels);
    setPendingOpsCount(outbox.length);
  }, []);

  const fetchAllFromServer = useCallback(async () => {
    setLoadingData(true);
    try {
      const [empRes, cRes, eRes, rRes] = await Promise.all([
        api.getEmpresas(),
        api.getCondominios(),
        api.getEquipe(),
        api.getRelatorios(),
      ]);
      if (empRes.empresas.length > 0) {
        setEmpresas(empRes.empresas);
        await offlineDb.saveEmpresas(empRes.empresas);
      }
      setAllCondominios(cRes.condominios);
      setAllEquipe(eRes.equipe);
      setAllRelatorios(rRes.relatorios);
      await Promise.all([
        offlineDb.saveCondominios(cRes.condominios),
        offlineDb.saveEquipe(eRes.equipe),
        offlineDb.saveRelatorios(rRes.relatorios),
      ]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthenticated(false);
        return;
      }
      await loadOfflineCache();
    } finally {
      setLoadingData(false);
    }
  }, [loadOfflineCache]);

  const syncPendingOps = useCallback(async () => {
    if (!isOnline || !authenticated) return;
    const outbox = await offlineDb.getOutbox();
    if (outbox.length === 0) return;

    setSyncing(true);
    try {
      const res = await api.syncOutbox(outbox);
      for (const opId of res.processed) {
        await offlineDb.removeOutboxOp(opId);
      }
      await refreshPendingCount();
      if (res.processed.length > 0) {
        showToast(`${res.processed.length} alteração(ões) sincronizada(s) com o banco.`);
        await fetchAllFromServer();
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setAuthenticated(false);
      }
    } finally {
      setSyncing(false);
    }
  }, [isOnline, authenticated, fetchAllFromServer, refreshPendingCount, showToast]);

  // Verifica sessão ao abrir
  useEffect(() => {
    let active = true;
    async function check() {
      await loadOfflineCache();
      if (!navigator.onLine) {
        const wasUnlocked = localStorage.getItem(OFFLINE_UNLOCK_KEY) === '1';
        if (active) {
          setAuthenticated(wasUnlocked);
          setNeedsSetup(false);
          setAuthChecking(false);
        }
        return;
      }

      try {
        const status = await api.getAuthStatus();
        if (!active) return;
        setNeedsSetup(status.needsSetup);
        setAuthenticated(status.authenticated);
        if (status.authenticated) {
          localStorage.setItem(OFFLINE_UNLOCK_KEY, '1');
        }
      } catch {
        const wasUnlocked = localStorage.getItem(OFFLINE_UNLOCK_KEY) === '1';
        if (!active) return;
        setAuthenticated(wasUnlocked);
      } finally {
        if (active) setAuthChecking(false);
      }
    }
    check();
    return () => {
      active = false;
    };
  }, [loadOfflineCache]);

  useEffect(() => {
    if (!authenticated) return;
    if (isOnline) {
      syncPendingOps().then(() => fetchAllFromServer());
    } else {
      loadOfflineCache();
    }
  }, [authenticated, isOnline, fetchAllFromServer, loadOfflineCache, syncPendingOps]);

  const handleAuthenticated = () => {
    localStorage.setItem(OFFLINE_UNLOCK_KEY, '1');
    setAuthenticated(true);
    setNeedsSetup(false);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore offline
    }
    localStorage.removeItem(OFFLINE_UNLOCK_KEY);
    setAuthenticated(false);
  };

  // --- Empresas ---
  const handleSaveEmpresa = async (data: EmpresaInput): Promise<Empresa> => {
    const now = new Date().toISOString();
    if (isOnline) {
      try {
        const res = data.id
          ? await api.updateEmpresa(data.id, data)
          : await api.createEmpresa(data);
        const saved = res.empresa;
        setEmpresas((prev) => {
          const base =
            saved.padrao === 1 ? prev.map((e) => ({ ...e, padrao: 0 })) : prev;
          const next = base.some((e) => e.id === saved.id)
            ? base.map((e) => (e.id === saved.id ? saved : e))
            : [...base, saved];
          return next.sort(
            (a, b) =>
              b.padrao - a.padrao || a.nome_fantasia.localeCompare(b.nome_fantasia, 'pt-BR')
          );
        });
        await offlineDb.putEmpresa(saved);
        showToast(data.id ? 'Identidade da empresa atualizada.' : 'Empresa cadastrada!');
        return saved;
      } catch (err) {
        if (err instanceof ApiError) throw err;
      }
    }

    const localId = data.id || makeClientId('emp');
    const localItem: Empresa = {
      id: localId,
      nome_fantasia: data.nome_fantasia,
      subtitulo: data.subtitulo,
      razao_social: data.razao_social,
      cnpj: data.cnpj,
      telefone: data.telefone,
      email: data.email,
      endereco: data.endereco,
      titulo_documento: data.titulo_documento,
      texto_validade: data.texto_validade,
      logo_data_url: data.logo_data_url,
      cor_topo: data.cor_topo,
      cor_primaria: data.cor_primaria,
      cor_secundaria: data.cor_secundaria,
      ativo: 1,
      padrao: data.padrao ? 1 : 0,
      created_at: now,
      updated_at: now,
    };
    setEmpresas((prev) => {
      const next = prev.some((e) => e.id === localId)
        ? prev.map((e) => (e.id === localId ? localItem : e))
        : [...prev, localItem];
      return next.sort(
        (a, b) => b.padrao - a.padrao || a.nome_fantasia.localeCompare(b.nome_fantasia, 'pt-BR')
      );
    });
    await offlineDb.putEmpresa(localItem);
    await offlineDb.addOutboxOp({
      opId: makeClientId('op'),
      type: 'upsert_empresa',
      payload: localItem as unknown as Record<string, unknown>,
      createdAt: now,
    });
    await refreshPendingCount();
    showToast('Empresa salva offline — será sincronizada ao reconectar.');
    return localItem;
  };

  const handleDeleteEmpresa = async (id: string) => {
    if (isOnline) {
      await api.deleteEmpresa(id);
    }
    setEmpresas((prev) => {
      const remaining = prev.filter((e) => e.id !== id);
      if (activeEmpresaId === id && remaining.length > 0) {
        handleSelectEmpresa(remaining[0].id);
      }
      return remaining;
    });
    await offlineDb.deleteEmpresa(id);
    showToast('Empresa removida.');
  };

  // --- Condomínios ---
  const handleSaveCondominio = async (data: {
    id?: string;
    nome: string;
    sindico: string;
    zelador: string;
  }) => {
    const now = new Date().toISOString();
    if (isOnline) {
      try {
        const res = data.id
          ? await api.updateCondominio(data.id, {
              nome: data.nome,
              sindico: data.sindico,
              zelador: data.zelador,
            })
          : await api.createCondominio({
              empresa_id: activeEmpresa.id,
              nome: data.nome,
              sindico: data.sindico,
              zelador: data.zelador,
            });
        const saved = res.condominio;
        setAllCondominios((prev) => {
          const next = prev.some((c) => c.id === saved.id)
            ? prev.map((c) => (c.id === saved.id ? saved : c))
            : [...prev, saved];
          return next.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        });
        await offlineDb.putCondominio(saved);
        showToast(data.id ? 'Condomínio atualizado.' : 'Condomínio cadastrado.');
        return;
      } catch (err) {
        if (err instanceof ApiError) throw err;
      }
    }

    const localId = data.id || makeClientId('posto');
    const localItem: Condominio = {
      id: localId,
      empresa_id: activeEmpresa.id,
      nome: data.nome,
      sindico: data.sindico,
      zelador: data.zelador,
      created_at: now,
      updated_at: now,
    };
    setAllCondominios((prev) => {
      const next = prev.some((c) => c.id === localId)
        ? prev.map((c) => (c.id === localId ? localItem : c))
        : [...prev, localItem];
      return next.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    });
    await offlineDb.putCondominio(localItem);
    await offlineDb.addOutboxOp({
      opId: makeClientId('op'),
      type: 'upsert_condominio',
      payload: localItem as unknown as Record<string, unknown>,
      createdAt: now,
    });
    await refreshPendingCount();
    showToast('Salvo offline — será sincronizado ao reconectar.');
  };

  const handleSaveAcompanhante = async (
    condominioId: string,
    tipo: 'sindico' | 'zelador',
    nome: string
  ): Promise<Condominio> => {
    const now = new Date().toISOString();
    if (isOnline) {
      try {
        const res = await api.patchAcompanhante(condominioId, tipo, nome);
        const updated = res.condominio;
        setAllCondominios((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
        await offlineDb.putCondominio(updated);
        showToast(`${tipo === 'sindico' ? 'Síndico' : 'Zelador'} vinculado ao posto.`);
        return updated;
      } catch (err) {
        if (err instanceof ApiError) throw err;
      }
    }

    const current = allCondominios.find((c) => c.id === condominioId);
    if (!current) throw new Error('Condomínio não encontrado.');
    const updated: Condominio = {
      ...current,
      [tipo]: nome,
      updated_at: now,
    };
    setAllCondominios((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    await offlineDb.putCondominio(updated);
    await offlineDb.addOutboxOp({
      opId: makeClientId('op'),
      type: 'patch_acompanhante',
      payload: { id: condominioId, tipo, nome },
      createdAt: now,
    });
    await refreshPendingCount();
    showToast('Pessoa vinculada offline — será sincronizada ao reconectar.');
    return updated;
  };

  const handleDeleteCondominio = async (id: string) => {
    if (isOnline) {
      await api.deleteCondominio(id);
    }
    setAllCondominios((prev) => prev.filter((c) => c.id !== id));
    await offlineDb.deleteCondominio(id);
    showToast('Condomínio removido.');
  };

  // --- Equipe ---
  const handleSaveMembro = async (data: {
    id?: string;
    nome: string;
    funcao: FuncaoEquipe;
  }): Promise<MembroEquipe> => {
    const now = new Date().toISOString();
    if (isOnline) {
      try {
        const res = data.id
          ? await api.updateMembro(data.id, { nome: data.nome, funcao: data.funcao, ativo: 1 })
          : await api.createMembro({
              empresa_id: activeEmpresa.id,
              nome: data.nome,
              funcao: data.funcao,
            });
        const saved = res.membro;
        setAllEquipe((prev) => {
          const next = prev.some((m) => m.id === saved.id)
            ? prev.map((m) => (m.id === saved.id ? saved : m))
            : [...prev, saved];
          return next.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        });
        await offlineDb.putMembro(saved);
        showToast(data.id ? 'Profissional atualizado.' : 'Profissional cadastrado.');
        return saved;
      } catch (err) {
        if (err instanceof ApiError) throw err;
      }
    }

    const localId = data.id || makeClientId('eq');
    const localItem: MembroEquipe = {
      id: localId,
      empresa_id: activeEmpresa.id,
      nome: data.nome,
      funcao: data.funcao,
      ativo: 1,
      created_at: now,
      updated_at: now,
    };
    setAllEquipe((prev) => {
      const next = prev.some((m) => m.id === localId)
        ? prev.map((m) => (m.id === localId ? localItem : m))
        : [...prev, localItem];
      return next.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    });
    await offlineDb.putMembro(localItem);
    await offlineDb.addOutboxOp({
      opId: makeClientId('op'),
      type: 'upsert_equipe',
      payload: localItem as unknown as Record<string, unknown>,
      createdAt: now,
    });
    await refreshPendingCount();
    showToast('Salvo offline — será sincronizado ao reconectar.');
    return localItem;
  };

  const handleDeleteMembro = async (id: string) => {
    if (isOnline) {
      await api.deleteMembro(id);
    }
    setAllEquipe((prev) => prev.filter((m) => m.id !== id));
    await offlineDb.deleteMembro(id);
    showToast('Profissional removido.');
  };

  // --- Relatórios ---
  const handleGenerateReport = async (draft: Relatorio): Promise<Relatorio> => {
    if (isOnline) {
      try {
        const res = await api.createRelatorio(draft);
        const saved = res.relatorio;
        setAllRelatorios((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
        await offlineDb.putRelatorio(saved);
        setPreviewReport(saved);
        showToast('Relatório salvo no histórico.');
        return saved;
      } catch (err) {
        if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
          throw err;
        }
      }
    }

    const offlineItem: Relatorio = { ...draft, pendingSync: true };
    setAllRelatorios((prev) => [offlineItem, ...prev]);
    await offlineDb.putRelatorio(offlineItem);
    await offlineDb.addOutboxOp({
      opId: makeClientId('op'),
      type: 'create_relatorio',
      payload: draft as unknown as Record<string, unknown>,
      createdAt: new Date().toISOString(),
    });
    await refreshPendingCount();
    setPreviewReport(offlineItem);
    showToast('Salvo offline — será sincronizado quando a internet voltar.');
    return offlineItem;
  };

  const handleDeleteReport = async (rel: Relatorio) => {
    if (isOnline && !rel.pendingSync) {
      try {
        await api.deleteRelatorio(rel.id);
      } catch (err) {
        if (err instanceof ApiError && err.status !== 404) {
          await offlineDb.addOutboxOp({
            opId: makeClientId('op'),
            type: 'delete_relatorio',
            payload: { id: rel.id },
            createdAt: new Date().toISOString(),
          });
          await refreshPendingCount();
        }
      }
    } else {
      await offlineDb.addOutboxOp({
        opId: makeClientId('op'),
        type: 'delete_relatorio',
        payload: { id: rel.client_id || rel.id },
        createdAt: new Date().toISOString(),
      });
      await refreshPendingCount();
    }

    setAllRelatorios((prev) => prev.filter((r) => r.id !== rel.id));
    await offlineDb.deleteRelatorio(rel.id);
    if (previewReport?.id === rel.id) setPreviewReport(null);
    showToast('Relatório excluído.');
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center p-6">
        <CompanyLogo
          nome={DEFAULT_EMPRESA_SEED.nome_fantasia}
          subtitulo={DEFAULT_EMPRESA_SEED.subtitulo}
          primaryColor={DEFAULT_EMPRESA_SEED.cor_primaria}
        />
        <p className="mt-4 text-xs text-slate-400">Carregando aplicativo...</p>
      </div>
    );
  }

  if (!authenticated) {
    return <AuthGate needsSetup={needsSetup} onAuthenticated={handleAuthenticated} />;
  }

  const brandFooterLine = [
    activeEmpresa.razao_social || activeEmpresa.nome_fantasia,
    activeEmpresa.cnpj ? `CNPJ ${activeEmpresa.cnpj}` : '',
    activeEmpresa.subtitulo || '',
  ].filter(Boolean);

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col">
      {/* Cabeçalho dinâmico com a marca da empresa ativa */}
      <header
        className="sticky top-0 z-30 border-b border-white/10 pt-safe transition-colors"
        style={{ backgroundColor: activeEmpresa.cor_topo }}
      >
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-3">
            <CompanyLogo
              nome={activeEmpresa.nome_fantasia}
              subtitulo={activeEmpresa.subtitulo}
              logoUrl={activeEmpresa.logo_data_url}
              primaryColor={activeEmpresa.cor_primaria}
              compact
            />

            {/* Seletor rápido de empresa */}
            <div className="relative shrink-0">
              <select
                aria-label="Selecionar empresa ativa"
                value={activeEmpresa.id}
                onChange={(e) => handleSelectEmpresa(e.target.value)}
                className="appearance-none min-h-[34px] pl-2.5 pr-7 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold cursor-pointer focus:outline-none max-w-[130px] sm:max-w-[180px] truncate"
              >
                {empresas.map((emp) => (
                  <option key={emp.id} value={emp.id} className="text-slate-900 bg-white">
                    {emp.nome_fantasia}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none w-3.5 h-3.5 text-white/80 absolute right-2 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {/* Navegação Desktop */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
            {[
              { id: 'novo' as AppTab, label: 'Novo Relatório' },
              { id: 'historico' as AppTab, label: 'Histórico' },
              { id: 'cadastros' as AppTab, label: 'Cadastros' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer"
                style={{
                  color: tab === item.id ? '#FFFFFF' : '#CBD5E1',
                  borderColor: tab === item.id ? activeEmpresa.cor_primaria : 'transparent',
                }}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Ações */}
          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton />
            {pendingOpsCount > 0 && isOnline && (
              <button
                type="button"
                onClick={syncPendingOps}
                disabled={syncing}
                title="Sincronizar pendentes"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{pendingOpsCount}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              title="Bloquear aparelho"
              aria-label="Sair / bloquear aparelho"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Aviso offline / pendentes */}
      {(!isOnline || pendingOpsCount > 0) && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 shrink-0 text-amber-700" />
              <span className="font-medium">
                {!isOnline
                  ? 'Modo offline ativo — alterações serão sincronizadas quando a internet voltar.'
                  : `${pendingOpsCount} alteração(ões) aguardando sincronização com o banco.`}
              </span>
            </div>
            {isOnline && pendingOpsCount > 0 && (
              <button
                type="button"
                onClick={syncPendingOps}
                className="font-bold underline whitespace-nowrap cursor-pointer"
              >
                Sincronizar
              </button>
            )}
          </div>
        </div>
      )}

      {/* Conteúdo */}
      <main className="flex-1">
        {loadingData && allCondominios.length === 0 ? (
          <div className="max-w-4xl mx-auto px-4 py-12 text-center text-sm text-slate-500">
            Carregando dados...
          </div>
        ) : tab === 'novo' ? (
          <ReportFormView
            key={`${activeEmpresa.id}-${formKey}`}
            empresa={activeEmpresa}
            condominios={condominios}
            equipe={equipe}
            onSaveAcompanhante={handleSaveAcompanhante}
            onCreateMembro={(nome, funcao) => handleSaveMembro({ nome, funcao })}
            onGenerateReport={handleGenerateReport}
            onGoToCadastros={() => setTab('cadastros')}
          />
        ) : tab === 'historico' ? (
          <HistoryView
            empresa={activeEmpresa}
            relatorios={relatorios}
            onOpenPreview={setPreviewReport}
            onDeleteReport={handleDeleteReport}
          />
        ) : (
          <CadastrosView
            activeEmpresa={activeEmpresa}
            empresas={empresas}
            condominios={condominios}
            equipe={equipe}
            onSelectEmpresa={handleSelectEmpresa}
            onSaveEmpresa={handleSaveEmpresa}
            onDeleteEmpresa={handleDeleteEmpresa}
            onSaveCondominio={handleSaveCondominio}
            onDeleteCondominio={handleDeleteCondominio}
            onSaveMembro={async (d) => {
              await handleSaveMembro(d);
            }}
            onDeleteMembro={handleDeleteMembro}
          />
        )}
      </main>

      {/* Rodapé Desktop */}
      <footer className="hidden md:block border-t border-slate-200 bg-white px-6 py-4 text-center text-xs text-slate-500">
        {brandFooterLine.join(' · ')}
      </footer>

      {/* Navegação Inferior Mobile */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe">
        <div className="grid grid-cols-3 h-15">
          {[
            { id: 'novo' as AppTab, label: 'Relatório', icon: FilePlus2 },
            { id: 'historico' as AppTab, label: 'Histórico', icon: History },
            { id: 'cadastros' as AppTab, label: 'Cadastros', icon: Building2 },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors cursor-pointer"
                style={{ color: active ? activeEmpresa.cor_primaria : '#64748B' }}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-semibold">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Prévia Oficial do Documento */}
      {previewReport && (
        <ReportPreviewModal
          relatorio={previewReport}
          onClose={() => setPreviewReport(null)}
          onNewReport={() => {
            setPreviewReport(null);
            setFormKey((k) => k + 1);
            setTab('novo');
          }}
        />
      )}

      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] rounded-xl text-white px-4 py-2.5 text-xs font-semibold shadow-xl"
          style={{ backgroundColor: activeEmpresa.cor_secundaria }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
