import { jsPDF } from 'jspdf';
import { TIPOS_SERVICO, type Relatorio } from '../shared/types';
import {
  formatAcompanhante,
  formatDateBR,
  formatDateTimeBR,
  formatModalidade,
  hexToRgb,
  sanitizeFilenamePart,
} from './format';

const COLOR_LIGHT_BG: [number, number, number] = [244, 246, 249];
const COLOR_BORDER: [number, number, number] = [203, 213, 225];
const COLOR_TEXT: [number, number, number] = [15, 23, 42];
const COLOR_MUTED: [number, number, number] = [100, 116, 139];

function detectImageFormat(dataUrl: string): 'JPEG' | 'PNG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'JPEG';
}

function loadImageDimensions(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 4, h: img.naturalHeight || 3 });
    img.onerror = () => resolve({ w: 4, h: 3 });
    img.src = dataUrl;
  });
}

function fitImage(srcW: number, srcH: number, boxW: number, boxH: number) {
  const ratio = Math.min(boxW / srcW, boxH / srcH);
  const w = srcW * ratio;
  const h = srcH * ratio;
  return { w, h, offsetX: (boxW - w) / 2, offsetY: (boxH - h) / 2 };
}

function drawFooter(
  doc: jsPDF,
  pageW: number,
  pageH: number,
  rel: Relatorio,
  colorPrimary: [number, number, number],
  colorSecondary: [number, number, number]
) {
  const hasContactLine = Boolean(rel.empresa_telefone || rel.empresa_email || rel.empresa_endereco);
  const footerTop = hasContactLine ? pageH - 25.5 : pageH - 22;

  doc.setDrawColor(...colorSecondary);
  doc.setLineWidth(0.6);
  doc.line(12, footerTop, pageW - 12, footerTop);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...colorSecondary);
  doc.text(rel.empresa_razao_social || rel.empresa_nome || 'Empresa', 12, footerTop + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_MUTED);
  if (rel.empresa_cnpj) {
    doc.text(`CNPJ: ${rel.empresa_cnpj}`, pageW - 12, footerTop + 5, { align: 'right' });
  }

  let nextY = footerTop + 9.5;
  if (hasContactLine) {
    const parts = [rel.empresa_telefone, rel.empresa_email, rel.empresa_endereco].filter(Boolean);
    doc.setFontSize(7);
    const contactLine = doc.splitTextToSize(parts.join('  ·  '), pageW - 24)[0] || '';
    doc.text(contactLine, 12, nextY);
    nextY += 4.3;
  }

  const brandFull = rel.empresa_subtitulo
    ? `${rel.empresa_nome} ${rel.empresa_subtitulo}`
    : rel.empresa_nome;
  doc.setFontSize(7.2);
  doc.text(`Documento gerado automaticamente por ${brandFull}`, 12, nextY);
  doc.text(`Emitido em: ${formatDateTimeBR(rel.emitido_em)}`, pageW - 12, nextY, {
    align: 'right',
  });

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...colorPrimary);
  doc.text(
    rel.empresa_texto_validade || 'Válido como comprovante de serviço',
    pageW / 2,
    nextY + 5.2,
    { align: 'center' }
  );
}

export async function generateReportPdf(
  rel: Relatorio
): Promise<{ blob: Blob; fileName: string; file: File }> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const margin = 12;
  const contentW = pageW - margin * 2;

  const colorTopo = hexToRgb(rel.empresa_cor_topo, [10, 10, 10]);
  const colorPrimary = hexToRgb(rel.empresa_cor_primaria, [217, 27, 35]);
  const colorSecondary = hexToRgb(rel.empresa_cor_secundaria, [15, 41, 66]);

  const brandName = rel.empresa_nome || 'ALVO';
  const brandSub = rel.empresa_subtitulo || '';
  const docTitle = rel.empresa_titulo_doc || 'RELATÓRIO TÉCNICO';
  const isDefaultAlvo = !rel.empresa_logo && brandName.trim().toUpperCase() === 'ALVO';

  // --- Topo da Empresa ---
  doc.setFillColor(...colorTopo);
  doc.rect(0, 0, pageW, 28, 'F');

  let textStartX = margin;
  if (rel.empresa_logo) {
    try {
      const dims = await loadImageDimensions(rel.empresa_logo);
      const boxW = 30;
      const boxH = 18;
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, 5, boxW, boxH, 2, 2, 'F');
      const fitted = fitImage(dims.w, dims.h, boxW - 3, boxH - 3);
      doc.addImage(
        rel.empresa_logo,
        detectImageFormat(rel.empresa_logo),
        margin + 1.5 + fitted.offsetX,
        5 + 1.5 + fitted.offsetY,
        fitted.w,
        fitted.h
      );
      textStartX = margin + boxW + 5;
    } catch {
      textStartX = margin;
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isDefaultAlvo ? 26 : 21);
  if (isDefaultAlvo) {
    const wAlv = doc.getTextWidth('ALV');
    doc.setTextColor(255, 255, 255);
    doc.text('ALV', textStartX, 14.5);
    doc.setTextColor(...colorPrimary);
    doc.text('O', textStartX + wAlv, 14.5);

    doc.setDrawColor(...colorPrimary);
    doc.setLineWidth(0.8);
    doc.circle(pageW - margin - 6, 14, 5.2, 'S');
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.4);
    doc.circle(pageW - margin - 6, 14, 2.7, 'S');
    doc.setFillColor(...colorPrimary);
    doc.circle(pageW - margin - 6, 14, 1.0, 'F');
  } else {
    doc.setTextColor(255, 255, 255);
    const truncBrand = doc.splitTextToSize(brandName, 110)[0] || brandName;
    doc.text(truncBrand, textStartX, brandSub ? 14 : 16.5);
  }

  if (brandSub) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(226, 232, 240);
    doc.text(brandSub.toUpperCase(), textStartX, 21.2);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Nº ${rel.numero}`, pageW - margin - (isDefaultAlvo ? 16 : 0), 15.2, {
    align: 'right',
  });

  // --- Faixa Principal ---
  doc.setFillColor(...colorPrimary);
  doc.rect(0, 28, pageW, 10, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(docTitle.toUpperCase(), pageW / 2, 34.7, { align: 'center' });

  let y = 44;

  // --- Helper para caixa de informação ---
  const drawInfoCell = (
    x: number,
    cy: number,
    w: number,
    h: number,
    label: string,
    value: string,
    accent = false
  ) => {
    doc.setFillColor(accent ? 239 : 248, accent ? 243 : 250, accent ? 248 : 252);
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.3);
    doc.rect(x, cy, w, h, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...colorSecondary);
    doc.text(label.toUpperCase(), x + 2.5, cy + 4.2);

    doc.setFont('helvetica', accent ? 'bold' : 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(...COLOR_TEXT);
    const truncated = doc.splitTextToSize(value || '—', w - 5)[0] || '—';
    doc.text(truncated, x + 2.5, cy + 9.4);
  };

  drawInfoCell(margin, y, contentW * 0.56, 12.5, 'Condomínio / Posto', rel.condominio_nome, true);
  drawInfoCell(
    margin + contentW * 0.56 + 2,
    y,
    contentW * 0.21 - 2,
    12.5,
    'Data do Serviço',
    formatDateBR(rel.data_servico)
  );
  drawInfoCell(
    margin + contentW * 0.77 + 2,
    y,
    contentW * 0.23 - 2,
    12.5,
    'Modalidade',
    formatModalidade(rel.modalidade),
    true
  );
  y += 14.5;

  const col3 = (contentW - 4) / 3;
  drawInfoCell(margin, y, col3, 12.5, 'Técnico Responsável', rel.tecnico_nome);
  drawInfoCell(
    margin + col3 + 2,
    y,
    col3,
    12.5,
    'Ajudante / Auxiliar',
    rel.ajudante_nome || 'Não houve'
  );
  drawInfoCell(
    margin + (col3 + 2) * 2,
    y,
    col3,
    12.5,
    'Quem Acompanhou',
    formatAcompanhante(rel.acompanhou_tipo, rel.acompanhou_nome)
  );
  y += 14.5;

  doc.setFillColor(...colorSecondary);
  doc.rect(margin, y, contentW, 5.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  doc.text('HORÁRIO DO ATENDIMENTO', margin + 2.5, y + 3.9);
  y += 5.5;

  drawInfoCell(margin, y, col3, 11.5, 'Abertura', rel.hora_abertura || '--:--', true);
  drawInfoCell(margin + col3 + 2, y, col3, 11.5, 'Fechamento', rel.hora_fechamento || '--:--', true);
  drawInfoCell(
    margin + (col3 + 2) * 2,
    y,
    col3,
    11.5,
    'Duração Total',
    rel.duracao_texto || '—',
    true
  );
  y += 15;

  // --- Tipos de Serviço ---
  doc.setFillColor(...colorSecondary);
  doc.rect(margin, y, contentW, 5.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  doc.text('TIPOS DE SERVIÇO EXECUTADOS', margin + 2.5, y + 3.9);
  y += 5.5;

  doc.setFillColor(...COLOR_LIGHT_BG);
  doc.setDrawColor(...COLOR_BORDER);
  doc.rect(margin, y, contentW, 13.5, 'FD');

  const colsPerRow = 4;
  const itemW = contentW / colsPerRow;
  TIPOS_SERVICO.forEach((servico, idx) => {
    const col = idx % colsPerRow;
    const row = Math.floor(idx / colsPerRow);
    const bx = margin + 3 + col * itemW;
    const by = y + 3.2 + row * 5.8;
    const checked = rel.tipos_servico.includes(servico);

    doc.setDrawColor(...(checked ? colorPrimary : COLOR_BORDER));
    doc.setFillColor(...(checked ? colorPrimary : ([255, 255, 255] as [number, number, number])));
    doc.setLineWidth(0.35);
    doc.rect(bx, by, 3.2, 3.2, 'FD');
    if (checked) {
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.5);
      doc.line(bx + 0.6, by + 1.6, bx + 1.3, by + 2.4);
      doc.line(bx + 1.3, by + 2.4, bx + 2.6, by + 0.8);
    }

    doc.setFont('helvetica', checked ? 'bold' : 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLOR_TEXT);
    doc.text(servico, bx + 4.8, by + 2.6);
  });
  y += 17;

  // --- Descrição ---
  doc.setFillColor(...colorSecondary);
  doc.rect(margin, y, contentW, 5.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  doc.text('DESCRIÇÃO DO SERVIÇO', margin + 2.5, y + 3.9);
  y += 5.5;

  const descText = rel.descricao.trim() || 'Sem observações adicionais registradas.';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  const descLines = doc.splitTextToSize(descText, contentW - 6);
  const lineHeight = 4.6;
  const maxLinesFirstBox = Math.min(descLines.length, 13);
  const descBoxH = Math.max(21, maxLinesFirstBox * lineHeight + 6);

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...COLOR_BORDER);
  doc.rect(margin, y, contentW, descBoxH, 'FD');
  doc.setTextColor(...COLOR_TEXT);
  doc.text(descLines.slice(0, maxLinesFirstBox), margin + 3, y + 5.5);
  y += descBoxH + 4.5;

  if (descLines.length > maxLinesFirstBox) {
    const rest = descLines.slice(maxLinesFirstBox);
    drawFooter(doc, pageW, pageH, rel, colorPrimary, colorSecondary);
    doc.addPage();
    y = 14;
    doc.setFillColor(...colorSecondary);
    doc.rect(margin, y, contentW, 5.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(255, 255, 255);
    doc.text('DESCRIÇÃO DO SERVIÇO (CONTINUAÇÃO)', margin + 2.5, y + 3.9);
    y += 5.5;
    const restH = Math.max(18, rest.length * lineHeight + 6);
    doc.setDrawColor(...COLOR_BORDER);
    doc.rect(margin, y, contentW, restH, 'S');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(...COLOR_TEXT);
    doc.text(rest, margin + 3, y + 5.5);
    y += restH + 6;
  }

  // --- Fotos ---
  const photoSectionH = 60;
  if (y + photoSectionH + 48 > pageH - 28) {
    drawFooter(doc, pageW, pageH, rel, colorPrimary, colorSecondary);
    doc.addPage();
    y = 14;
  }

  doc.setFillColor(...colorSecondary);
  doc.rect(margin, y, contentW, 5.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  doc.text('REGISTRO FOTOGRÁFICO (ANTES E DEPOIS)', margin + 2.5, y + 3.9);
  y += 5.5;

  const photoBoxW = (contentW - 4) / 2;
  const photoBoxH = 52;

  const drawPhotoSlot = async (x: number, label: string, dataUrl: string | null) => {
    doc.setFillColor(...COLOR_LIGHT_BG);
    doc.setDrawColor(...COLOR_BORDER);
    doc.rect(x, y, photoBoxW, photoBoxH, 'FD');

    doc.setFillColor(...colorSecondary);
    doc.rect(x, y, photoBoxW, 5.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    doc.text(label, x + photoBoxW / 2, y + 3.6, { align: 'center' });

    if (dataUrl) {
      try {
        const dims = await loadImageDimensions(dataUrl);
        const fitted = fitImage(dims.w, dims.h, photoBoxW - 4, photoBoxH - 9);
        doc.addImage(
          dataUrl,
          detectImageFormat(dataUrl),
          x + 2 + fitted.offsetX,
          y + 7 + fitted.offsetY,
          fitted.w,
          fitted.h
        );
      } catch {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8);
        doc.setTextColor(...COLOR_MUTED);
        doc.text('Imagem indisponível', x + photoBoxW / 2, y + photoBoxH / 2 + 2, {
          align: 'center',
        });
      }
    } else {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(...COLOR_MUTED);
      doc.text('Nenhuma foto anexada', x + photoBoxW / 2, y + photoBoxH / 2 + 2, {
        align: 'center',
      });
    }
  };

  await drawPhotoSlot(margin, 'FOTO — ANTES', rel.foto_antes);
  await drawPhotoSlot(margin + photoBoxW + 4, 'FOTO — DEPOIS', rel.foto_depois);
  y += photoBoxH + 5;

  // --- Assinaturas ---
  doc.setFillColor(...colorSecondary);
  doc.rect(margin, y, contentW, 5.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(255, 255, 255);
  doc.text('ASSINATURAS E VALIDAÇÃO', margin + 2.5, y + 3.9);
  y += 5.5;

  const sigBoxW = (contentW - 4) / 2;
  const sigBoxH = 38;

  const drawSignatureSlot = async (
    x: number,
    title: string,
    subtitle: string,
    dataUrl: string | null
  ) => {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...COLOR_BORDER);
    doc.rect(x, y, sigBoxW, sigBoxH, 'FD');

    if (dataUrl) {
      try {
        const dims = await loadImageDimensions(dataUrl);
        const fitted = fitImage(dims.w, dims.h, sigBoxW - 10, 20);
        doc.addImage(
          dataUrl,
          detectImageFormat(dataUrl),
          x + 5 + fitted.offsetX,
          y + 3 + fitted.offsetY,
          fitted.w,
          fitted.h
        );
      } catch {
        // ignore broken signature image
      }
    }

    doc.setDrawColor(...colorSecondary);
    doc.setLineWidth(0.35);
    doc.line(x + 8, y + 25.5, x + sigBoxW - 8, y + 25.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...colorSecondary);
    doc.text(title, x + sigBoxW / 2, y + 30.2, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...COLOR_MUTED);
    const truncSub = doc.splitTextToSize(subtitle, sigBoxW - 6)[0] || '';
    doc.text(truncSub, x + sigBoxW / 2, y + 34.4, { align: 'center' });
  };

  await drawSignatureSlot(
    margin,
    `TÉCNICO ${brandName.toUpperCase()}`,
    rel.tecnico_nome,
    rel.assinatura_tecnico
  );
  await drawSignatureSlot(
    margin + sigBoxW + 4,
    'CLIENTE / RESPONSÁVEL LOCAL',
    formatAcompanhante(rel.acompanhou_tipo, rel.acompanhou_nome),
    rel.assinatura_cliente
  );

  drawFooter(doc, pageW, pageH, rel, colorPrimary, colorSecondary);

  const fileName = `Relatorio_${sanitizeFilenamePart(brandName)}_${sanitizeFilenamePart(
    rel.condominio_nome
  )}_${rel.data_servico}.pdf`;
  const blob = doc.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });

  return { blob, fileName, file };
}

export function triggerDownloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
