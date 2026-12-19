import { useMemo, useState } from 'react';
import { Eye, FileDown, FileText, Search, Trash2 } from 'lucide-react';
import type { Empresa, Relatorio } from '../shared/types';
import { formatAcompanhante, formatDateBR, formatModalidade } from '../lib/format';
import { generateReportPdf, triggerDownloadBlob } from '../lib/pdf';

interface HistoryViewProps {
  empresa: Empresa;
  relatorios: Relatorio[];
  onOpenPreview: (relatorio: Relatorio) => void;
  onDeleteReport: (relatorio: Relatorio) => Promise<void>;
}

export function HistoryView({
  empresa,
  relatorios,
  onOpenPreview,
  onDeleteReport,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [deletingTarget, setDeletingTarget] = useState<Relatorio | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const colorSecondary = empresa.cor_secundaria || '#0F2942';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return relatorios;
    return relatorios.filter(
      (r) =>
        r.condominio_nome.toLowerCase().includes(q) ||
        r.tecnico_nome.toLowerCase().includes(q) ||
        r.numero.toLowerCase().includes(q) ||
        formatDateBR(r.data_servico).includes(q)
    );
  }, [relatorios, search]);

  const handleQuickPdf = async (rel: Relatorio) => {
    setDownloadingId(rel.id);
    try {
      const { blob, fileName } = await generateReportPdf(rel);
      triggerDownloadBlob(blob, fileName);
    } finally {
      setDownloadingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deletingTarget) return;
    setBusyDelete(true);
    try {
      await onDeleteReport(deletingTarget);
      setDeletingTarget(null);
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-28 md:pb-12 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl" style={{ color: colorSecondary }}>
            Histórico — {empresa.nome_fantasia}
          </h1>
          <p className="text-xs text-slate-600 tabular-nums">
            {relatorios.length}{' '}
            {relatorios.length === 1 ? 'relatório salvo' : 'relatórios salvos'}
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar posto, técnico ou data..."
            className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center space-y-2">
          <FileText className="w-9 h-9 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold" style={{ color: colorSecondary }}>
            {search.trim()
              ? 'Nenhum relatório encontrado para esta busca.'
              : `Nenhum relatório salvo para ${empresa.nome_fantasia} ainda.`}
          </p>
          <p className="text-xs text-slate-500">
            Os relatórios gerados ficam salvos aqui para consulta, reenvio de PDF e WhatsApp.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100 overflow-hidden shadow-sm">
          {filtered.map((rel) => (
            <div
              key={rel.id}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
            >
              <button
                type="button"
                onClick={() => onOpenPreview(rel)}
                className="min-w-0 flex-1 text-left cursor-pointer"
              >
                <div className="flex items-baseline justify-between sm:justify-start gap-2 flex-wrap">
                  <h2 className="text-base font-bold truncate" style={{ color: colorSecondary }}>
                    {rel.condominio_nome}
                  </h2>
                  <span className="text-xs font-mono-num text-slate-500">{rel.numero}</span>
                </div>
                <p className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                  <span>{formatDateBR(rel.data_servico)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {rel.hora_abertura || '--:--'}–{rel.hora_fechamento || '--:--'} (
                    {rel.duracao_texto})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{formatModalidade(rel.modalidade)}</span>
                </p>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  Técnico: {rel.tecnico_nome} ·{' '}
                  {formatAcompanhante(rel.acompanhou_tipo, rel.acompanhou_nome)}
                  {rel.pendingSync ? ' · Pendente de sincronização' : ''}
                </p>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenPreview(rel)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3.5 rounded-lg text-white text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: colorSecondary }}
                >
                  <Eye className="w-4 h-4" />
                  <span>Abrir</span>
                </button>
                <button
                  type="button"
                  disabled={downloadingId === rel.id}
                  onClick={() => handleQuickPdf(rel)}
                  aria-label="Baixar PDF"
                  title="Baixar PDF"
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-slate-100 cursor-pointer disabled:opacity-50"
                  style={{ color: colorSecondary }}
                >
                  <FileDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingTarget(rel)}
                  aria-label="Excluir relatório"
                  title="Excluir relatório"
                  className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[#D91B23] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {deletingTarget && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold" style={{ color: colorSecondary }}>
              Excluir relatório?
            </h3>
            <p className="text-sm text-slate-600">
              Tem certeza que deseja excluir o relatório de{' '}
              <strong>{deletingTarget.condominio_nome}</strong> (
              {formatDateBR(deletingTarget.data_servico)})? Esta ação não pode ser desfeita.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingTarget(null)}
                className="min-h-[46px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyDelete}
                onClick={confirmDelete}
                className="min-h-[46px] rounded-xl bg-[#D91B23] hover:bg-[#b3151b] disabled:opacity-60 text-white text-sm font-bold cursor-pointer"
              >
                {busyDelete ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
