import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Briefcase,
  Building2,
  Check,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  BRAND_COLOR_PRESETS,
  type Condominio,
  type Empresa,
  type FuncaoEquipe,
  type MembroEquipe,
} from '../shared/types';
import type { EmpresaInput } from '../lib/api';
import { compressLogoFile } from '../lib/image';
import { CompanyLogo } from './CompanyLogo';

interface CadastrosViewProps {
  activeEmpresa: Empresa;
  empresas: Empresa[];
  condominios: Condominio[];
  equipe: MembroEquipe[];
  onSelectEmpresa: (empresaId: string) => void;
  onSaveEmpresa: (data: EmpresaInput) => Promise<Empresa>;
  onDeleteEmpresa: (id: string) => Promise<void>;
  onSaveCondominio: (data: {
    id?: string;
    nome: string;
    sindico: string;
    zelador: string;
  }) => Promise<void>;
  onDeleteCondominio: (id: string) => Promise<void>;
  onSaveMembro: (data: {
    id?: string;
    nome: string;
    funcao: FuncaoEquipe;
  }) => Promise<void>;
  onDeleteMembro: (id: string) => Promise<void>;
}

const FUNCAO_LABEL: Record<FuncaoEquipe, string> = {
  tecnico: 'Técnico',
  ajudante: 'Ajudante / Auxiliar',
  ambos: 'Técnico e Ajudante',
};

const EMPTY_EMPRESA_FORM: EmpresaInput = {
  nome_fantasia: '',
  subtitulo: '',
  razao_social: '',
  cnpj: '',
  telefone: '',
  email: '',
  endereco: '',
  titulo_documento: 'RELATÓRIO TÉCNICO',
  texto_validade: 'Válido como comprovante de serviço',
  logo_data_url: null,
  cor_topo: '#0B1F3A',
  cor_primaria: '#1D4ED8',
  cor_secundaria: '#0F2942',
  padrao: 0,
};

export function CadastrosView({
  activeEmpresa,
  empresas,
  condominios,
  equipe,
  onSelectEmpresa,
  onSaveEmpresa,
  onDeleteEmpresa,
  onSaveCondominio,
  onDeleteCondominio,
  onSaveMembro,
  onDeleteMembro,
}: CadastrosViewProps) {
  const [subTab, setSubTab] = useState<'condominios' | 'equipe' | 'empresas'>('condominios');
  const [search, setSearch] = useState('');

  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // Modal Condomínio
  const [condoModal, setCondoModal] = useState<null | {
    id?: string;
    nome: string;
    sindico: string;
    zelador: string;
  }>(null);
  const [savingCondo, setSavingCondo] = useState(false);
  const [condoError, setCondoError] = useState('');
  const [deleteCondoTarget, setDeleteCondoTarget] = useState<Condominio | null>(null);

  // Modal Equipe
  const [membroModal, setMembroModal] = useState<null | {
    id?: string;
    nome: string;
    funcao: FuncaoEquipe;
  }>(null);
  const [savingMembro, setSavingMembro] = useState(false);
  const [membroError, setMembroError] = useState('');
  const [deleteMembroTarget, setDeleteMembroTarget] = useState<MembroEquipe | null>(null);

  // Modal Empresa (Personalização / White-label)
  const [empresaModal, setEmpresaModal] = useState<EmpresaInput | null>(null);
  const [savingEmpresa, setSavingEmpresa] = useState(false);
  const [empresaError, setEmpresaError] = useState('');
  const [processingLogo, setProcessingLogo] = useState(false);
  const [deleteEmpresaTarget, setDeleteEmpresaTarget] = useState<Empresa | null>(null);

  const colorPrimary = activeEmpresa.cor_primaria || '#D91B23';
  const colorSecondary = activeEmpresa.cor_secundaria || '#0F2942';

  const filteredCondos = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return condominios;
    return condominios.filter(
      (c) =>
        c.nome.toLowerCase().includes(q) ||
        c.sindico.toLowerCase().includes(q) ||
        c.zelador.toLowerCase().includes(q)
    );
  }, [condominios, search]);

  const filteredEquipe = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return equipe;
    return equipe.filter((m) => m.nome.toLowerCase().includes(q));
  }, [equipe, search]);

  const filteredEmpresas = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return empresas;
    return empresas.filter(
      (e) =>
        e.nome_fantasia.toLowerCase().includes(q) ||
        e.razao_social.toLowerCase().includes(q) ||
        e.cnpj.toLowerCase().includes(q)
    );
  }, [empresas, search]);

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !empresaModal) return;
    setProcessingLogo(true);
    setEmpresaError('');
    try {
      const dataUrl = await compressLogoFile(file, 420);
      setEmpresaModal({ ...empresaModal, logo_data_url: dataUrl });
    } catch {
      setEmpresaError('Não foi possível carregar esta logo. Use PNG, JPG ou WEBP.');
    } finally {
      setProcessingLogo(false);
    }
  };

  const submitEmpresa = async (e: FormEvent) => {
    e.preventDefault();
    if (!empresaModal) return;
    if (!empresaModal.nome_fantasia.trim()) {
      setEmpresaError('Informe o nome da empresa.');
      return;
    }
    setSavingEmpresa(true);
    setEmpresaError('');
    try {
      const saved = await onSaveEmpresa({
        ...empresaModal,
        nome_fantasia: empresaModal.nome_fantasia.trim(),
        subtitulo: empresaModal.subtitulo.trim(),
        razao_social: empresaModal.razao_social.trim(),
        cnpj: empresaModal.cnpj.trim(),
        telefone: empresaModal.telefone.trim(),
        email: empresaModal.email.trim(),
        endereco: empresaModal.endereco.trim(),
        titulo_documento: empresaModal.titulo_documento.trim() || 'RELATÓRIO TÉCNICO',
        texto_validade:
          empresaModal.texto_validade.trim() || 'Válido como comprovante de serviço',
      });
      if (!empresaModal.id) {
        onSelectEmpresa(saved.id);
      }
      setEmpresaModal(null);
    } catch (err) {
      setEmpresaError(err instanceof Error ? err.message : 'Erro ao salvar empresa.');
    } finally {
      setSavingEmpresa(false);
    }
  };

  const submitCondo = async (e: FormEvent) => {
    e.preventDefault();
    if (!condoModal) return;
    if (!condoModal.nome.trim()) {
      setCondoError('Informe o nome do condomínio/posto.');
      return;
    }
    setSavingCondo(true);
    setCondoError('');
    try {
      await onSaveCondominio({
        id: condoModal.id,
        nome: condoModal.nome.trim(),
        sindico: condoModal.sindico.trim(),
        zelador: condoModal.zelador.trim(),
      });
      setCondoModal(null);
    } catch (err) {
      setCondoError(err instanceof Error ? err.message : 'Erro ao salvar condomínio.');
    } finally {
      setSavingCondo(false);
    }
  };

  const submitMembro = async (e: FormEvent) => {
    e.preventDefault();
    if (!membroModal) return;
    if (!membroModal.nome.trim()) {
      setMembroError('Informe o nome do profissional.');
      return;
    }
    setSavingMembro(true);
    setMembroError('');
    try {
      await onSaveMembro({
        id: membroModal.id,
        nome: membroModal.nome.trim(),
        funcao: membroModal.funcao,
      });
      setMembroModal(null);
    } catch (err) {
      setMembroError(err instanceof Error ? err.message : 'Erro ao salvar profissional.');
    } finally {
      setSavingMembro(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-28 md:pb-12 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl" style={{ color: colorSecondary }}>
            Cadastros
          </h1>
          <p className="text-xs text-slate-600 tabular-nums">
            {empresas.length} {empresas.length === 1 ? 'empresa' : 'empresas'} ·{' '}
            {condominios.length} postos em {activeEmpresa.nome_fantasia} · {equipe.length} na
            equipe
          </p>
        </div>

        {/* Abas segmentadas */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-xl w-full sm:w-auto overflow-x-auto">
          {[
            { id: 'condominios' as const, label: 'Condomínios', icon: Building2 },
            { id: 'equipe' as const, label: 'Equipe', icon: Users },
            { id: 'empresas' as const, label: 'Empresas', icon: Briefcase },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSubTab(item.id);
                  setSearch('');
                }}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer"
                style={
                  active
                    ? { backgroundColor: colorSecondary, color: '#FFFFFF' }
                    : { color: '#334155' }
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Busca + Novo */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              subTab === 'condominios'
                ? 'Buscar condomínio, síndico ou zelador...'
                : subTab === 'equipe'
                ? 'Buscar técnico ou ajudante...'
                : 'Buscar empresa, razão social ou CNPJ...'
            }
            className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            if (subTab === 'condominios') {
              setCondoError('');
              setCondoModal({ nome: '', sindico: '', zelador: '' });
            } else if (subTab === 'equipe') {
              setMembroError('');
              setMembroModal({ nome: '', funcao: 'tecnico' });
            } else {
              setEmpresaError('');
              setEmpresaModal({ ...EMPTY_EMPRESA_FORM });
            }
          }}
          className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-5 rounded-xl text-white text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
          style={{ backgroundColor: colorPrimary }}
        >
          <Plus className="w-4 h-4" />
          <span>
            {subTab === 'condominios'
              ? 'Novo condomínio'
              : subTab === 'equipe'
              ? 'Novo profissional'
              : 'Nova empresa'}
          </span>
        </button>
      </div>

      {/* Lista de Empresas (Multiempresa / White-label) */}
      {subTab === 'empresas' && (
        <div className="space-y-3">
          {filteredEmpresas.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
              Nenhuma empresa encontrada.
            </div>
          ) : (
            filteredEmpresas.map((emp) => {
              const isSelected = emp.id === activeEmpresa.id;
              return (
                <div
                  key={emp.id}
                  className={`rounded-2xl bg-white border overflow-hidden shadow-sm transition-colors ${
                    isSelected ? 'border-slate-900 ring-1 ring-slate-900/10' : 'border-slate-200'
                  }`}
                >
                  {/* Mini faixa de identidade */}
                  <div
                    className="px-4 py-3 flex items-center justify-between gap-3"
                    style={{ backgroundColor: emp.cor_topo }}
                  >
                    <CompanyLogo
                      nome={emp.nome_fantasia}
                      subtitulo={emp.subtitulo}
                      logoUrl={emp.logo_data_url}
                      primaryColor={emp.cor_primaria}
                      compact
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className="w-4 h-4 rounded-full border border-white/40"
                        title="Cor do topo"
                        style={{ backgroundColor: emp.cor_topo }}
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-white/40"
                        title="Cor principal"
                        style={{ backgroundColor: emp.cor_primaria }}
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-white/40"
                        title="Cor secundária"
                        style={{ backgroundColor: emp.cor_secundaria }}
                      />
                    </div>
                  </div>
                  <div className="h-1.5 w-full" style={{ backgroundColor: emp.cor_primaria }} />

                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {emp.razao_social || emp.nome_fantasia}
                      </p>
                      <p className="text-xs text-slate-600 flex flex-wrap gap-x-2 gap-y-0.5">
                        <span className="font-mono-num">
                          {emp.cnpj ? `CNPJ ${emp.cnpj}` : 'CNPJ não informado'}
                        </span>
                        {emp.telefone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{emp.telefone}</span>
                          </>
                        )}
                        {emp.padrao === 1 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-800">Padrão</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onSelectEmpresa(emp.id)}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 rounded-lg text-xs font-bold cursor-pointer"
                        style={
                          isSelected
                            ? { backgroundColor: emp.cor_secundaria, color: '#FFFFFF' }
                            : {
                                backgroundColor: '#F1F5F9',
                                color: '#0F172A',
                              }
                        }
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                        <span>{isSelected ? 'Empresa ativa' : 'Usar esta empresa'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEmpresaError('');
                          setEmpresaModal({
                            id: emp.id,
                            nome_fantasia: emp.nome_fantasia,
                            subtitulo: emp.subtitulo,
                            razao_social: emp.razao_social,
                            cnpj: emp.cnpj,
                            telefone: emp.telefone,
                            email: emp.email,
                            endereco: emp.endereco,
                            titulo_documento: emp.titulo_documento,
                            texto_validade: emp.texto_validade,
                            logo_data_url: emp.logo_data_url,
                            cor_topo: emp.cor_topo,
                            cor_primaria: emp.cor_primaria,
                            cor_secundaria: emp.cor_secundaria,
                            padrao: emp.padrao,
                          });
                        }}
                        className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                        <span>Personalizar</span>
                      </button>

                      {empresas.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setDeleteEmpresaTarget(emp)}
                          aria-label={`Excluir ${emp.nome_fantasia}`}
                          className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[#D91B23] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Condomínios */}
      {subTab === 'condominios' && (
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100 overflow-hidden shadow-sm">
          {filteredCondos.length === 0 ? (
            <div className="p-8 text-center space-y-1">
              <p className="text-sm font-semibold" style={{ color: colorSecondary }}>
                Nenhum condomínio cadastrado em {activeEmpresa.nome_fantasia}.
              </p>
              <p className="text-xs text-slate-500">
                Clique em "Novo condomínio" para adicionar os postos desta empresa.
              </p>
            </div>
          ) : (
            filteredCondos.map((c) => (
              <div
                key={c.id}
                className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <h2
                    className="text-sm sm:text-base font-bold truncate"
                    style={{ color: colorSecondary }}
                  >
                    {c.nome}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5">
                    <span>
                      Síndico:{' '}
                      <strong
                        className={c.sindico ? 'text-slate-800' : 'text-slate-400 font-normal'}
                      >
                        {c.sindico || 'em branco'}
                      </strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Zelador:{' '}
                      <strong
                        className={c.zelador ? 'text-slate-800' : 'text-slate-400 font-normal'}
                      >
                        {c.zelador || 'em branco'}
                      </strong>
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCondoError('');
                      setCondoModal({
                        id: c.id,
                        nome: c.nome,
                        sindico: c.sindico,
                        zelador: c.zelador,
                      });
                    }}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span className="hidden sm:inline">Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteCondoTarget(c)}
                    aria-label={`Excluir ${c.nome}`}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[#D91B23] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Equipe */}
      {subTab === 'equipe' && (
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100 overflow-hidden shadow-sm">
          {filteredEquipe.length === 0 ? (
            <div className="p-8 text-center space-y-1">
              <p className="text-sm font-semibold" style={{ color: colorSecondary }}>
                Nenhum técnico ou ajudante em {activeEmpresa.nome_fantasia}.
              </p>
              <p className="text-xs text-slate-500">
                Cadastre sua equipe para reaproveitar rapidamente em todos os relatórios.
              </p>
            </div>
          ) : (
            filteredEquipe.map((m) => (
              <div
                key={m.id}
                className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <h2
                    className="text-sm sm:text-base font-bold truncate"
                    style={{ color: colorSecondary }}
                  >
                    {m.nome}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">{FUNCAO_LABEL[m.funcao]}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setMembroError('');
                      setMembroModal({ id: m.id, nome: m.nome, funcao: m.funcao });
                    }}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span className="hidden sm:inline">Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteMembroTarget(m)}
                    aria-label={`Excluir ${m.nome}`}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[#D91B23] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Modal Personalizar / Criar Empresa */}
      {empresaModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4">
          <form
            onSubmit={submitEmpresa}
            className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200 flex flex-col"
          >
            <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-5 py-3.5 flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900">
                {empresaModal.id ? 'Personalizar empresa' : 'Nova empresa'}
              </h3>
              <button
                type="button"
                onClick={() => setEmpresaModal(null)}
                aria-label="Fechar"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Prévia ao vivo do cabeçalho */}
              <div className="rounded-xl overflow-hidden border border-slate-300 shadow-sm">
                <div
                  className="px-4 py-4 flex items-center justify-between gap-3"
                  style={{ backgroundColor: empresaModal.cor_topo }}
                >
                  <CompanyLogo
                    nome={empresaModal.nome_fantasia || 'Sua Empresa'}
                    subtitulo={empresaModal.subtitulo || 'SUBTÍTULO'}
                    logoUrl={empresaModal.logo_data_url}
                    primaryColor={empresaModal.cor_primaria}
                  />
                </div>
                <div
                  className="px-4 py-1.5 text-center font-display font-bold text-sm tracking-[0.14em] text-white uppercase"
                  style={{ backgroundColor: empresaModal.cor_primaria }}
                >
                  {empresaModal.titulo_documento || 'RELATÓRIO TÉCNICO'}
                </div>
              </div>

              {/* Upload de Logo */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Logo da empresa (PNG, JPG ou WEBP)
                </span>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
                <div className="flex items-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    disabled={processingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs font-bold cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {processingLogo
                        ? 'Processando...'
                        : empresaModal.logo_data_url
                        ? 'Trocar logo'
                        : 'Enviar logo'}
                    </span>
                  </button>
                  {empresaModal.logo_data_url && (
                    <button
                      type="button"
                      onClick={() => setEmpresaModal({ ...empresaModal, logo_data_url: null })}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-[#D91B23] text-xs font-bold cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Remover logo</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Dados da empresa */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome fantasia / Marca *
                  </label>
                  <input
                    type="text"
                    required
                    value={empresaModal.nome_fantasia}
                    onChange={(e) =>
                      setEmpresaModal({ ...empresaModal, nome_fantasia: e.target.value })
                    }
                    placeholder="Ex.: SJC Soluções ou Cast"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subtítulo (abaixo da marca)
                  </label>
                  <input
                    type="text"
                    value={empresaModal.subtitulo}
                    onChange={(e) =>
                      setEmpresaModal({ ...empresaModal, subtitulo: e.target.value })
                    }
                    placeholder="Ex.: SEGURANÇA E TECNOLOGIA"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Razão social (rodapé do PDF)
                  </label>
                  <input
                    type="text"
                    value={empresaModal.razao_social}
                    onChange={(e) =>
                      setEmpresaModal({ ...empresaModal, razao_social: e.target.value })
                    }
                    placeholder="Ex.: Cast Tecnologia e Segurança LTDA"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">CNPJ</label>
                  <input
                    type="text"
                    value={empresaModal.cnpj}
                    onChange={(e) => setEmpresaModal({ ...empresaModal, cnpj: e.target.value })}
                    placeholder="00.000.000/0001-00"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="text"
                    value={empresaModal.telefone}
                    onChange={(e) =>
                      setEmpresaModal({ ...empresaModal, telefone: e.target.value })
                    }
                    placeholder="(12) 99999-9999"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail</label>
                  <input
                    type="email"
                    value={empresaModal.email}
                    onChange={(e) => setEmpresaModal({ ...empresaModal, email: e.target.value })}
                    placeholder="contato@empresa.com.br"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Endereço (opcional)
                  </label>
                  <input
                    type="text"
                    value={empresaModal.endereco}
                    onChange={(e) =>
                      setEmpresaModal({ ...empresaModal, endereco: e.target.value })
                    }
                    placeholder="Cidade / UF ou endereço completo"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Título da faixa do relatório
                  </label>
                  <input
                    type="text"
                    value={empresaModal.titulo_documento}
                    onChange={(e) =>
                      setEmpresaModal({ ...empresaModal, titulo_documento: e.target.value })
                    }
                    placeholder="RELATÓRIO TÉCNICO"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Texto de validade no rodapé
                  </label>
                  <input
                    type="text"
                    value={empresaModal.texto_validade}
                    onChange={(e) =>
                      setEmpresaModal({ ...empresaModal, texto_validade: e.target.value })
                    }
                    placeholder="Válido como comprovante de serviço"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                </div>
              </div>

              {/* Paleta e Cores */}
              <div className="space-y-3">
                <span className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
                  Cores da identidade visual
                </span>

                <div className="flex flex-wrap gap-2">
                  {BRAND_COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        setEmpresaModal({
                          ...empresaModal,
                          cor_topo: preset.cor_topo,
                          cor_primaria: preset.cor_primaria,
                          cor_secundaria: preset.cor_secundaria,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      <span
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: preset.cor_topo }}
                      />
                      <span
                        className="w-3 h-3 rounded-full -ml-1"
                        style={{ backgroundColor: preset.cor_primaria }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-3">
                  {[
                    { key: 'cor_topo' as const, label: 'Topo' },
                    { key: 'cor_primaria' as const, label: 'Faixa / Destaque' },
                    { key: 'cor_secundaria' as const, label: 'Títulos' },
                  ].map((c) => (
                    <label
                      key={c.key}
                      className="flex flex-col gap-1 text-xs font-semibold text-slate-700"
                    >
                      <span>{c.label}</span>
                      <div className="flex items-center gap-2 min-h-[42px] px-2 rounded-lg border border-slate-300 bg-white">
                        <input
                          type="color"
                          value={empresaModal[c.key]}
                          onChange={(e) =>
                            setEmpresaModal({ ...empresaModal, [c.key]: e.target.value })
                          }
                          className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
                        />
                        <span className="font-mono-num text-[11px] text-slate-600 uppercase truncate">
                          {empresaModal[c.key]}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={empresaModal.padrao === 1}
                  onChange={(e) =>
                    setEmpresaModal({ ...empresaModal, padrao: e.target.checked ? 1 : 0 })
                  }
                  className="w-4 h-4 accent-slate-900"
                />
                <span>Definir como empresa padrão ao abrir o aplicativo</span>
              </label>

              {empresaError && (
                <p className="text-xs font-medium text-[#D91B23]">{empresaError}</p>
              )}
            </div>

            <div className="sticky bottom-0 bg-slate-50 border-t border-slate-200 px-5 py-3.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setEmpresaModal(null)}
                className="min-h-[46px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingEmpresa}
                className="min-h-[46px] rounded-xl disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                style={{ backgroundColor: empresaModal.cor_primaria }}
              >
                {savingEmpresa ? 'Salvando...' : 'Salvar empresa'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Condomínio */}
      {condoModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={submitCondo}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold" style={{ color: colorSecondary }}>
                  {condoModal.id ? 'Editar condomínio / posto' : `Novo condomínio (${activeEmpresa.nome_fantasia})`}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Não é cadastrado nome de porteiro — no relatório existe a opção Portaria.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCondoModal(null)}
                aria-label="Fechar"
                className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: colorSecondary }}>
                  Nome do condomínio / posto *
                </label>
                <input
                  type="text"
                  required
                  value={condoModal.nome}
                  onChange={(e) => setCondoModal({ ...condoModal, nome: e.target.value })}
                  placeholder="Ex.: Residencial Colorado"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: colorSecondary }}>
                  Nome do síndico
                </label>
                <input
                  type="text"
                  value={condoModal.sindico}
                  onChange={(e) => setCondoModal({ ...condoModal, sindico: e.target.value })}
                  placeholder="Deixe em branco se ainda não souber"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: colorSecondary }}>
                  Nome do zelador
                </label>
                <input
                  type="text"
                  value={condoModal.zelador}
                  onChange={(e) => setCondoModal({ ...condoModal, zelador: e.target.value })}
                  placeholder="Deixe em branco se ainda não souber"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
              </div>
            </div>

            {condoError && <p className="text-xs font-medium text-[#D91B23]">{condoError}</p>}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setCondoModal(null)}
                className="min-h-[46px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingCondo}
                className="min-h-[46px] rounded-xl disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                style={{ backgroundColor: colorSecondary }}
              >
                {savingCondo ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Equipe */}
      {membroModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={submitMembro}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold" style={{ color: colorSecondary }}>
                {membroModal.id ? 'Editar profissional' : `Novo profissional (${activeEmpresa.nome_fantasia})`}
              </h3>
              <button
                type="button"
                onClick={() => setMembroModal(null)}
                aria-label="Fechar"
                className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: colorSecondary }}>
                  Nome completo *
                </label>
                <input
                  type="text"
                  required
                  value={membroModal.nome}
                  onChange={(e) => setMembroModal({ ...membroModal, nome: e.target.value })}
                  placeholder="Ex.: João Marcos"
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: colorSecondary }}>
                  Função *
                </label>
                <select
                  value={membroModal.funcao}
                  onChange={(e) =>
                    setMembroModal({ ...membroModal, funcao: e.target.value as FuncaoEquipe })
                  }
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  <option value="tecnico">Técnico</option>
                  <option value="ajudante">Ajudante / Auxiliar</option>
                  <option value="ambos">Técnico e Ajudante</option>
                </select>
              </div>
            </div>

            {membroError && <p className="text-xs font-medium text-[#D91B23]">{membroError}</p>}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setMembroModal(null)}
                className="min-h-[46px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingMembro}
                className="min-h-[46px] rounded-xl disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                style={{ backgroundColor: colorSecondary }}
              >
                {savingMembro ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmações de exclusão */}
      {deleteCondoTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold" style={{ color: colorSecondary }}>
              Excluir condomínio?
            </h3>
            <p className="text-sm text-slate-600">
              Deseja remover <strong>{deleteCondoTarget.nome}</strong> da lista de cadastros?
              Relatórios antigos continuarão intactos no histórico.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteCondoTarget(null)}
                className="min-h-[46px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteCondominio(deleteCondoTarget.id);
                  setDeleteCondoTarget(null);
                }}
                className="min-h-[46px] rounded-xl bg-[#D91B23] hover:bg-[#b3151b] text-white text-sm font-bold cursor-pointer"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteMembroTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold" style={{ color: colorSecondary }}>
              Excluir profissional?
            </h3>
            <p className="text-sm text-slate-600">
              Deseja remover <strong>{deleteMembroTarget.nome}</strong> da equipe?
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteMembroTarget(null)}
                className="min-h-[46px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteMembro(deleteMembroTarget.id);
                  setDeleteMembroTarget(null);
                }}
                className="min-h-[46px] rounded-xl bg-[#D91B23] hover:bg-[#b3151b] text-white text-sm font-bold cursor-pointer"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteEmpresaTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Excluir empresa?</h3>
            <p className="text-sm text-slate-600">
              Deseja remover <strong>{deleteEmpresaTarget.nome_fantasia}</strong>? Relatórios já
              emitidos permanecerão salvos com o histórico visual original.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteEmpresaTarget(null)}
                className="min-h-[46px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteEmpresa(deleteEmpresaTarget.id);
                  setDeleteEmpresaTarget(null);
                }}
                className="min-h-[46px] rounded-xl bg-[#D91B23] hover:bg-[#b3151b] text-white text-sm font-bold cursor-pointer"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
