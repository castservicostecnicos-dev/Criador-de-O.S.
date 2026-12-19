import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  FileText,
  Plus,
  RotateCcw,
  UserPlus,
  X,
} from 'lucide-react';
import {
  MODALIDADES,
  TIPOS_SERVICO,
  type AcompanhouTipo,
  type Condominio,
  type Empresa,
  type FuncaoEquipe,
  type MembroEquipe,
  type ModalidadeAtendimento,
  type Relatorio,
} from '../shared/types';
import {
  calcDurationText,
  getNowHHMM,
  getTodayISO,
  makeClientId,
  makeLocalReportNumber,
} from '../lib/format';
import { PhotoSlot } from './PhotoSlot';
import { SignaturePad } from './SignaturePad';

interface ReportFormViewProps {
  empresa: Empresa;
  condominios: Condominio[];
  equipe: MembroEquipe[];
  onSaveAcompanhante: (
    condominioId: string,
    tipo: 'sindico' | 'zelador',
    nome: string
  ) => Promise<Condominio>;
  onCreateMembro: (nome: string, funcao: FuncaoEquipe) => Promise<MembroEquipe>;
  onGenerateReport: (relatorio: Relatorio) => Promise<Relatorio>;
  onGoToCadastros: () => void;
}

export function ReportFormView({
  empresa,
  condominios,
  equipe,
  onSaveAcompanhante,
  onCreateMembro,
  onGenerateReport,
  onGoToCadastros,
}: ReportFormViewProps) {
  const [dataServico, setDataServico] = useState(getTodayISO());
  const [condominioId, setCondominioId] = useState('');
  const [tecnicoId, setTecnicoId] = useState('');
  const [ajudanteId, setAjudanteId] = useState('');
  const [acompanhouKey, setAcompanhouKey] = useState<string>('portaria');
  const [horaAbertura, setHoraAbertura] = useState('');
  const [horaFechamento, setHoraFechamento] = useState('');
  const [modalidade, setModalidade] = useState<ModalidadeAtendimento>('PRESENCIAL');
  const [tiposServico, setTiposServico] = useState<string[]>([]);
  const [descricao, setDescricao] = useState('');
  const [fotoAntes, setFotoAntes] = useState<string | null>(null);
  const [fotoDepois, setFotoDepois] = useState<string | null>(null);
  const [assinaturaTecnico, setAssinaturaTecnico] = useState<string | null>(null);
  const [assinaturaCliente, setAssinaturaCliente] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Modal "+" pessoa nova (Quem acompanhou)
  const [showAddPerson, setShowAddPerson] = useState(false);
  const [newPersonRole, setNewPersonRole] = useState<'sindico' | 'zelador' | 'porteiro' | null>(
    null
  );
  const [newPersonName, setNewPersonName] = useState('');
  const [savingPerson, setSavingPerson] = useState(false);
  const [personError, setPersonError] = useState('');

  // Modal cadastro rápido de Técnico / Ajudante
  const [showAddEquipe, setShowAddEquipe] = useState<'tecnico' | 'ajudante' | null>(null);
  const [newMembroNome, setNewMembroNome] = useState('');
  const [savingMembro, setSavingMembro] = useState(false);
  const [membroError, setMembroError] = useState('');

  const colorPrimary = empresa.cor_primaria || '#D91B23';
  const colorSecondary = empresa.cor_secundaria || '#0F2942';

  const selectedCondominio = useMemo(
    () => condominios.find((c) => c.id === condominioId) || null,
    [condominios, condominioId]
  );

  const tecnicosList = useMemo(
    () =>
      equipe.filter((m) => m.ativo === 1 && (m.funcao === 'tecnico' || m.funcao === 'ambos')),
    [equipe]
  );

  const ajudantesList = useMemo(
    () =>
      equipe.filter((m) => m.ativo === 1 && (m.funcao === 'ajudante' || m.funcao === 'ambos')),
    [equipe]
  );

  const selectedTecnico = useMemo(
    () => equipe.find((m) => m.id === tecnicoId) || null,
    [equipe, tecnicoId]
  );

  const selectedAjudante = useMemo(
    () => equipe.find((m) => m.id === ajudanteId) || null,
    [equipe, ajudanteId]
  );

  const acompanhanteOptions = useMemo(() => {
    const opts: { key: string; tipo: AcompanhouTipo; nome: string; label: string }[] = [];
    if (selectedCondominio) {
      if (selectedCondominio.sindico.trim()) {
        opts.push({
          key: 'sindico',
          tipo: 'sindico',
          nome: selectedCondominio.sindico.trim(),
          label: `Síndico — ${selectedCondominio.sindico.trim()}`,
        });
      }
      if (selectedCondominio.zelador.trim()) {
        opts.push({
          key: 'zelador',
          tipo: 'zelador',
          nome: selectedCondominio.zelador.trim(),
          label: `Zelador — ${selectedCondominio.zelador.trim()}`,
        });
      }
    }
    opts.push({
      key: 'portaria',
      tipo: 'portaria',
      nome: 'Portaria',
      label: 'Portaria',
    });
    return opts;
  }, [selectedCondominio]);

  const activeAcompanhante = useMemo(() => {
    return (
      acompanhanteOptions.find((o) => o.key === acompanhouKey) ||
      acompanhanteOptions[acompanhanteOptions.length - 1]
    );
  }, [acompanhanteOptions, acompanhouKey]);

  const duracaoTexto = useMemo(
    () => calcDurationText(horaAbertura, horaFechamento),
    [horaAbertura, horaFechamento]
  );

  const handleCondominioChange = (newId: string) => {
    setCondominioId(newId);
    const found = condominios.find((c) => c.id === newId);
    if (!found) {
      setAcompanhouKey('portaria');
      return;
    }
    if (found.sindico.trim()) {
      setAcompanhouKey('sindico');
    } else if (found.zelador.trim()) {
      setAcompanhouKey('zelador');
    } else {
      setAcompanhouKey('portaria');
    }
  };

  const toggleTipoServico = (servico: string) => {
    setTiposServico((prev) =>
      prev.includes(servico) ? prev.filter((s) => s !== servico) : [...prev, servico]
    );
  };

  const openAddPersonModal = () => {
    if (!selectedCondominio) {
      setError('Selecione primeiro um condomínio/posto para vincular quem acompanhou.');
      return;
    }
    setError('');
    setNewPersonRole(null);
    setNewPersonName('');
    setPersonError('');
    setShowAddPerson(true);
  };

  const handleChoosePersonRole = (role: 'sindico' | 'zelador' | 'porteiro') => {
    setPersonError('');
    if (role === 'porteiro') {
      setAcompanhouKey('portaria');
      setShowAddPerson(false);
      return;
    }
    setNewPersonRole(role);
    setNewPersonName('');
  };

  const handleSaveNewPerson = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCondominio || !newPersonRole || newPersonRole === 'porteiro') return;
    const trimmed = newPersonName.trim();
    if (!trimmed) {
      setPersonError('Digite o nome da pessoa.');
      return;
    }
    setSavingPerson(true);
    setPersonError('');
    try {
      await onSaveAcompanhante(selectedCondominio.id, newPersonRole, trimmed);
      setAcompanhouKey(newPersonRole);
      setShowAddPerson(false);
      setNewPersonRole(null);
      setNewPersonName('');
    } catch (err) {
      setPersonError(err instanceof Error ? err.message : 'Erro ao salvar pessoa.');
    } finally {
      setSavingPerson(false);
    }
  };

  const handleSaveQuickMembro = async (e: FormEvent) => {
    e.preventDefault();
    if (!showAddEquipe) return;
    const trimmed = newMembroNome.trim();
    if (!trimmed) {
      setMembroError('Digite o nome do profissional.');
      return;
    }
    setSavingMembro(true);
    setMembroError('');
    try {
      const created = await onCreateMembro(trimmed, showAddEquipe);
      if (showAddEquipe === 'tecnico') {
        setTecnicoId(created.id);
      } else {
        setAjudanteId(created.id);
      }
      setShowAddEquipe(null);
      setNewMembroNome('');
    } catch (err) {
      setMembroError(err instanceof Error ? err.message : 'Erro ao cadastrar.');
    } finally {
      setSavingMembro(false);
    }
  };

  const handleResetForm = () => {
    setDataServico(getTodayISO());
    setCondominioId('');
    setAcompanhouKey('portaria');
    setHoraAbertura('');
    setHoraFechamento('');
    setModalidade('PRESENCIAL');
    setTiposServico([]);
    setDescricao('');
    setFotoAntes(null);
    setFotoDepois(null);
    setAssinaturaTecnico(null);
    setAssinaturaCliente(null);
    setError('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!dataServico) {
      setError('Informe a data do serviço.');
      return;
    }
    if (!selectedCondominio) {
      setError(
        'Selecione um condomínio/posto cadastrado. Para adicionar um novo, use a aba Cadastros.'
      );
      return;
    }
    if (!selectedTecnico) {
      setError('Selecione o técnico responsável (ou cadastre um novo clicando em "+").');
      return;
    }
    if (!horaAbertura || !horaFechamento) {
      setError('Informe os horários de abertura e fechamento.');
      return;
    }

    const now = new Date().toISOString();
    const clientId = makeClientId('rel');
    const draft: Relatorio = {
      id: clientId,
      client_id: clientId,
      empresa_id: empresa.id,
      numero: makeLocalReportNumber(empresa.nome_fantasia, dataServico),
      data_servico: dataServico,
      condominio_id: selectedCondominio.id,
      condominio_nome: selectedCondominio.nome,
      tecnico_id: selectedTecnico.id,
      tecnico_nome: selectedTecnico.nome,
      ajudante_id: selectedAjudante?.id || null,
      ajudante_nome: selectedAjudante?.nome || '',
      acompanhou_tipo: activeAcompanhante.tipo,
      acompanhou_nome:
        activeAcompanhante.tipo === 'portaria' ? 'Portaria' : activeAcompanhante.nome,
      hora_abertura: horaAbertura,
      hora_fechamento: horaFechamento,
      duracao_texto: duracaoTexto,
      modalidade,
      tipos_servico: tiposServico,
      descricao: descricao.trim(),
      foto_antes: fotoAntes,
      foto_depois: fotoDepois,
      assinatura_tecnico: assinaturaTecnico,
      assinatura_cliente: assinaturaCliente,
      emitido_em: now,
      empresa_nome: empresa.nome_fantasia,
      empresa_subtitulo: empresa.subtitulo,
      empresa_razao_social: empresa.razao_social,
      empresa_cnpj: empresa.cnpj,
      empresa_telefone: empresa.telefone,
      empresa_email: empresa.email,
      empresa_endereco: empresa.endereco,
      empresa_titulo_doc: empresa.titulo_documento || 'RELATÓRIO TÉCNICO',
      empresa_texto_validade:
        empresa.texto_validade || 'Válido como comprovante de serviço',
      empresa_logo: empresa.logo_data_url,
      empresa_cor_topo: empresa.cor_topo,
      empresa_cor_primaria: empresa.cor_primaria,
      empresa_cor_secundaria: empresa.cor_secundaria,
      created_at: now,
      updated_at: now,
    };

    setSubmitting(true);
    try {
      await onGenerateReport(draft);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar relatório.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-28 md:pb-12">
      {/* Faixa da Empresa */}
      <div
        className="rounded-t-2xl px-5 py-3 flex items-center justify-between gap-3"
        style={{ backgroundColor: colorPrimary }}
      >
        <div className="min-w-0">
          <h1 className="font-display font-bold text-xl sm:text-2xl tracking-[0.08em] text-white uppercase truncate">
            {empresa.titulo_documento || 'RELATÓRIO TÉCNICO'}
          </h1>
          <p className="text-[11px] font-medium text-white/85 truncate">
            Emitindo por: {empresa.nome_fantasia}
            {empresa.cnpj ? ` · CNPJ ${empresa.cnpj}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetForm}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg bg-black/20 hover:bg-black/30 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Limpar</span>
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-b-2xl bg-white border-x border-b border-slate-200 shadow-sm divide-y divide-slate-100"
      >
        {/* Seção 1: Identificação */}
        <section className="p-4 sm:p-6 space-y-4">
          <h2
            className="text-sm font-bold uppercase tracking-wider"
            style={{ color: colorSecondary }}
          >
            1. Identificação do Atendimento
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-4">
              <label
                htmlFor="data-servico"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: colorSecondary }}
              >
                Data do serviço *
              </label>
              <input
                id="data-servico"
                type="date"
                required
                value={dataServico}
                onChange={(e) => setDataServico(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>

            <div className="sm:col-span-8">
              <label
                htmlFor="condominio-select"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: colorSecondary }}
              >
                Posto / Condomínio ({empresa.nome_fantasia}) *
              </label>
              <select
                id="condominio-select"
                required
                value={condominioId}
                onChange={(e) => handleCondominioChange(e.target.value)}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                <option value="">
                  {condominios.length === 0
                    ? 'Nenhum posto cadastrado nesta empresa...'
                    : 'Selecione o posto/condomínio...'}
                </option>
                {condominios.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-xs text-slate-500 flex items-center justify-between gap-2 flex-wrap">
                <span>Não encontrou o condomínio na lista?</span>
                <button
                  type="button"
                  onClick={onGoToCadastros}
                  className="font-semibold hover:underline cursor-pointer"
                  style={{ color: colorPrimary }}
                >
                  Cadastrar antes em Cadastros
                </button>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="tecnico-select"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: colorSecondary }}
              >
                Técnico responsável *
              </label>
              <div className="flex gap-2">
                <select
                  id="tecnico-select"
                  required
                  value={tecnicoId}
                  onChange={(e) => setTecnicoId(e.target.value)}
                  className="flex-1 min-w-0 min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  <option value="">Selecione o técnico...</option>
                  {tecnicosList.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  title="Cadastrar novo técnico"
                  aria-label="Cadastrar novo técnico"
                  onClick={() => {
                    setNewMembroNome('');
                    setMembroError('');
                    setShowAddEquipe('tecnico');
                  }}
                  className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl text-white shrink-0 cursor-pointer"
                  style={{ backgroundColor: colorSecondary }}
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="ajudante-select"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: colorSecondary }}
              >
                Ajudante / Auxiliar (opcional)
              </label>
              <div className="flex gap-2">
                <select
                  id="ajudante-select"
                  value={ajudanteId}
                  onChange={(e) => setAjudanteId(e.target.value)}
                  className="flex-1 min-w-0 min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                >
                  <option value="">Sem ajudante</option>
                  {ajudantesList.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nome}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  title="Cadastrar novo ajudante"
                  aria-label="Cadastrar novo ajudante"
                  onClick={() => {
                    setNewMembroNome('');
                    setMembroError('');
                    setShowAddEquipe('ajudante');
                  }}
                  className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-xl border bg-white hover:bg-slate-50 shrink-0 cursor-pointer"
                  style={{ borderColor: colorSecondary, color: colorSecondary }}
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="acompanhou-select"
              className="block text-xs font-semibold mb-1.5"
              style={{ color: colorSecondary }}
            >
              Quem acompanhou *
            </label>
            <div className="flex gap-2">
              <select
                id="acompanhou-select"
                value={activeAcompanhante.key}
                disabled={!selectedCondominio}
                onChange={(e) => setAcompanhouKey(e.target.value)}
                className="flex-1 min-w-0 min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400 disabled:bg-slate-100 disabled:text-slate-500"
              >
                {!selectedCondominio ? (
                  <option value="portaria">Selecione um condomínio acima...</option>
                ) : (
                  acompanhanteOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                onClick={openAddPersonModal}
                title="Adicionar síndico, zelador ou selecionar portaria"
                aria-label="Adicionar pessoa que acompanhou"
                className="inline-flex items-center justify-center gap-1 min-h-[48px] px-4 rounded-xl text-white font-bold text-sm shrink-0 cursor-pointer"
                style={{ backgroundColor: colorPrimary }}
              >
                <UserPlus className="w-4 h-4" />
                <span>+</span>
              </button>
            </div>
            {selectedCondominio && !selectedCondominio.sindico && !selectedCondominio.zelador && (
              <p className="mt-1.5 text-xs text-slate-500">
                Síndico e zelador ainda não preenchidos para {selectedCondominio.nome}. Use o botão{' '}
                <strong>+</strong> ao lado ou atualize em Cadastros.
              </p>
            )}
          </div>
        </section>

        {/* Seção 2: Horários */}
        <section className="p-4 sm:p-6 space-y-4">
          <h2
            className="text-sm font-bold uppercase tracking-wider"
            style={{ color: colorSecondary }}
          >
            2. Horário e Modalidade
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="hora-abertura"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: colorSecondary }}
              >
                Horário de abertura *
              </label>
              <div className="flex gap-2">
                <input
                  id="hora-abertura"
                  type="time"
                  required
                  value={horaAbertura}
                  onChange={(e) => setHoraAbertura(e.target.value)}
                  className="flex-1 min-w-0 min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setHoraAbertura(getNowHHMM())}
                  className="inline-flex items-center gap-1 min-h-[48px] px-3.5 rounded-xl text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  style={{ backgroundColor: colorSecondary }}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Agora</span>
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="hora-fechamento"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: colorSecondary }}
              >
                Horário de fechamento *
              </label>
              <div className="flex gap-2">
                <input
                  id="hora-fechamento"
                  type="time"
                  required
                  value={horaFechamento}
                  onChange={(e) => setHoraFechamento(e.target.value)}
                  className="flex-1 min-w-0 min-h-[48px] px-3 rounded-xl border border-slate-300 bg-white font-mono-num text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setHoraFechamento(getNowHHMM())}
                  className="inline-flex items-center gap-1 min-h-[48px] px-3.5 rounded-xl text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  style={{ backgroundColor: colorSecondary }}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Agora</span>
                </button>
              </div>
            </div>

            <div>
              <span
                className="block text-xs font-semibold mb-1.5"
                style={{ color: colorSecondary }}
              >
                Duração calculada
              </span>
              <div
                className="min-h-[48px] px-4 rounded-xl border border-slate-200 bg-[#eff3f8] flex items-center justify-center font-mono-num text-base font-bold"
                style={{ color: colorSecondary }}
              >
                {duracaoTexto}
              </div>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold mb-2" style={{ color: colorSecondary }}>
              Tipo de atendimento *
            </span>
            <div className="grid grid-cols-3 gap-2">
              {MODALIDADES.map((m) => {
                const active = modalidade === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setModalidade(m.value)}
                    className="min-h-[46px] px-2 rounded-xl border text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
                    style={
                      active
                        ? {
                            backgroundColor: colorSecondary,
                            borderColor: colorSecondary,
                            color: '#FFFFFF',
                          }
                        : {
                            backgroundColor: '#FFFFFF',
                            borderColor: '#CBD5E1',
                            color: '#334155',
                          }
                    }
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Seção 3: Serviços e Descrição */}
        <section className="p-4 sm:p-6 space-y-4">
          <h2
            className="text-sm font-bold uppercase tracking-wider"
            style={{ color: colorSecondary }}
          >
            3. Serviços Executados
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {TIPOS_SERVICO.map((servico) => {
              const checked = tiposServico.includes(servico);
              return (
                <button
                  key={servico}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() => toggleTipoServico(servico)}
                  className="flex items-center gap-2.5 min-h-[48px] px-3 rounded-xl border text-left text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
                  style={
                    checked
                      ? {
                          backgroundColor: `${colorPrimary}12`,
                          borderColor: colorPrimary,
                          color: colorSecondary,
                        }
                      : {
                          backgroundColor: '#FFFFFF',
                          borderColor: '#CBD5E1',
                          color: '#334155',
                        }
                  }
                >
                  <span
                    className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0"
                    style={
                      checked
                        ? {
                            backgroundColor: colorPrimary,
                            borderColor: colorPrimary,
                            color: '#FFFFFF',
                          }
                        : { backgroundColor: '#FFFFFF', borderColor: '#CBD5E1' }
                    }
                  >
                    {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </span>
                  <span className="truncate">{servico}</span>
                </button>
              );
            })}
          </div>

          <div>
            <label
              htmlFor="descricao-servico"
              className="block text-xs font-semibold mb-1.5"
              style={{ color: colorSecondary }}
            >
              Descrição do serviço
            </label>
            <textarea
              id="descricao-servico"
              rows={4}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Descreva o problema encontrado, o que foi executado, peças trocadas e observações finais..."
              className="w-full p-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-slate-400"
            />
          </div>
        </section>

        {/* Seção 4: Fotos */}
        <section className="p-4 sm:p-6 space-y-4">
          <h2
            className="text-sm font-bold uppercase tracking-wider"
            style={{ color: colorSecondary }}
          >
            4. Fotos (Antes e Depois)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <PhotoSlot label="Foto do Antes" value={fotoAntes} onChange={setFotoAntes} />
            <PhotoSlot label="Foto do Depois" value={fotoDepois} onChange={setFotoDepois} />
          </div>
        </section>

        {/* Seção 5: Assinaturas */}
        <section className="p-4 sm:p-6 space-y-4">
          <h2
            className="text-sm font-bold uppercase tracking-wider"
            style={{ color: colorSecondary }}
          >
            5. Assinaturas
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SignaturePad
              title="Assinatura do Técnico"
              subtitle={selectedTecnico?.nome || 'Selecione o técnico acima'}
              value={assinaturaTecnico}
              onChange={setAssinaturaTecnico}
            />
            <SignaturePad
              title="Cliente / Responsável Local"
              subtitle={
                selectedCondominio
                  ? activeAcompanhante.label
                  : 'Selecione o condomínio acima'
              }
              value={assinaturaCliente}
              onChange={setAssinaturaCliente}
            />
          </div>
        </section>

        {/* Submit */}
        <section className="p-4 sm:p-6 space-y-3 bg-slate-50 rounded-b-2xl">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm font-medium text-red-700"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[54px] rounded-xl disabled:opacity-60 text-white text-base font-bold tracking-wide flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-all cursor-pointer"
            style={{ backgroundColor: colorPrimary }}
          >
            <FileText className="w-5 h-5" />
            <span>{submitting ? 'SALVANDO...' : 'GERAR RELATÓRIO'}</span>
          </button>
        </section>
      </form>

      {/* Modal "+" — Quem acompanhou */}
      {showAddPerson && selectedCondominio && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold" style={{ color: colorSecondary }}>
                  Nova pessoa em {selectedCondominio.nome}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Qual o cargo ou função de quem acompanhou?
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddPerson(false)}
                aria-label="Fechar"
                className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!newPersonRole ? (
              <div className="grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleChoosePersonRole('sindico')}
                  className="w-full min-h-[50px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-[#eff3f8] text-left font-bold text-sm cursor-pointer"
                  style={{ color: colorSecondary }}
                >
                  Síndico
                  <span className="block text-xs font-normal text-slate-500">
                    Salvar nome vinculado a {selectedCondominio.nome}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleChoosePersonRole('zelador')}
                  className="w-full min-h-[50px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-[#eff3f8] text-left font-bold text-sm cursor-pointer"
                  style={{ color: colorSecondary }}
                >
                  Zelador
                  <span className="block text-xs font-normal text-slate-500">
                    Salvar nome vinculado a {selectedCondominio.nome}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => handleChoosePersonRole('porteiro')}
                  className="w-full min-h-[50px] px-4 rounded-xl text-left font-bold text-sm text-white cursor-pointer"
                  style={{ backgroundColor: colorSecondary }}
                >
                  Porteiro (selecionar Portaria)
                  <span className="block text-xs font-normal text-slate-200">
                    Não pede nome — seleciona apenas a opção Portaria
                  </span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveNewPerson} className="space-y-4">
                <div>
                  <label
                    htmlFor="nova-pessoa-nome"
                    className="block text-xs font-semibold mb-1.5"
                    style={{ color: colorSecondary }}
                  >
                    Nome do {newPersonRole === 'sindico' ? 'síndico' : 'zelador'} *
                  </label>
                  <input
                    id="nova-pessoa-nome"
                    type="text"
                    autoFocus
                    value={newPersonName}
                    onChange={(e) => setNewPersonName(e.target.value)}
                    placeholder="Digite o nome completo"
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                  />
                  <p className="mt-1.5 text-xs text-slate-500">
                    Será salvo em <strong>{selectedCondominio.nome}</strong> e já selecionado neste
                    relatório.
                  </p>
                </div>

                {personError && (
                  <p className="text-xs font-medium text-[#D91B23]">{personError}</p>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNewPersonRole(null)}
                    className="min-h-[46px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
                  >
                    Voltar
                  </button>
                  <button
                    type="submit"
                    disabled={savingPerson}
                    className="min-h-[46px] rounded-xl disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
                    style={{ backgroundColor: colorPrimary }}
                  >
                    {savingPerson ? 'Salvando...' : 'Salvar e usar'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Cadastro Rápido Equipe */}
      {showAddEquipe && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleSaveQuickMembro}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold" style={{ color: colorSecondary }}>
                Cadastrar novo {showAddEquipe === 'tecnico' ? 'técnico' : 'ajudante'} em{' '}
                {empresa.nome_fantasia}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddEquipe(null)}
                aria-label="Fechar"
                className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label
                htmlFor="novo-membro-nome"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: colorSecondary }}
              >
                Nome completo *
              </label>
              <input
                id="novo-membro-nome"
                type="text"
                autoFocus
                value={newMembroNome}
                onChange={(e) => setNewMembroNome(e.target.value)}
                placeholder="Ex.: Carlos Eduardo Silva"
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>

            {membroError && <p className="text-xs font-medium text-[#D91B23]">{membroError}</p>}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setShowAddEquipe(null)}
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
                {savingMembro ? 'Salvando...' : 'Salvar e selecionar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
