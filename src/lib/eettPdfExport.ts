import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { ensureCustomPdfFont } from './docFonts';
import { buildEettDocument, type EettBlock, type EettTextRun } from './eettContent';
import { fitSizeContain, getDataUrlDimensions } from './imageFit';
import { drawJustifiedPlainLine, drawJustifiedRuns } from './pdfText';
import type { ProjectData } from './types';

interface JsPDFWithAutoTable extends jsPDF {
  lastAutoTable?: { finalY: number };
}

function buildVCard(project: ProjectData): string {
  const parts = (project.proyectista || 'PROYECTISTA').trim().split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : parts[0];
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${last};${first};;;`,
    `FN:${project.proyectista || 'Proyectista'}`,
    `TITLE:${project.proyectistaTitulo || 'Proyectista Sanitario'}`,
    project.proyectistaTelefono ? `TEL;TYPE=CELL:${project.proyectistaTelefono}` : '',
    project.proyectistaEmail ? `EMAIL:${project.proyectistaEmail}` : '',
    'END:VCARD',
  ]
    .filter(Boolean)
    .join('\n');
}

function drawRedLogoBox(
  doc: jsPDF,
  x: number,
  y: number,
  size: number,
  logoText: string,
  pdfFont: string
) {
  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.35);
  doc.rect(x, y, size, size);

  const pad = 1.0;
  doc.setFillColor(200, 16, 20);
  doc.rect(x + pad, y + pad, size - pad * 2, size - pad * 2, 'F');

  const display = (logoText || 'M|A|S|').trim().slice(0, 7);
  doc.setTextColor(255, 255, 255);
  doc.setFont(pdfFont, 'bold');
  const fontSize = display.length <= 4 ? 14 : display.length <= 6 ? 11.5 : 9.5;
  doc.setFontSize(fontSize);
  doc.text(display, x + size / 2, y + size / 2 + fontSize * 0.12, { align: 'center' });
  doc.setTextColor(0, 0, 0);
}

function drawHeaderAndFooter(
  doc: jsPDF,
  project: ProjectData,
  headerTitle: string,
  pageNumber: number,
  totalPages: number,
  pdfFont: string
) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginL = 32;
  const marginR = 20;

  const logoSize = 18;
  const logoX = marginL + 1;
  const logoY = 13;
  if (project.logoImageDataUrl) {
    try {
      doc.addImage(project.logoImageDataUrl, logoX, logoY, logoSize, logoSize, undefined, 'FAST');
    } catch {
      drawRedLogoBox(doc, logoX, logoY, logoSize, project.logoTexto, pdfFont);
    }
  } else {
    drawRedLogoBox(doc, logoX, logoY, logoSize, project.logoTexto, pdfFont);
  }

  const rightX = pageW - marginR;
  let headerY = 15.5;
  doc.setTextColor(0, 0, 0);
  if (project.codigoProyecto.trim()) {
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(7.5);
    doc.text(project.codigoProyecto.trim(), rightX, headerY, { align: 'right' });
    headerY += 4.0;
  }

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(8.5);
  doc.text(headerTitle, rightX, headerY, { align: 'right' });
  headerY += 3.5;

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(7.5);
  const lineaDir = [project.identificacionLote, project.direccion, project.sector]
    .filter((s) => s && s.trim())
    .join(', ')
    .toUpperCase();
  if (lineaDir) {
    const dirLines = doc.splitTextToSize(lineaDir, 118) as string[];
    for (const dl of dirLines) {
      doc.text(dl, rightX, headerY, { align: 'right' });
      headerY += 3.1;
    }
  }
  if (project.comuna.trim()) {
    doc.text(`COMUNA DE ${project.comuna.trim().toUpperCase()}`, rightX, headerY, {
      align: 'right',
    });
  }

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 0, 0);
  doc.text(`${pageNumber}/${totalPages}`, rightX, pageH - 18, { align: 'right' });

  const footerY = pageH - 12;
  const email = (project.proyectistaEmail || '').trim();
  const tel = (project.proyectistaTelefono || '').trim();
  if (email || tel) {
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(8.5);
    const sep = email && tel ? ' - ' : '';
    const emailW = email ? doc.getTextWidth(email) : 0;
    const sepW = sep ? doc.getTextWidth(sep) : 0;
    const telW = tel ? doc.getTextWidth(tel) : 0;
    const totalW = emailW + sepW + telW;
    let curX = pageW / 2 - totalW / 2;

    if (email) {
      doc.setTextColor(0, 0, 238);
      doc.text(email, curX, footerY);
      doc.setDrawColor(0, 0, 238);
      doc.setLineWidth(0.2);
      doc.line(curX, footerY + 0.6, curX + emailW, footerY + 0.6);
      curX += emailW;
    }
    doc.setTextColor(0, 0, 0);
    if (sep) {
      doc.text(sep, curX, footerY);
      curX += sepW;
    }
    if (tel) {
      doc.text(tel, curX, footerY);
    }
  }
}

async function buildEettPdfDoc(project: ProjectData): Promise<jsPDF> {
  const docModel = buildEettDocument(project);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: project.formatoPapel === 'a4' ? 'a4' : 'letter',
  }) as JsPDFWithAutoTable;
  const pdfFont = await ensureCustomPdfFont(doc, project.tipografia);

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginL = 32;
  const marginR = 20;
  const contentW = pageW - marginL - marginR;
  const topStart = 40;
  const bottomLimit = pageH - 21;

  let y = topStart;

  const newPage = () => {
    doc.addPage();
    y = topStart;
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      newPage();
    }
  };

  const writePlainLines = (
    text: string,
    x: number,
    maxW: number,
    fontSize = 8.9,
    bold = false,
    lineH = 3.85,
    afterGap = 1.4
  ) => {
    doc.setFont(pdfFont, bold ? 'bold' : 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(0, 0, 0);
    const lines = doc.splitTextToSize(text, maxW) as string[];
    lines.forEach((line, idx) => {
      if (y + lineH > bottomLimit) {
        newPage();
        doc.setFont(pdfFont, bold ? 'bold' : 'normal');
        doc.setFontSize(fontSize);
      }
      drawJustifiedPlainLine(doc, line, x, y, maxW, idx === lines.length - 1);
      y += lineH;
    });
    y += afterGap;
  };

  const writeRichParagraph = (runs: EettTextRun[], fontSize = 8.9, lineH = 3.85, afterGap = 1.5) => {
    if (runs.length === 1) {
      writePlainLines(runs[0].text, marginL, contentW, fontSize, Boolean(runs[0].bold), lineH, afterGap);
      return;
    }

    drawJustifiedRuns(doc, runs, {
      x: marginL,
      maxW: contentW,
      pdfFont,
      fontSize,
      lineH,
      getY: () => y,
      setY: (ny) => {
        y = ny;
      },
      ensureLineSpace: (needed) => ensureSpace(needed),
      afterGap,
    });
  };

  const renderTable = (
    headers: string[],
    rows: string[][],
    colWidthsPct?: number[],
    compactWidth = false,
    centerAll = false,
    borderless = false,
    compactRows = false
  ) => {
    const availH = bottomLimit - y;
    const rowEst = borderless || compactRows ? 4.4 : 6.0;
    const estH = 6 + rows.length * rowEst;

    if (borderless) {
      // Allow multi-row borderless norms tables to start immediately on current page
      // and flow seamlessly across pages via autoTable (only break if < 15 mm left)
      if (availH < 15 && y > topStart + 12) {
        newPage();
      }
    } else {
      // For compact bordered data tables, keep together only when remaining space is small
      const compact = estH > availH && estH * 0.78 <= availH;
      if (estH > availH && !compact && availH < 34 && y > topStart + 16) {
        newPage();
      }
    }

    const compact = !borderless && estH > bottomLimit - y && estH * 0.78 <= bottomLimit - y;
    const tableW = compactWidth ? Math.min(118, contentW) : contentW;
    const leftM = marginL + (contentW - tableW) / 2;
    const rightM = pageW - leftM - tableW;

    const columnStyles: Record<number, { cellWidth?: number; halign?: 'left' | 'center' }> = {};
    if (colWidthsPct) {
      colWidthsPct.forEach((pct, idx) => {
        columnStyles[idx] = {
          cellWidth: (tableW * pct) / 100,
          halign: centerAll ? 'center' : 'left',
        };
      });
    } else if (centerAll) {
      headers.forEach((_, idx) => {
        columnStyles[idx] = { halign: 'center' };
      });
    }

    autoTable(doc, {
      startY: y,
      margin: { left: leftM, right: rightM, top: topStart, bottom: 21 },
      tableWidth: tableW,
      head: [headers],
      body: rows,
      theme: borderless ? 'plain' : 'grid',
      showHead: borderless ? 'firstPage' : 'everyPage',
      rowPageBreak: 'avoid',
      styles: {
        font: pdfFont,
        fontSize: borderless || compactRows ? 8.1 : compact ? 7.6 : 8.2,
        cellPadding: borderless
          ? { top: 0.55, bottom: 0.55, left: 0.4, right: 1.8 }
          : compact || compactRows
          ? { top: 1.0, bottom: 1.0, left: 1.8, right: 1.8 }
          : { top: 1.4, bottom: 1.4, left: 2.2, right: 2.2 },
        textColor: [0, 0, 0],
        fillColor: [255, 255, 255],
        lineColor: borderless ? [255, 255, 255] : [0, 0, 0],
        lineWidth: borderless ? 0 : 0.2,
        valign: borderless ? 'top' : 'middle',
      },
      headStyles: {
        font: pdfFont,
        fillColor: [255, 255, 255],
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        halign: centerAll ? 'center' : 'left',
        cellPadding: borderless
          ? { top: 0.5, bottom: 1.1, left: 0.4, right: 1.8 }
          : undefined,
      },
      columnStyles,
    });

    y = (doc.lastAutoTable?.finalY ?? y + 16) + (borderless ? 2.2 : 3.0);
  };

  // Title on Page 1
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(0, 0, 0);
  doc.text(docModel.docTitle, marginL, y);
  const titleW = doc.getTextWidth(docModel.docTitle);
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.line(marginL, y + 1.0, marginL + Math.min(titleW, contentW), y + 1.0);
  y += 6.5;

  // Right-side cover metadata block
  const coverX = marginL + contentW * 0.54;
  docModel.coverLines.forEach((line, idx) => {
    doc.setFont(pdfFont, idx === 0 ? 'bold' : 'normal');
    doc.setFontSize(idx === 0 ? 9.5 : 8.8);
    const wrapped = doc.splitTextToSize(line, contentW * 0.46) as string[];
    for (const wl of wrapped) {
      doc.text(wl, coverX, y);
      y += 3.85;
    }
  });
  y += 2.5;

  const renderBlock = (block: EettBlock) => {
    switch (block.type) {
      case 'sectionHeading':
        ensureSpace(15);
        y += 1.6;
        doc.setFont(pdfFont, 'bold');
        doc.setFontSize(9.5);
        doc.text(block.number, marginL, y);
        doc.text(block.title, marginL + 10, y);
        y += 4.4;
        break;

      case 'subHeading':
        ensureSpace(13);
        y += 1.2;
        doc.setFont(pdfFont, 'bold');
        doc.setFontSize(9.2);
        doc.text(block.number, marginL, y);
        doc.text(block.title, marginL + 10, y);
        y += 4.1;
        break;

      case 'plainHeading':
        ensureSpace(12);
        y += 1.0;
        doc.setFont(pdfFont, 'bold');
        doc.setFontSize(9.2);
        doc.text(block.title, marginL, y);
        y += 4.1;
        break;

      case 'paragraph':
        writeRichParagraph(block.runs, 8.9, 3.85, 1.5);
        break;

      case 'bullets': {
        const bx = marginL + (block.indent === 2 ? 14 : 8);
        const bw = contentW - (block.indent === 2 ? 14 : 8);
        const textW = bw - 4;
        for (const item of block.items) {
          doc.setFont(pdfFont, 'normal');
          doc.setFontSize(8.8);
          const lines = doc.splitTextToSize(item, textW) as string[];
          if (y + Math.min(lines.length, 2) * 3.8 > bottomLimit) newPage();
          doc.text('•', bx, y);
          lines.forEach((ln, li) => {
            if (y + 3.8 > bottomLimit) {
              newPage();
              doc.setFont(pdfFont, 'normal');
              doc.setFontSize(8.8);
            }
            drawJustifiedPlainLine(doc, ln, bx + 4, y, textW, li === lines.length - 1);
            y += 3.8;
          });
          y += 0.55;
        }
        y += 1.1;
        break;
      }

      case 'letterList': {
        for (const item of block.items) {
          const lx = marginL + 7;
          const tx = marginL + 14;
          const tw = contentW - 14;
          doc.setFont(pdfFont, 'normal');
          doc.setFontSize(8.8);
          const lines = doc.splitTextToSize(item.text, tw) as string[];
          if (y + Math.min(lines.length, 2) * 3.85 > bottomLimit) newPage();
          doc.text(item.letter, lx, y);
          lines.forEach((ln, li) => {
            if (y + 3.85 > bottomLimit) {
              newPage();
              doc.setFont(pdfFont, 'normal');
              doc.setFontSize(8.8);
            }
            drawJustifiedPlainLine(doc, ln, tx, y, tw, li === lines.length - 1);
            y += 3.85;
          });
          y += 0.7;

          if (item.subBullets && item.subBullets.length > 0) {
            const sbx = marginL + 17;
            const sbw = contentW - 21;
            for (const sb of item.subBullets) {
              doc.setFont(pdfFont, 'normal');
              doc.setFontSize(8.7);
              const sbLines = doc.splitTextToSize(sb, sbw) as string[];
              if (y + Math.min(sbLines.length, 2) * 3.75 > bottomLimit) newPage();
              doc.text('•', sbx, y);
              sbLines.forEach((sbl, sbi) => {
                if (y + 3.75 > bottomLimit) {
                  newPage();
                  doc.setFont(pdfFont, 'normal');
                  doc.setFontSize(8.7);
                }
                drawJustifiedPlainLine(doc, sbl, sbx + 4, y, sbw, sbi === sbLines.length - 1);
                y += 3.75;
              });
              y += 0.5;
            }
            y += 0.6;
          }

          if (item.tableAfter) {
            renderTable(
              item.tableAfter.headers,
              item.tableAfter.rows,
              item.tableAfter.colWidths,
              true,
              true
            );
            if (item.tableAfter.captionAfter) {
              writePlainLines(item.tableAfter.captionAfter, marginL + 14, contentW - 14, 8.7, false, 3.8, 1.5);
            }
          }
        }
        y += 0.9;
        break;
      }

      case 'table':
        renderTable(
          block.headers,
          block.rows,
          block.colWidths,
          Boolean(block.compactWidth),
          Boolean(block.centerAll),
          Boolean(block.borderless),
          Boolean(block.compactRows)
        );
        break;
    }
  };

  for (const block of docModel.blocks) {
    renderBlock(block);
  }

  // Final signatures & QR block (adaptive fit to avoid stranded signature page)
  const sigBlockNormalH = project.incluirQR ? 62 : 34;
  const sigBlockCompactH = project.incluirQR ? 49 : 27;
  const remain = bottomLimit - y;
  let sigCompact = false;
  if (remain < sigBlockCompactH) {
    newPage();
  } else if (remain < sigBlockNormalH) {
    sigCompact = true;
  }

  y += sigCompact ? 5 : 9;

  if (project.codigoProyecto.trim()) {
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(7.5);
    doc.text(project.codigoProyecto.trim(), marginL, y);
    y += sigCompact ? 4 : 6;
  }

  const leftColCenter = marginL + contentW * 0.25;
  const rightColCenter = marginL + contentW * 0.75;
  const sigImgH = sigCompact ? 13 : 16;

  const drawFittedSignature = async (dataUrl: string | null, colCenter: number) => {
    if (dataUrl) {
      try {
        let dims = await getDataUrlDimensions(dataUrl);
        if (!dims) {
          const props = doc.getImageProperties(dataUrl);
          if (props && props.width > 0 && props.height > 0) {
            dims = { width: props.width, height: props.height };
          }
        }
        const fit = fitSizeContain(dims?.width ?? 44, dims?.height ?? sigImgH, 44, sigImgH, 'bottom');
        doc.addImage(
          dataUrl,
          colCenter - fit.width / 2,
          y + sigImgH - fit.height,
          fit.width,
          fit.height,
          undefined,
          'FAST'
        );
        return;
      } catch {
        // fallback to line below
      }
    }
    doc.setDrawColor(90, 90, 90);
    doc.setLineWidth(0.25);
    doc.line(colCenter - 22, y + sigImgH, colCenter + 22, y + sigImgH);
  };

  await drawFittedSignature(project.firmaImageDataUrl, leftColCenter);
  await drawFittedSignature(project.firmaPropietarioImageDataUrl, rightColCenter);

  const nameY = y + sigImgH + 4.5;
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(0, 0, 0);
  doc.text((project.proyectista || 'PROYECTISTA').toUpperCase(), leftColCenter, nameY, {
    align: 'center',
  });
  doc.text((project.proyectistaTitulo || 'PROYECTISTA').toUpperCase(), leftColCenter, nameY + 4, {
    align: 'center',
  });
  doc.text((project.propietario || 'PROPIETARIO').toUpperCase(), rightColCenter, nameY, {
    align: 'center',
  });
  doc.text('PROPIETARIO', rightColCenter, nameY + 4, { align: 'center' });

  if (project.incluirQR) {
    try {
      const qrDataUrl = await QRCode.toDataURL(buildVCard(project), { margin: 1, width: 220 });
      const qrSize = sigCompact ? 20 : 24;
      const qrX = pageW - marginR - qrSize - 2;
      const qrY = nameY + (sigCompact ? 7 : 10);
      doc.setFont(pdfFont, 'italic');
      doc.setFontSize(8);
      doc.text('Datos de contacto', qrX + qrSize / 2, qrY - 1.5, { align: 'center' });
      doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize, undefined, 'FAST');
    } catch {
      // ignore QR failure
    }
  }

  // Stamp headers and footers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderAndFooter(doc, project, docModel.headerTitle, p, totalPages, pdfFont);
  }

  return doc;
}

export async function generateEettPdfBlob(project: ProjectData): Promise<Blob> {
  const doc = await buildEettPdfDoc(project);
  return doc.output('blob');
}

export async function generateEettPdf(
  project: ProjectData,
  customFileName?: string
): Promise<void> {
  const doc = await buildEettPdfDoc(project);
  const slug = (project.identificacionLote || project.propietario || 'PROYECTO')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();

  doc.save(customFileName || `EETT_ALCANTARILLADO_${slug || 'PROYECTO'}.pdf`);
}
