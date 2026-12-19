import { useState } from 'react';
import {
  Check,
  Copy,
  FileDown,
  MessageCircle,
  PlusCircle,
  X,
} from 'lucide-react';
import { TIPOS_SERVICO, type Relatorio } from '../shared/types';
import {
  buildWhatsAppText,
  formatAcompanhante,
  formatDateBR,
  formatDateTimeBR,
  formatModalidade,
} from '../lib/format';
import { generateReportPdf, triggerDownloadBlob } from '../lib/pdf';
import { CompanyLogo } from './CompanyLogo';

interface ReportPreviewModalProps {
  relatorio: Relatorio;
  onClose: () => void;
  onNewReport?: () => void;
}

export function ReportPreviewModal({
  relatorio,
  onClose,
  onNewReport,
}: ReportPreviewModalProps) {
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [sharingWhatsApp, setSharingWhatsApp] = useState(false);
  const [copied, setCopied] = useState(false);
  const [whatsAppFallbackUrl, setWhatsAppFallbackUrl] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string>('');

  const colorTopo = relatorio.empresa_cor_topo || '#0A0A0A';
  const colorPrimary = relatorio.empresa_cor_primaria || '#D91B23';
  const colorSecondary = relatorio.empresa_cor_secundaria || '#0F2942';
  const brandName = relatorio.empresa_nome || 'ALVO';
  const brandSub = relatorio.empresa_subtitulo || '';
  const brandFull = brandSub ? `${brandName} ${brandSub}` : brandName;

  const contactLine = [
    relatorio.empresa_telefone,
    relatorio.empresa_email,
    relatorio.empresa_endereco,
  ]
    .filter(Boolean)
    .join(' · ');

  const handleDownloadPdf = async () => {
    setGeneratingPdf(true);
    setFeedback('');
    try {
      const { blob, fileName } = await generateReportPdf(relatorio);
      triggerDownloadBlob(blob, fileName);
      setFeedback(`PDF baixado: ${fileName}`);
    } catch {
      setFeedback('Erro ao gerar PDF. Tente novamente.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleWhatsAppShare = async () => {
    setSharingWhatsApp(true);
    setFeedback('');
    setWhatsAppFallbackUrl(null);
    const text = buildWhatsAppText(relatorio);

    try {
      const { blob, fileName, file } = await generateReportPdf(relatorio);
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
        share?: (data?: ShareData) => Promise<void>;
      };

      if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
        await nav.share({
          title: `${relatorio.empresa_titulo_doc || 'Relatório Técnico'} ${brandName} — ${relatorio.condominio_nome}`,
          text,
          files: [file],
        });
        setFeedback('Compartilhamento aberto com o PDF anexado.');
      } else {
        triggerDownloadBlob(blob, fileName);
        const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
        setWhatsAppFallbackUrl(waUrl);
        setFeedback(
          'Seu aparelho não permite anexar o PDF automaticamente. O arquivo foi baixado — toque em "Abrir WhatsApp" e anexe o PDF.'
        );
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setFeedback('Compartilhamento cancelado.');
      } else {
        const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
        setWhatsAppFallbackUrl(waUrl);
        setFeedback('Toque em "Abrir WhatsApp" para enviar o texto.');
      }
    } finally {
      setSharingWhatsApp(false);
    }
  };

  const handleCopyText = async () => {
    const text = buildWhatsAppText(relatorio);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setFeedback('Texto copiado para a área de transferência.');
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex flex-col overflow-hidden">
      {/* Barra superior */}
      <div
        className="no-print border-b border-white/10 px-4 py-2.5 flex items-center justify-between gap-3 pt-safe shrink-0"
        style={{ backgroundColor: colorTopo }}
      >
        <div className="min-w-0">
          <p className="text-sm font-bold text-white truncate">Prévia do Relatório</p>
          <p className="text-xs text-slate-300 font-mono-num truncate">{relatorio.numero}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onNewReport && (
            <button
              type="button"
              onClick={onNewReport}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-lg border border-white/25 text-white text-xs font-semibold hover:bg-white/10 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Novo</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar prévia"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Documento */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-6">
        <article className="max-w-[780px] mx-auto bg-white shadow-2xl border border-slate-300 overflow-hidden">
          <div
            className="px-5 py-5 flex items-center justify-between gap-4"
            style={{ backgroundColor: colorTopo }}
          >
            <CompanyLogo
              nome={brandName}
              subtitulo={brandSub}
              logoUrl={relatorio.empresa_logo}
              primaryColor={colorPrimary}
            />
            <div className="text-right shrink-0">
              <p className="text-[11px] uppercase tracking-widest text-slate-300 font-medium">
                Documento
              </p>
              <p className="text-sm font-mono-num font-semibold text-white">{relatorio.numero}</p>
            </div>
          </div>

          <div className="px-5 py-2.5 text-center" style={{ backgroundColor: colorPrimary }}>
            <h2 className="font-display font-bold text-xl tracking-[0.14em] text-white uppercase">
              {relatorio.empresa_titulo_doc || 'RELATÓRIO TÉCNICO'}
            </h2>
          </div>

          <div className="p-4 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-6 border border-slate-300 bg-[#eff3f8] px-3 py-2">
                <p
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: colorSecondary }}
                >
                  Condomínio / Posto
                </p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">
                  {relatorio.condominio_nome}
                </p>
              </div>
              <div className="sm:col-span-3 border border-slate-300 bg-slate-50 px-3 py-2">
                <p
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: colorSecondary }}
                >
                  Data do Serviço
                </p>
                <p className="text-sm font-semibold font-mono-num text-slate-900 mt-0.5">
                  {formatDateBR(relatorio.data_servico)}
                </p>
              </div>
              <div className="sm:col-span-3 border border-slate-300 bg-[#eff3f8] px-3 py-2">
                <p
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: colorSecondary }}
                >
                  Modalidade
                </p>
                <p className="text-sm font-bold mt-0.5" style={{ color: colorSecondary }}>
                  {formatModalidade(relatorio.modalidade)}
                </p>
              </div>

              <div className="sm:col-span-4 border border-slate-300 bg-slate-50 px-3 py-2">
                <p
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: colorSecondary }}
                >
                  Técnico
                </p>
                <p className="text-sm text-slate-900 mt-0.5">{relatorio.tecnico_nome}</p>
              </div>
              <div className="sm:col-span-4 border border-slate-300 bg-slate-50 px-3 py-2">
                <p
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: colorSecondary }}
                >
                  Ajudante / Auxiliar
                </p>
                <p className="text-sm text-slate-900 mt-0.5">
                  {relatorio.ajudante_nome || 'Não houve'}
                </p>
              </div>
              <div className="sm:col-span-4 border border-slate-300 bg-slate-50 px-3 py-2">
                <p
                  className="text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: colorSecondary }}
                >
                  Quem Acompanhou
                </p>
                <p className="text-sm text-slate-900 mt-0.5">
                  {formatAcompanhante(relatorio.acompanhou_tipo, relatorio.acompanhou_nome)}
                </p>
              </div>
            </div>

            {/* Horários */}
            <div className="border border-slate-300 overflow-hidden">
              <div
                className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white"
                style={{ backgroundColor: colorSecondary }}
              >
                Horário do Atendimento
              </div>
              <div className="grid grid-cols-3 divide-x divide-slate-300 bg-[#eff3f8]">
                <div className="px-3 py-2.5 text-center">
                  <p className="text-[10px] font-bold uppercase" style={{ color: colorSecondary }}>
                    Abertura
                  </p>
                  <p className="text-base font-bold font-mono-num text-slate-900 mt-0.5">
                    {relatorio.hora_abertura || '--:--'}
                  </p>
                </div>
                <div className="px-3 py-2.5 text-center">
                  <p className="text-[10px] font-bold uppercase" style={{ color: colorSecondary }}>
                    Fechamento
                  </p>
                  <p className="text-base font-bold font-mono-num text-slate-900 mt-0.5">
                    {relatorio.hora_fechamento || '--:--'}
                  </p>
                </div>
                <div className="px-3 py-2.5 text-center">
                  <p className="text-[10px] font-bold uppercase" style={{ color: colorSecondary }}>
                    Duração
                  </p>
                  <p
                    className="text-base font-bold font-mono-num mt-0.5"
                    style={{ color: colorPrimary }}
                  >
                    {relatorio.duracao_texto}
                  </p>
                </div>
              </div>
            </div>

            {/* Tipos de serviço */}
            <div className="border border-slate-300 overflow-hidden">
              <div
                className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white"
                style={{ backgroundColor: colorSecondary }}
              >
                Tipos de Serviço Executados
              </div>
              <div className="p-3 bg-[#f4f6f9] grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TIPOS_SERVICO.map((servico) => {
                  const active = relatorio.tipos_servico.includes(servico);
                  return (
                    <div key={servico} className="flex items-center gap-2 text-xs">
                      <span
                        className="w-4 h-4 rounded-[3px] border flex items-center justify-center shrink-0"
                        style={
                          active
                            ? {
                                backgroundColor: colorPrimary,
                                borderColor: colorPrimary,
                                color: '#FFFFFF',
                              }
                            : { backgroundColor: '#FFFFFF', borderColor: '#CBD5E1' }
                        }
                      >
                        {active && <Check className="w-3 h-3 stroke-[3]" />}
                      </span>
                      <span className={active ? 'font-bold text-slate-900' : 'text-slate-600'}>
                        {servico}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Descrição */}
            <div className="border border-slate-300 overflow-hidden">
              <div
                className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white"
                style={{ backgroundColor: colorSecondary }}
              >
                Descrição do Serviço
              </div>
              <div className="p-3.5 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed min-h-[72px]">
                {relatorio.descricao.trim() || 'Sem observações adicionais registradas.'}
              </div>
            </div>

            {/* Fotos */}
            <div className="border border-slate-300 overflow-hidden">
              <div
                className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white"
                style={{ backgroundColor: colorSecondary }}
              >
                Registro Fotográfico (Antes e Depois)
              </div>
              <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#f4f6f9]">
                {[
                  { title: 'FOTO — ANTES', src: relatorio.foto_antes },
                  { title: 'FOTO — DEPOIS', src: relatorio.foto_depois },
                ].map((slot) => (
                  <div key={slot.title} className="border border-slate-300 bg-white overflow-hidden">
                    <div
                      className="text-white text-[10px] font-bold tracking-wider text-center py-1"
                      style={{ backgroundColor: colorSecondary }}
                    >
                      {slot.title}
                    </div>
                    <div className="aspect-[4/3] flex items-center justify-center bg-slate-100">
                      {slot.src ? (
                        <img
                          src={slot.src}
                          alt={slot.title}
                          className="w-full h-full object-contain"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span className="text-xs italic text-slate-400">
                          Nenhuma foto anexada
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Assinaturas */}
            <div className="border border-slate-300 overflow-hidden">
              <div
                className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white"
                style={{ backgroundColor: colorSecondary }}
              >
                Assinaturas e Validação
              </div>
              <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white">
                <div className="border border-slate-200 p-3 flex flex-col items-center">
                  <div className="w-full h-24 flex items-center justify-center">
                    {relatorio.assinatura_tecnico ? (
                      <img
                        src={relatorio.assinatura_tecnico}
                        alt="Assinatura do técnico"
                        className="max-h-full max-w-full object-contain"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="text-xs italic text-slate-400">Sem assinatura</span>
                    )}
                  </div>
                  <div
                    className="w-full border-t mt-1 pt-1.5 text-center"
                    style={{ borderColor: colorSecondary }}
                  >
                    <p
                      className="text-[11px] font-bold uppercase"
                      style={{ color: colorSecondary }}
                    >
                      TÉCNICO {brandName}
                    </p>
                    <p className="text-xs text-slate-600">{relatorio.tecnico_nome}</p>
                  </div>
                </div>

                <div className="border border-slate-200 p-3 flex flex-col items-center">
                  <div className="w-full h-24 flex items-center justify-center">
                    {relatorio.assinatura_cliente ? (
                      <img
                        src={relatorio.assinatura_cliente}
                        alt="Assinatura do responsável local"
                        className="max-h-full max-w-full object-contain"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="text-xs italic text-slate-400">Sem assinatura</span>
                    )}
                  </div>
                  <div
                    className="w-full border-t mt-1 pt-1.5 text-center"
                    style={{ borderColor: colorSecondary }}
                  >
                    <p className="text-[11px] font-bold" style={{ color: colorSecondary }}>
                      CLIENTE / RESPONSÁVEL LOCAL
                    </p>
                    <p className="text-xs text-slate-600">
                      {formatAcompanhante(relatorio.acompanhou_tipo, relatorio.acompanhou_nome)}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Rodapé dinâmico da empresa */}
            <footer
              className="border-t-2 pt-3 space-y-1 text-xs"
              style={{ borderColor: colorSecondary }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5">
                <span className="font-bold" style={{ color: colorSecondary }}>
                  {relatorio.empresa_razao_social || brandName}
                </span>
                {relatorio.empresa_cnpj && (
                  <span className="text-slate-600 font-mono-num">
                    CNPJ {relatorio.empresa_cnpj}
                  </span>
                )}
              </div>
              {contactLine && (
                <p className="text-[11px] text-slate-600">{contactLine}</p>
              )}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 text-[11px] text-slate-500">
                <span>Documento gerado automaticamente por {brandFull}</span>
                <span className="font-mono-num">
                  Emitido em: {formatDateTimeBR(relatorio.emitido_em)}
                </span>
              </div>
              <p
                className="text-center text-[11px] font-bold pt-1"
                style={{ color: colorPrimary }}
              >
                {relatorio.empresa_texto_validade || 'Válido como comprovante de serviço'}
              </p>
            </footer>
          </div>
        </article>

        {feedback && (
          <div className="no-print max-w-[780px] mx-auto mt-3 rounded-xl bg-slate-900 text-white px-4 py-3 text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <span>{feedback}</span>
            {whatsAppFallbackUrl && (
              <a
                href={whatsAppFallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 rounded-lg bg-[#25D366] hover:bg-[#1eb858] text-slate-950 font-bold text-xs whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Abrir WhatsApp</span>
              </a>
            )}
          </div>
        )}
      </div>

      {/* Barra inferior */}
      <div className="no-print bg-white border-t border-slate-200 px-3 py-3 pb-safe shrink-0">
        <div className="max-w-[780px] mx-auto grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={generatingPdf}
            onClick={handleDownloadPdf}
            className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-2 rounded-xl disabled:opacity-60 text-white text-xs sm:text-sm font-bold cursor-pointer"
            style={{ backgroundColor: colorSecondary }}
          >
            <FileDown className="w-4 h-4 shrink-0" />
            <span className="truncate">{generatingPdf ? 'Gerando...' : 'GERAR PDF'}</span>
          </button>

          <button
            type="button"
            disabled={sharingWhatsApp}
            onClick={handleWhatsAppShare}
            className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-2 rounded-xl bg-[#16A34A] hover:bg-[#15803d] disabled:opacity-60 text-white text-xs sm:text-sm font-bold cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {sharingWhatsApp ? 'Preparando...' : 'ENVIAR WHATSAPP'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopyText}
            className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-bold cursor-pointer"
            style={{ color: colorSecondary }}
          >
            {copied ? (
              <Check className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <Copy className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">{copied ? 'Copiado!' : 'Copiar texto'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
