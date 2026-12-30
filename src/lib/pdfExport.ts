import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import {
  buildPuntoConexionTexto,
  calculateProject,
  fmtInt,
  fmtNum,
} from './calculations';
import {
  CAMARAS_NCH2702,
  TABLA_ABSORCION,
  TABLA_TUBERIAS_PRINCIPALES,
  TABLA_TUBERIAS_SECUNDARIAS,
} from './normativa';
import { ensureCustomPdfFont } from './docFonts';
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
  // Outer thin black frame matching PLANTILLA_MEMORIA
  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.35);
  doc.rect(x, y, size, size);

  // Inner crimson red square
  const pad = 1.0;
  doc.setFillColor(200, 16, 20);
  doc.rect(x + pad, y + pad, size - pad * 2, size - pad * 2, 'F');

  // Text inside red box (e.g. M|A|S|)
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
  pageNumber: number,
  totalPages: number,
  pdfFont: string
) {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginL = 32;
  const marginR = 20;

  // Logo top-left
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

  // Right-aligned header lines (auto-wrapped so long addresses never collide with Comuna)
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
  const tituloHeader =
    project.tipoSolucion === 'particular'
      ? 'PROYECTO DE ALCANTARILLADO PARTICULAR'
      : 'PROYECTO DE ALCANTARILLADO DOMICILIARIO';
  doc.text(tituloHeader, rightX, headerY, { align: 'right' });
  headerY += 3.5;

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(7.5);
  const lineaDir = [
    project.identificacionLote,
    project.direccion,
    project.sector,
  ]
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
    doc.text(`COMUNA DE ${project.comuna.trim().toUpperCase()}`, rightX, headerY, { align: 'right' });
  }

  // Page counter (right above footer)
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(0, 0, 0);
  doc.text(`${pageNumber}/${totalPages}`, rightX, pageH - 18, { align: 'right' });

  // Footer contact line centered (blue underlined email + phone)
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

function drawAbsorptionCurveInPdf(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  measuredMinutes: number,
  pdfFont: string
) {
  const padL = 12;
  const padR = 6;
  const padT = 8;
  const padB = 10;
  const plotX = x + padL;
  const plotY = y + padT;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  // Box border
  doc.setDrawColor(160, 160, 160);
  doc.setLineWidth(0.2);
  doc.rect(x, y, w, h);

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(0, 0, 0);
  doc.text('CURVA PRUEBA DE ABSORCIÓN (L/m²/día vs. minutos)', x + w / 2, y + 5, {
    align: 'center',
  });

  const maxMin = 60;
  const maxRate = 220;
  const xPos = (m: number) => plotX + (m / maxMin) * plotW;
  const yPos = (r: number) => plotY + plotH - (r / maxRate) * plotH;

  // Grid
  doc.setDrawColor(220, 220, 220);
  doc.setLineWidth(0.15);
  for (let r = 0; r <= maxRate; r += 40) {
    doc.line(plotX, yPos(r), plotX + plotW, yPos(r));
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(6);
    doc.setTextColor(80, 80, 80);
    doc.text(String(r), plotX - 1.5, yPos(r) + 0.8, { align: 'right' });
  }
  for (let m = 0; m <= maxMin; m += 10) {
    doc.line(xPos(m), plotY, xPos(m), plotY + plotH);
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(6);
    doc.setTextColor(80, 80, 80);
    doc.text(String(m), xPos(m), plotY + plotH + 3.5, { align: 'center' });
  }

  // Axes
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.35);
  doc.line(plotX, plotY, plotX, plotY + plotH);
  doc.line(plotX, plotY + plotH, plotX + plotW, plotY + plotH);

  // Pozo curve
  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.45);
  for (let i = 0; i < TABLA_ABSORCION.length - 1; i++) {
    const a = TABLA_ABSORCION[i];
    const b = TABLA_ABSORCION[i + 1];
    doc.line(xPos(a.minutos), yPos(a.pozo), xPos(b.minutos), yPos(b.pozo));
  }

  // Dren curve (dashed)
  doc.setDrawColor(185, 28, 28);
  doc.setLineWidth(0.45);
  doc.setLineDashPattern([1.2, 0.9], 0);
  for (let i = 0; i < TABLA_ABSORCION.length - 1; i++) {
    const a = TABLA_ABSORCION[i];
    const b = TABLA_ABSORCION[i + 1];
    if (a.dren !== null && b.dren !== null) {
      doc.line(xPos(a.minutos), yPos(a.dren), xPos(b.minutos), yPos(b.dren));
    }
  }
  doc.setLineDashPattern([], 0);

  // Highlight measured minute
  const cm = Math.max(1, Math.min(60, measuredMinutes));
  doc.setDrawColor(100, 100, 100);
  doc.setLineWidth(0.25);
  doc.setLineDashPattern([0.8, 0.8], 0);
  doc.line(xPos(cm), plotY, xPos(cm), plotY + plotH);
  doc.setLineDashPattern([], 0);

  // Legend
  doc.setFontSize(6.2);
  doc.setTextColor(0, 0, 0);
  doc.setDrawColor(20, 20, 20);
  doc.setLineWidth(0.45);
  doc.line(plotX + plotW - 44, plotY + 4, plotX + plotW - 38, plotY + 4);
  doc.text('Pozo absorbente', plotX + plotW - 36, plotY + 4.8);

  doc.setDrawColor(185, 28, 28);
  doc.setLineDashPattern([1.2, 0.9], 0);
  doc.line(plotX + plotW - 44, plotY + 8, plotX + plotW - 38, plotY + 8);
  doc.setLineDashPattern([], 0);
  doc.text('Dren / cañería filtrante', plotX + plotW - 36, plotY + 8.8);

  doc.text('Tiempo (min)', plotX + plotW / 2, plotY + plotH + 7.5, { align: 'center' });
}

async function buildMemoriaPdfDoc(project: ProjectData): Promise<jsPDF> {
  const calc = calculateProject(project);
  const format = project.formatoPapel === 'a4' ? 'a4' : 'letter';
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format,
  }) as JsPDFWithAutoTable;
  const pdfFont = await ensureCustomPdfFont(doc, project.tipografia);

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginL = 32;
  const marginR = 20;
  const contentW = pageW - marginL - marginR;
  const topStart = 41;
  const bottomLimit = pageH - 22;

  let y = topStart;

  const ensureSpace = (needed: number) => {
    if (y > topStart + 4 && y + needed > bottomLimit) {
      doc.addPage();
      y = topStart;
    }
  };

  /**
   * Adaptive pagination helper:
   * - Returns 1 if normalH fits comfortably on current page.
   * - If remaining space is between minScale*normalH and normalH, returns a
   *   proportional scale factor so tables/charts tighten gently while remaining
   *   fully legible instead of jumping early and leaving sparse pages.
   * - Otherwise moves cleanly to a new page at scale 1.
   */
  const calcFitScale = (normalH: number, minScale = 0.78): number => {
    const rem = bottomLimit - y;
    if (y <= topStart + 4) {
      return rem >= normalH ? 1 : Math.max(minScale, Math.min(1, rem / normalH));
    }
    if (rem >= normalH) return 1;
    if (rem >= normalH * minScale) {
      return Math.max(minScale, Math.min(1, rem / normalH));
    }
    doc.addPage();
    y = topStart;
    return 1;
  };

  const scaledPad = (baseV: number, baseH: number, scale: number) => ({
    top: Math.max(0.7, Number((baseV * scale).toFixed(2))),
    right: Math.max(1.1, Number((baseH * Math.max(0.88, scale)).toFixed(2))),
    bottom: Math.max(0.7, Number((baseV * scale).toFixed(2))),
    left: Math.max(1.1, Number((baseH * Math.max(0.88, scale)).toFixed(2))),
  });

  const scaledFont = (basePt: number, scale: number, minPt = 7.1) =>
    Math.max(minPt, Number((basePt - (1 - scale) * 3.2).toFixed(2)));

  const centerTableMargins = (tableW: number) => {
    const pad = Math.max(0, (contentW - tableW) / 2);
    return {
      left: marginL + pad,
      right: marginR + pad,
      top: topStart,
      bottom: 24,
    };
  };

  const addSectionHeading = (num: number, title: string, minAfter = 18) => {
    ensureSpace(9 + minAfter);
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text(`${num}.   ${title.toUpperCase()}`, marginL, y);
    y += 5.5;
  };

  const addParagraph = (text: string, lineHeight = 4.05, afterGap = 3.8) => {
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(0, 0, 0);
    const lines = doc.splitTextToSize(text, contentW) as string[];
    lines.forEach((line, idx) => {
      ensureSpace(lineHeight + 2);
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(9.2);
      drawJustifiedPlainLine(doc, line, marginL, y, contentW, idx === lines.length - 1);
      y += lineHeight;
    });
    y += afterGap;
  };

  const tableBaseStyles = {
    font: pdfFont,
    fontSize: 8.5,
    textColor: [0, 0, 0] as [number, number, number],
    lineColor: [0, 0, 0] as [number, number, number],
    lineWidth: 0.2,
    cellPadding: { top: 1.2, right: 2.0, bottom: 1.2, left: 2.0 },
    halign: 'center' as const,
    valign: 'middle' as const,
  };

  const headStyles = {
    font: pdfFont,
    fillColor: [255, 255, 255] as [number, number, number],
    textColor: [0, 0, 0] as [number, number, number],
    fontStyle: 'bold' as const,
    lineColor: [0, 0, 0] as [number, number, number],
    lineWidth: 0.2,
  };

  // ================= PAGE 1 TITLE =================
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(pdfFont === 'courier' ? 10.5 : 11.5);
  doc.setTextColor(0, 0, 0);
  const mainTitle =
    project.tipoSolucion === 'particular'
      ? 'MEMORIA DE CÁLCULO - SISTEMA DE ALCANTARILLADO PARTICULAR'
      : 'MEMORIA DE CÁLCULO - SISTEMA DE ALCANTARILLADO DOMICILIARIO';
  const titleLines = doc.splitTextToSize(mainTitle, contentW) as string[];
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.4);
  for (const tLine of titleLines) {
    doc.text(tLine, marginL, y + 3);
    const lineW = Math.min(contentW, doc.getTextWidth(tLine) * 1.015);
    doc.line(marginL, y + 4.2, marginL + lineW, y + 4.2);
    y += 5.5;
  }
  y += 6.5;

  // Right-aligned metadata summary block (properly split per wrapped line so lines never overlap)
  const blockW = 82;
  const blockX = pageW - marginR - blockW;
  if (project.identificacionLote.trim()) {
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(9.5);
    const loteLines = doc.splitTextToSize(
      project.identificacionLote.trim().toUpperCase(),
      blockW
    ) as string[];
    for (const ll of loteLines) {
      doc.text(ll, blockX, y);
      y += 4.4;
    }
    y += 0.8;
  }
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(9);
  const summaryLines = [
    project.direccion.trim().toUpperCase(),
    project.sector.trim().toUpperCase(),
    project.comuna.trim() ? `COMUNA DE ${project.comuna.trim().toUpperCase()}` : '',
    project.mesAnio.trim().toUpperCase(),
    project.proyectista.trim() ? `PROYECTISTA: ${project.proyectista.trim().toUpperCase()}` : '',
  ].filter(Boolean);

  for (const line of summaryLines) {
    const wrapped = doc.splitTextToSize(line, blockW) as string[];
    for (const subLine of wrapped) {
      doc.text(subLine, blockX, y);
      y += 4.2;
    }
  }
  y += 4;

  // ================= 1. GENERALIDADES =================
  addSectionHeading(calc.sections.generalidades, 'GENERALIDADES');
  const fullLoc = [
    project.identificacionLote ? `el ${project.identificacionLote.toLowerCase()}` : '',
    project.direccion,
    project.sector,
    project.comuna ? `comuna de ${project.comuna}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  addParagraph(
    `El presente documento se refiere a los trabajos relacionados con las instalaciones del sistema de alcantarillado del proyecto de ${
      project.tipoInstalacionTexto || 'vivienda'
    } ubicado en ${fullLoc || 'la dirección indicada en planos'}.`
  );

  // ================= 2. PUNTO DE CONEXIÓN =================
  addSectionHeading(calc.sections.puntoConexion, 'PUNTO DE CONEXIÓN');
  const pc = buildPuntoConexionTexto(project);
  drawJustifiedRuns(
    doc,
    [
      { text: pc.prefijo, bold: false },
      { text: pc.destacado, bold: true },
      { text: pc.sufijo, bold: false },
    ],
    {
      x: marginL,
      maxW: contentW,
      pdfFont,
      fontSize: 9.2,
      lineH: 4.4,
      getY: () => y,
      setY: (ny) => {
        y = ny;
      },
      ensureLineSpace: (needed) => ensureSpace(needed),
      afterGap: 5,
    }
  );

  // ================= 3. REQUERIMIENTOS DE ALCANTARILLADO =================
  addSectionHeading(calc.sections.requerimientos, 'REQUERIMIENTOS DE ALCANTARILLADO');
  addParagraph(
    'Los requerimientos del sistema de alcantarillado para el caso particular analizado se estimarán en función del número de artefactos, usuarios del sistema y las unidades de equivalencia hidráulica (U.E.H.) asociadas (ver planos de proyecto).'
  );

  // ================= 4. BASES DE CÁLCULO =================
  addSectionHeading(calc.sections.basesCalculo, 'BASES DE CÁLCULO');
  addParagraph(
    'Para la red de alcantarillado de los recintos se han considerado, en el diseño de tuberías, los criterios intradomiciliarios, de acuerdo con las U.E.H. de los artefactos involucrados y las recomendaciones señaladas en el Reglamento de Instalaciones Domiciliarias de Agua Potable y Alcantarillado (RIDAA).'
  );

  ensureSpace(18);
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(9.2);
  doc.text('UNIDADES DE EQUIVALENCIA HIDRÁULICA (U.E.H.)', marginL, y);
  y += 6;
  addParagraph(
    'El diseño ha considerado el número de artefactos totales a instalar, definiendo las U.E.H. asociadas, las que reflejan el caudal de aguas servidas a ser evacuado al sistema de alcantarillado. El RIDAA entrega la siguiente tabla, donde se indican las U.E.H. y el diámetro mínimo de descarga correspondiente a cada artefacto.',
    4.3,
    3
  );

  // TABLA N°1
  const claseNote =
    calc.clasesUsadas.length === 1
      ? `PARA EL CASO DE ESTE PROYECTO TODOS LOS ARTEFACTOS CORRESPONDEN A LA CLASE ${calc.clasesUsadas[0]}.`
      : `PARA ESTE PROYECTO SE CONSIDERAN ARTEFACTOS CLASES ${calc.clasesUsadas.join(' Y ')}.`;

  const tabla1Width = 112;
  const tabla1EstHeight = 16 + calc.tabla1.length * 5.2;
  const t1Scale = calcFitScale(Math.min(tabla1EstHeight, 125), 0.72);

  autoTable(doc, {
    startY: y,
    tableWidth: tabla1Width,
    margin: centerTableMargins(tabla1Width),
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      ...tableBaseStyles,
      fontSize: scaledFont(8.2, t1Scale, 7.2),
      cellPadding: scaledPad(1.2, 1.5, t1Scale),
    },
    headStyles,
    columnStyles: {
      0: { cellWidth: 44 },
      1: { cellWidth: 18 },
      2: { cellWidth: 16 },
      3: { cellWidth: 34 },
    },
    head: [
      [
        {
          content: 'TABLA N°1',
          colSpan: 4,
          styles: { fontStyle: 'italic', fontSize: 8.5, halign: 'center' },
        },
      ],
      ['Artefacto', 'Sigla', 'U.E.H.', 'Diámetro Mínimo\nDescarga (mm)'],
    ],
    body: [
      ...calc.tabla1.map((r) => [r.nombre, r.sigla, String(r.ueh), String(r.dmd)]),
      [
        {
          content: claseNote,
          colSpan: 4,
          styles: { fontStyle: 'bold', fontSize: 7.3, halign: 'center' },
        },
      ],
    ],
  });
  y = (doc.lastAutoTable?.finalY ?? y + 40) + 6;

  // TABLA N°2 - CUADRO DE U.E.H
  const tabla2EstHeight = 30 + Math.max(1, calc.tabla2.length) * 5.8;
  const t2Scale = calcFitScale(Math.min(tabla2EstHeight, 115), 0.80);
  addParagraph('A continuación, se presenta la tabla con la U.E.H. total para las instalaciones proyectadas.', 4.2 * Math.max(0.92, t2Scale), 2.5);

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(8.5);
  doc.text('TABLA N°2', marginL + contentW / 2, y, { align: 'center' });
  y += 1.5;

  const t2FooterLabel =
    calc.clasesUsadas.length === 1
      ? `Artefactos son Clase ${calc.clasesUsadas[0]}`
      : `Clases ${calc.clasesUsadas.join(' / ')}`;

  const tabla2Width = 104;
  autoTable(doc, {
    startY: y,
    tableWidth: tabla2Width,
    margin: centerTableMargins(tabla2Width),
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      ...tableBaseStyles,
      fontSize: scaledFont(8.4, t2Scale, 7.3),
      cellPadding: scaledPad(1.25, 2.0, t2Scale),
    },
    headStyles,
    head: [
      [
        {
          content: 'CUADRO DE U.E.H',
          colSpan: 4,
          styles: { fontStyle: 'bold', fontSize: 9.5, halign: 'center' },
        },
      ],
      ['ARTEFACTO', 'U.E.H.\nARTEFACTO', 'CANT', 'TOTAL U.E.H.'],
    ],
    body: [
      ...(calc.tabla2.length > 0
        ? calc.tabla2.map((r) => [
            r.siglaTabla2,
            String(r.uehUnitario),
            { content: String(r.cantidad), styles: { fontStyle: 'bold' as const } },
            String(r.totalUeh),
          ])
        : [['Sin artefactos registrados', '-', '0', '0']]),
      [
        { content: 'TOTALES', styles: { fontStyle: 'bold' as const } },
        '',
        { content: String(calc.totalArtefactos), styles: { fontStyle: 'bold' as const } },
        {
          content: String(calc.totalUEH),
          rowSpan: 2,
          styles: { fontStyle: 'bold' as const, fontSize: 9.5, valign: 'middle' as const },
        },
      ],
      [
        { content: t2FooterLabel, colSpan: 3, styles: { fontStyle: 'bold' as const, fontSize: 8 } },
      ],
    ],
  });
  y = (doc.lastAutoTable?.finalY ?? y + 40) + 7;

  // TUBERÍAS
  const t3SecScale = calcFitScale(122, 0.78);
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(9.2);
  doc.text('TUBERÍAS', marginL, y);
  y += 4.8;
  addParagraph(
    'Los diámetros de las cañerías horizontales y verticales, así como las pendientes de las primeras, se han determinado de acuerdo con el RIDAA. Las pendientes consideradas corresponden a valores entre 3% y 15% para el caso de tuberías horizontales. Los diámetros, pendientes y niveles aparecen en los planos del proyecto.',
    4.2 * Math.max(0.92, t3SecScale),
    2.5
  );
  addParagraph(
    'El ángulo suplementario que forman los ejes de los ramales será el más pequeño posible y en ningún caso mayor de 120°, salvo caída. En el caso de los artefactos con pendientes menores a 3%, esto se justifica técnicamente a partir de la siguiente tabla que entrega el RIDAA, donde se indica el número de U.E.H. posibles de descargar por una tubería de diámetro y pendiente fijos.',
    4.2 * Math.max(0.92, t3SecScale),
    3.2
  );

  // TABLA N°3
  const show4 = project.incluirTabla3CuatroPorCiento;
  const colsT3 = show4 ? 5 : 4;
  const tabla3Width = show4 ? 116 : 104;
  const tabla3ColumnStyles: Record<number, { cellWidth: number }> = show4
    ? {
        0: { cellWidth: 40 },
        1: { cellWidth: 19 },
        2: { cellWidth: 19 },
        3: { cellWidth: 19 },
        4: { cellWidth: 19 },
      }
    : {
        0: { cellWidth: 44 },
        1: { cellWidth: 20 },
        2: { cellWidth: 20 },
        3: { cellWidth: 20 },
      };

  const t3Scale = calcFitScale(88, 0.78);
  autoTable(doc, {
    startY: y,
    tableWidth: tabla3Width,
    margin: centerTableMargins(tabla3Width),
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: {
      ...tableBaseStyles,
      fontSize: scaledFont(7.8, t3Scale, 7.0),
      cellPadding: scaledPad(1.1, 1.4, t3Scale),
    },
    headStyles,
    columnStyles: tabla3ColumnStyles,
    head: [
      [
        {
          content: 'TABLA N°3',
          colSpan: colsT3,
          styles: { fontStyle: 'italic', halign: 'center' },
        },
      ],
      [
        {
          content: 'CAPACIDAD DE TUBERÍAS HORIZONTALES',
          colSpan: colsT3,
          styles: { fontStyle: 'bold', halign: 'center' },
        },
      ],
      [
        { content: 'Diámetro de la\ntubería [mm]', rowSpan: 2 },
        { content: 'Máximo unidades equivalencia\nhidráulica instalada', colSpan: colsT3 - 1 },
      ],
      show4
        ? ['i = 1%', 'i = 2%', 'i = 3%', 'i = 4%']
        : ['i = 1%', 'i = 2%', 'i = 3%'],
    ],
    body: [
      [
        {
          content: 'TUBERÍAS PRINCIPALES',
          colSpan: colsT3,
          styles: { fontStyle: 'bold' as const, halign: 'center' as const },
        },
      ],
      ...TABLA_TUBERIAS_PRINCIPALES.map((r) =>
        show4
          ? [String(r.d), String(r.i1), String(r.i2), String(r.i3), String(r.i4)]
          : [String(r.d), String(r.i1), String(r.i2), String(r.i3)]
      ),
      [
        {
          content: 'TUBERÍAS SECUNDARIAS',
          colSpan: colsT3,
          styles: { fontStyle: 'bold' as const, halign: 'center' as const },
        },
      ],
      ...TABLA_TUBERIAS_SECUNDARIAS.map((r) =>
        show4
          ? [String(r.d), String(r.i1), String(r.i2), String(r.i3), String(r.i4)]
          : [String(r.d), String(r.i1), String(r.i2), String(r.i3)]
      ),
    ],
  });
  y = (doc.lastAutoTable?.finalY ?? y + 60) + 5;

  addParagraph('En el caso de las tuberías de descarga, estas llevarán una tapa de registro según las normas del RIDAA.', 4.3, 5);

  // ================= CÁMARAS DE INSPECCIÓN =================
  if (calc.sections.camarasInspeccion !== null) {
    const nchSpec = CAMARAS_NCH2702[project.tipoCamaraInspeccion][project.profundidadMaxCamara];
    addSectionHeading(calc.sections.camarasInspeccion, 'CÁMARAS DE INSPECCIÓN');
    addParagraph(
      `Las cámaras serán del tipo domiciliario y su disposición se señala en los planos del proyecto. Dichas cámaras se ajustarán a lo indicado en los planos y a la norma chilena NCh2702.Of2002${
        project.camarasPrefabs ? ', pudiendo prefabricarse cumpliendo la normativa aplicable' : ''
      }. Las dimensiones interiores serán de ${nchSpec.texto} y altura variable.`
    );
  }

  // Shared unified 5-column Esval OC-03 table (Desgrasadoras & Cortadora de Jabón)
  const camTableW = 122;

  const drawCamaraUnifiedTable = (
    title: string,
    cam: ProjectData['desgrasadoras'][number] | ProjectData['cortadoraJabon'],
    r: ReturnType<typeof calculateProject>['cortadoraJabonCalc'],
    forcedScale?: number
  ) => {
    const diasRed = Math.max(1, Math.floor(r.frecuenciaDias));
    const factorVol = fmtNum(cam.minutosRetencion / 1000, 2);
    const rightBlankSpan = 2 + cam.artefactos.length;

    const estH = 68 + cam.artefactos.length * 5.2;
    const sc = forcedScale ?? calcFitScale(estH, 0.78);
    const subFs = scaledFont(7.1, sc, 6.7);

    autoTable(doc, {
      startY: y,
      tableWidth: camTableW,
      margin: centerTableMargins(camTableW),
      rowPageBreak: 'avoid',
      theme: 'grid',
      styles: {
        ...tableBaseStyles,
        fontSize: scaledFont(7.8, sc, 7.1),
        cellPadding: scaledPad(1.2, 1.4, sc),
      },
      headStyles,
      columnStyles: {
        0: { cellWidth: 20 },
        1: { cellWidth: 19 },
        2: { cellWidth: 20 },
        3: { cellWidth: 27 },
        4: { cellWidth: 36 },
      },
      head: [
        [
          {
            content: title,
            colSpan: 5,
            styles: { fontStyle: 'bold', fontSize: scaledFont(9.0, sc, 8.2), halign: 'center' },
          },
        ],
      ],
      body: [
        [
          { content: 'Artefacto', styles: { fontStyle: 'bold' as const } },
          { content: 'cant', styles: { fontStyle: 'bold' as const } },
          { content: 'Gasto c/u', styles: { fontStyle: 'bold' as const } },
          { content: 'Lts/min. Total', styles: { fontStyle: 'bold' as const } },
          { content: '', rowSpan: rightBlankSpan },
        ],
        ...cam.artefactos.map((a) => [
          a.sigla,
          String(a.cantidad),
          String(a.gastoUnitario),
          String(a.cantidad * a.gastoUnitario),
        ]),
        [
          { content: 'CAUDAL (Q)', colSpan: 3, styles: { fontStyle: 'bold' as const } },
          `${r.caudalQ} lt/min`,
        ],
        [
          {
            content: 'Capacidad Máxima Retención (QMC)',
            colSpan: 3,
            styles: { fontStyle: 'bold' as const },
          },
          `${fmtNum(r.cmr, 1)} kg`,
          `(Q*${fmtNum(cam.crm, 1)})`,
        ],
        [
          {
            content: 'Grasas removidas al día (R)',
            colSpan: 3,
            rowSpan: 2,
            styles: { fontStyle: 'bold' as const },
          },
          { content: `${fmtNum(r.r, 1)} kg/dia`, rowSpan: 2 },
          '0,00006*C*Q*J',
        ],
        [
          {
            content: `J=${cam.duracionJornada} hr y C=${cam.concentracionGrasas} mg/lt`,
            styles: { fontSize: subFs },
          },
        ],
        [
          {
            content: 'Frecuencia de Limpieza (F)',
            colSpan: 3,
            rowSpan: 2,
            styles: { fontStyle: 'bold' as const },
          },
          `${fmtNum(r.frecuenciaDias, 1)} dias`,
          'QMC/R',
        ],
        [
          {
            content: `FRECUENCIA DE LIMPIEZA CADA ${diasRed} DIAS`,
            colSpan: 2,
            styles: { fontStyle: 'bold' as const, fontSize: subFs },
          },
        ],
        [
          { content: 'Volumen (V m3)', colSpan: 3, styles: { fontStyle: 'bold' as const } },
          { content: `${fmtNum(r.volumenRequeridoM3, 2)} m3`, styles: { fontStyle: 'bold' as const } },
          `Q*${factorVol}`,
        ],
        [
          { content: 'DIMENSIONES', colSpan: 5, styles: { fontStyle: 'bold' as const } },
        ],
        [
          { content: 'Volumen', styles: { fontStyle: 'bold' as const } },
          'Ancho',
          'Largo',
          'Prof. Liquido',
          {
            content: 'Prof. Min. Cámara\n(Prof. Liq. *1,2)',
            styles: { fontSize: subFs },
          },
        ],
        [
          {
            content: `${fmtNum(r.volumenProyectadoM3, 2)} m3`,
            styles: { fontStyle: 'bold' as const },
          },
          `${fmtNum(cam.ancho, 2)} m`,
          `${fmtNum(cam.largo, 2)} m`,
          `${fmtNum(cam.profLiquido, 2)} m`,
          `${fmtNum(r.profMinimaM, 2)} m`,
        ],
      ],
    });
    y = (doc.lastAutoTable?.finalY ?? y + 58) + (sc < 0.9 ? 4 : 5.5);
  };

  // ================= CÁMARAS DESGRASADORAS =================
  if (calc.sections.desgrasadoras !== null) {
    const dgEst = 96 + (project.desgrasadoras.length > 1 ? 65 : 0);
    const dgScale = calcFitScale(Math.min(dgEst, 145), 0.78);
    addSectionHeading(calc.sections.desgrasadoras, 'CÁMARAS DESGRASADORAS', 30);
    const cantText =
      project.desgrasadoras.length === 1
        ? 'UNA CÁMARA DESGRASADORA:'
        : `${project.desgrasadoras.length} CÁMARAS DESGRASADORAS:`;
    addParagraph(`Se contempla la instalación de ${cantText}`, 4.3, 2.5);

    for (const dg of project.desgrasadoras) {
      const r = calc.desgrasadorasCalc[dg.id];
      const names = dg.artefactos.map((a) => a.nombre.toLowerCase()).join(' y ');
      addParagraph(
        `Cámara desgrasadora N.° ${dg.numero}: Atenderá al recinto ${dg.recinto.toLowerCase()}; esto es, la descarga de los artefactos ${names}, con un volumen útil de ${fmtNum(r.volumenProyectadoM3, 2)} m³ (${fmtNum(dg.ancho, 2)} × ${fmtNum(dg.largo, 2)} × ${fmtNum(dg.profLiquido, 2)} m).`,
        4.1,
        2
      );
    }
    addParagraph('A continuación, se presenta el cálculo según el estándar técnico Esval OC-03.', 4.3, 4);

    for (const dg of project.desgrasadoras) {
      const titleSuffix = dg.recinto.trim() ? ` - ${dg.recinto.trim().toUpperCase()}` : '';
      drawCamaraUnifiedTable(
        `CALCULO PARA DESGRASADORA N°${dg.numero}${titleSuffix}`,
        dg,
        calc.desgrasadorasCalc[dg.id],
        project.desgrasadoras.length === 1 ? dgScale : undefined
      );
    }

    ensureSpace(22);
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(9.2);
    doc.text('CONCLUSIONES', marginL, y);
    y += 5;
    const minFreq = Math.min(
      ...project.desgrasadoras.map((d) => calc.desgrasadorasCalc[d.id]?.frecuenciaDias ?? 0)
    );
    const allVolOk = project.desgrasadoras.every((d) => calc.desgrasadorasCalc[d.id]?.cumpleVolumen);
    addParagraph(
      `1. Los volúmenes proyectados ${
        allVolOk
          ? 'son mayores o iguales que los requeridos para 30 minutos de retención, por lo cual cumplen.'
          : 'NO cumplen el mínimo requerido; revisar dimensionamiento.'
      }`,
      4.1,
      1.2
    );
    addParagraph(
      '2. Las profundidades mínimas de cámara corresponden a 1,2 veces la altura del líquido proyectado.',
      4.1,
      1.2
    );
    addParagraph(
      `3. La frecuencia de limpieza recomendada es cada ${Math.max(1, Math.floor(minFreq))} días.`,
      4.1,
      4.5
    );
  }

  // ================= CÁMARA CORTADORA DE JABÓN =================
  if (calc.sections.cortadoraJabon !== null) {
    const cj = project.cortadoraJabon;
    const cjTitleSuffix = cj.recinto.trim() ? ` - ${cj.recinto.trim().toUpperCase()}` : '';
    const cjScale = calcFitScale(106, 0.78);
    addSectionHeading(calc.sections.cortadoraJabon, 'CÁMARA CORTADORA DE JABÓN', 28);
    addParagraph(
      `Se contempla la instalación de UNA CÁMARA CORTADORA DE JABÓN CON UN VOLUMEN ÚTIL DE ${fmtNum(
        calc.cortadoraJabonCalc.volumenProyectadoM3,
        2
      )} M³ (${fmtNum(cj.ancho, 2)} × ${fmtNum(cj.largo, 2)} × ${fmtNum(cj.profLiquido, 2)} m); esta cámara servirá al recinto ${cj.recinto.toUpperCase()}. A continuación, se presenta el cálculo según el estándar técnico Esval OC-03.`,
      4.2 * Math.max(0.92, cjScale),
      3.5
    );

    drawCamaraUnifiedTable(
      `CALCULO PARA CORTADORA DE JABON${cjTitleSuffix}`,
      cj,
      calc.cortadoraJabonCalc,
      cjScale
    );

    ensureSpace(22);
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(9.2);
    doc.text('CONCLUSIONES', marginL, y);
    y += 4.8;
    addParagraph(
      `1. El volumen proyectado ${
        calc.cortadoraJabonCalc.cumpleVolumen
          ? 'es mayor o igual que el requerido para 30 minutos de retención, por lo cual cumple.'
          : 'es inferior al requerido; verificar dimensionamiento.'
      }`,
      4.1,
      1.2
    );
    addParagraph(
      `2. La profundidad mínima de cámara corresponde a 1,2 veces la altura del líquido proyectado (${fmtNum(
        calc.cortadoraJabonCalc.profMinimaM,
        2
      )} m).`,
      4.1,
      1.2
    );
    addParagraph(
      `3. La frecuencia de limpieza recomendada es cada ${Math.max(
        1,
        Math.floor(calc.cortadoraJabonCalc.frecuenciaDias)
      )} días.`,
      4.1,
      4.5
    );
  }

  // ================= PLANTA DE TRATAMIENTO / FOSA SÉPTICA =================
  if (calc.sections.tratamiento !== null) {
    const isPlanta = project.tipoTratamiento === 'planta_prefabricada';
    const tituloTrat = isPlanta ? 'PLANTA DE TRATAMIENTO' : 'FOSA SÉPTICA';
    const tratScale = calcFitScale(isPlanta ? 92 : 76, 0.78);
    addSectionHeading(calc.sections.tratamiento, tituloTrat, 26);
    addParagraph(
      `Se dispondrá de ${
        isPlanta ? 'una PLANTA DE TRATAMIENTO COMPACTA' : 'una FOSA SÉPTICA'
      } "${project.modeloTratamiento.toUpperCase()}", de ${fmtInt(
        project.volumenUtilDisponibleLitros
      )} L útiles, la que deberá limpiarse ${project.frecuenciaLimpiezaTratamiento}.`,
      4.2 * Math.max(0.92, tratScale),
      2.5
    );
    addParagraph(
      `El volumen útil ${
        calc.tratamiento.cumple
          ? 'supera el cálculo realizado en base al número de usuarios.'
          : 'NO supera el cálculo requerido; ajustar capacidad del equipo.'
      }`,
      4.2 * Math.max(0.92, tratScale),
      2.5
    );

    const tratTableW = 104;
    const tTratScale = calcFitScale(54, 0.78);
    const effTratScale = Math.min(tratScale, tTratScale);
    autoTable(doc, {
      startY: y,
      tableWidth: tratTableW,
      margin: centerTableMargins(tratTableW),
      rowPageBreak: 'avoid',
      theme: 'grid',
      styles: {
        ...tableBaseStyles,
        fontSize: scaledFont(8.2, effTratScale, 7.2),
        cellPadding: scaledPad(1.25, 2.0, effTratScale),
        halign: 'left',
      },
      headStyles,
      head: [
        [
          {
            content: `MEMORIA DE CÁLCULO ${(project.tipoInstalacionTexto || 'VIVIENDA').toUpperCase()}`,
            colSpan: 2,
            styles: { halign: 'center' },
          },
        ],
        [
          {
            content: `${tituloTrat} ${project.modeloTratamiento.toUpperCase()}`,
            colSpan: 2,
            styles: { halign: 'center' },
          },
        ],
      ],
      body: [
        [
          { content: `N° ${project.etiquetaUsuarios.toUpperCase()}`, styles: { fontStyle: 'bold' as const } },
          { content: fmtInt(project.numeroUsuarios), styles: { halign: 'center' as const, fontStyle: 'bold' as const } },
        ],
        [
          'DOTACIÓN',
          { content: `${fmtInt(project.dotacion)} LT/HAB/DIA`, styles: { halign: 'center' as const } },
        ],
        [
          'CONSUMO TOTAL',
          { content: `${fmtInt(calc.tratamiento.consumoTotalLitros)} LT`, styles: { halign: 'center' as const } },
        ],
        [
          `${project.porcentajeLodos}% LODOS`,
          { content: `${fmtInt(calc.tratamiento.volumenLodosLitros)} LT`, styles: { halign: 'center' as const } },
        ],
        [
          'VOLUMEN UTIL NECESARIO',
          { content: `${fmtInt(calc.tratamiento.volumenUtilNecesarioLitros)} LT`, styles: { halign: 'center' as const } },
        ],
        [
          { content: 'VOLUMEN UTIL NECESARIO', styles: { fontStyle: 'bold' as const } },
          { content: `${fmtNum(calc.tratamiento.volumenUtilNecesarioM3, 2)} M3`, styles: { halign: 'center' as const, fontStyle: 'bold' as const } },
        ],
        [
          { content: 'VOLUMEN UTIL DISPONIBLE', styles: { fontStyle: 'bold' as const } },
          { content: `${fmtNum(calc.tratamiento.volumenUtilDisponibleM3, 2)} M3`, styles: { halign: 'center' as const, fontStyle: 'bold' as const } },
        ],
      ],
    });
    y = (doc.lastAutoTable?.finalY ?? y + 40) + 5;

    if (
      project.tipoTratamiento === 'planta_prefabricada' &&
      project.sistemaTratamientoDescripcion.trim()
    ) {
      addParagraph(
        `Los detalles técnicos del funcionamiento de ${project.modeloTratamiento.toUpperCase()} y de la calidad del efluente se exponen en ficha adjunta del fabricante. ${project.sistemaTratamientoDescripcion}`,
        4.3,
        5
      );
    }
  }

  // ================= CÁMARA DE CONTACTO =================
  if (calc.sections.camaraContacto !== null) {
    const ccScale = calcFitScale(60, 0.78);
    addSectionHeading(calc.sections.camaraContacto, 'CÁLCULO DE CÁMARA DE CONTACTO', 24);
    addParagraph(
      'Para el dimensionamiento se considera la situación más desfavorable que es que el 100% de la dotación sea dirigida a la cámara de contacto.',
      4.2 * Math.max(0.92, ccScale),
      2.5
    );

    const ccTableW = 106;
    const tCcScale = Math.min(ccScale, calcFitScale(40, 0.78));
    autoTable(doc, {
      startY: y,
      tableWidth: ccTableW,
      margin: centerTableMargins(ccTableW),
      rowPageBreak: 'avoid',
      theme: 'grid',
      styles: {
        ...tableBaseStyles,
        fontSize: scaledFont(8.2, tCcScale, 7.2),
        cellPadding: scaledPad(1.25, 2.0, tCcScale),
        halign: 'left',
      },
      headStyles,
      head: [[{ content: 'CÁMARA DE CONTACTO', colSpan: 3, styles: { halign: 'center' } }]],
      body: [
        ['VOLUMEN AGUAS SERVIDAS', { content: fmtInt(calc.camaraContacto.volumenDiaLitros), styles: { halign: 'center' as const } }, 'LT/DIA'],
        ['VOLUMEN AGUAS SERVIDAS', { content: fmtNum(calc.camaraContacto.volumenMinLitros, 2), styles: { halign: 'center' as const } }, 'LT/MIN'],
        [
          { content: 'RETENCION MINIMA', styles: { fontStyle: 'bold' as const } },
          { content: String(calc.camaraContacto.retencionMin), styles: { halign: 'center' as const, fontStyle: 'bold' as const } },
          { content: 'MIN', styles: { fontStyle: 'bold' as const } },
        ],
        [
          { content: 'VOLUMEN MINIMO', styles: { fontStyle: 'bold' as const } },
          { content: fmtNum(calc.camaraContacto.volumenMinimoLitros, 1), styles: { halign: 'center' as const, fontStyle: 'bold' as const } },
          { content: 'LT', styles: { fontStyle: 'bold' as const } },
        ],
        [
          'VOLUMEN PROYECTADO',
          { content: fmtInt(calc.camaraContacto.volumenProyectadoLitros), styles: { halign: 'center' as const } },
          'LT',
        ],
      ],
    });
    y = (doc.lastAutoTable?.finalY ?? y + 32) + 5;
  }

  // ================= PRUEBA DE INFILTRACIÓN =================
  if (calc.sections.pruebaInfiltracion !== null) {
    // Allow Prueba de Infiltración + chart to compact up to ~25% so it fits cleanly below Fosa/Contacto without half-empty pages
    const piScale = calcFitScale(116, 0.74);
    addSectionHeading(calc.sections.pruebaInfiltracion, 'PRUEBA DE INFILTRACIÓN', 26);
    const esSoloPozo = project.tipoInfiltracion === 'pozo';
    const indiceLabel = esSoloPozo
      ? `índice K5 de ${calc.pozo.tasaInfiltracion} L/m²/día para pozo absorbente`
      : project.tipoInfiltracion === 'dren'
      ? `índice K5 de ${calc.dren.tasaInfiltracion} L/m²/día para drenes`
      : `índice K5 de ${calc.dren.tasaInfiltracion} L/m²/día para drenes y ${calc.pozo.tasaInfiltracion} L/m²/día para pozo`;

    addParagraph(
      `Se realizó una prueba de infiltración con ${project.calicatasMinutos.length} calicata(s) en el sector destinado a infiltración. El tiempo promedio medido fue de ${fmtNum(
        calc.infiltracion.promedioMinutos,
        project.calicatasMinutos.length > 1 ? 1 : 0
      )} minutos, lo que corresponde a un ${indiceLabel}, según la tabla de absorción anexa.`,
      4.1 * Math.max(0.90, piScale),
      2.2
    );

    const stepLh = piScale < 0.9 ? 3.55 : 3.9;
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(piScale < 0.9 ? 8.5 : 8.9);
    doc.text('MÉTODO:', marginL, y);
    y += piScale < 0.9 ? 3.8 : 4.3;
    const metodo = [
      '1. Se realiza una calicata con la profundidad media estimada del sistema de infiltración. En el fondo, se excava un cuadrado de 0,30 x 0,30 x 0,30 m.',
      '2. Se llena con agua hasta una altura de 15 cm y se marca dicho nivel.',
      '3. Se espera que el terreno absorba el agua completamente.',
      '4. Se vuelve a llenar con agua hasta la altura de 15 cm.',
      '5. Se toma el tiempo de absorción en bajar 2,5 cm de la marca de los 15 cm.',
      '6. Con ese tiempo se consulta la tabla de absorción y, según la curva del gráfico de tiempo de absorción, se determina el valor correspondiente al caso analizado.',
    ];
    const metodoFontSize = piScale < 0.9 ? 8.5 : 8.9;
    for (const step of metodo) {
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(metodoFontSize);
      const lines = doc.splitTextToSize(step, contentW - 8) as string[];
      lines.forEach((l, li) => {
        ensureSpace(stepLh + 1);
        doc.setFont(pdfFont, 'normal');
        doc.setFontSize(metodoFontSize);
        drawJustifiedPlainLine(doc, l, marginL + 6, y, contentW - 8, li === lines.length - 1);
        y += stepLh;
      });
    }
    y += piScale < 0.9 ? 2.5 : 3.5;

    // Adaptive chart sizing: shrinks smoothly down to 35mm height (maintaining legibility) to avoid stranding on an empty page
    const chartScale = calcFitScale(50, 0.70);
    const chartH = Math.max(35, Math.min(50, Math.round(50 * chartScale)));
    const chartW = Math.min(118, Math.round(chartH * 2.38), contentW - 10);
    drawAbsorptionCurveInPdf(
      doc,
      marginL + (contentW - chartW) / 2,
      y,
      chartW,
      chartH,
      calc.infiltracion.promedioMinutos,
      pdfFont
    );
    y += chartH + 5;
  }

  // ================= DREN / POZO ABSORBENTE =================
  if (calc.sections.infiltracionFinal !== null) {
    const infHeading =
      project.tipoInfiltracion === 'dren'
        ? 'DREN ABSORBENTE'
        : project.tipoInfiltracion === 'pozo'
        ? 'POZO ABSORBENTE'
        : 'DREN Y POZO ABSORBENTE';
    const infSecScale = calcFitScale(78, 0.78);
    addSectionHeading(calc.sections.infiltracionFinal, infHeading, 26);
    addParagraph('Tendrán las dimensiones indicadas en los planos según el dimensionamiento a continuación:', 4.2 * Math.max(0.92, infSecScale), 2.5);

    const infTableW = 106;
    if (project.tipoInfiltracion === 'dren' || project.tipoInfiltracion === 'ambos') {
      const drenScale = Math.min(infSecScale, calcFitScale(58, 0.78));
      autoTable(doc, {
        startY: y,
        tableWidth: infTableW,
        margin: centerTableMargins(infTableW),
        rowPageBreak: 'avoid',
        theme: 'grid',
        styles: {
          ...tableBaseStyles,
          fontSize: scaledFont(8.2, drenScale, 7.2),
          cellPadding: scaledPad(1.2, 2.0, drenScale),
          halign: 'left',
        },
        headStyles,
        head: [[{ content: 'DREN ABSORBENTE', colSpan: 2, styles: { halign: 'center' } }]],
        body: [
          ['VOLUMEN AGUAS SERVIDAS', { content: `${fmtInt(calc.dren.volumenAguasServidas)} LT`, styles: { halign: 'center' as const } }],
          ['TASA DE INFILTRACIÓN', { content: `${calc.dren.tasaInfiltracion} LT/M2/DIA`, styles: { halign: 'center' as const } }],
          [
            { content: 'SUP. ABSORCIÓN NECESARIA', styles: { fontStyle: 'bold' as const } },
            { content: `${calc.dren.supNecesariaRedondeada} M2`, styles: { halign: 'center' as const, fontStyle: 'bold' as const } },
          ],
          [
            { content: 'SUP. ABSORCIÓN PROYECTADA', styles: { fontStyle: 'bold' as const } },
            { content: `${fmtNum(calc.dren.supProyectada, 1)} M2`, styles: { halign: 'center' as const, fontStyle: 'bold' as const } },
          ],
          ['PROFUNDIDAD ÚTIL DREN', { content: `${fmtNum(project.profundidadUtilDren, 2)} M`, styles: { halign: 'center' as const } }],
          ['LARGO CADA DREN', { content: `${fmtNum(project.largoCadaDren, 1)} M`, styles: { halign: 'center' as const } }],
          ['SUP. FILTRANTE CADA DREN (2 CARAS)', { content: `${fmtNum(calc.dren.supPorDren, 2)} M2`, styles: { halign: 'center' as const } }],
          [
            { content: 'NUMERO DE DRENES', styles: { fontStyle: 'bold' as const } },
            { content: String(project.numeroDrenes), styles: { halign: 'center' as const, fontStyle: 'bold' as const } },
          ],
        ],
      });
      y = (doc.lastAutoTable?.finalY ?? y + 40) + 4.5;
      addParagraph(
        `Por lo cual se construirán ${project.numeroDrenes} dren(es) absorbente(s) con las características antes señaladas.`,
        4.2,
        3.5
      );
    }

    if (project.tipoInfiltracion === 'pozo' || project.tipoInfiltracion === 'ambos') {
      const pozoScale = Math.min(infSecScale, calcFitScale(54, 0.78));
      autoTable(doc, {
        startY: y,
        tableWidth: infTableW,
        margin: centerTableMargins(infTableW),
        rowPageBreak: 'avoid',
        theme: 'grid',
        styles: {
          ...tableBaseStyles,
          fontSize: scaledFont(8.2, pozoScale, 7.2),
          cellPadding: scaledPad(1.2, 2.0, pozoScale),
          halign: 'left',
        },
        headStyles,
        head: [[{ content: 'POZO ABSORBENTE', colSpan: 2, styles: { halign: 'center' } }]],
        body: [
          ['VOLUMEN AGUAS SERVIDAS', { content: `${fmtInt(calc.pozo.volumenAguasServidas)} LT`, styles: { halign: 'center' as const } }],
          ['TASA DE INFILTRACIÓN', { content: `${calc.pozo.tasaInfiltracion} LT/M2/DIA`, styles: { halign: 'center' as const } }],
          [
            { content: 'SUP. ABSORCIÓN NECESARIA', styles: { fontStyle: 'bold' as const } },
            { content: `${calc.pozo.supNecesariaRedondeada} M2`, styles: { halign: 'center' as const, fontStyle: 'bold' as const } },
          ],
          ['DIÁMETRO ÚTIL POZO', { content: `${fmtNum(project.diametroUtilPozo, 2)} M`, styles: { halign: 'center' as const } }],
          ['PROF. ÚTIL MÍNIMA', { content: `${fmtNum(calc.pozo.profundidadUtilMin, 2)} M`, styles: { halign: 'center' as const } }],
          ['PROF. PROYECTADA POZO', { content: `${fmtNum(project.profundidadProyectadaPozo, 2)} M`, styles: { halign: 'center' as const } }],
          [
            { content: 'SUP. ABSORCIÓN PROYECTADA', styles: { fontStyle: 'bold' as const } },
            { content: `${fmtNum(calc.pozo.supProyectada, 2)} M2`, styles: { halign: 'center' as const, fontStyle: 'bold' as const } },
          ],
        ],
      });
      y = (doc.lastAutoTable?.finalY ?? y + 40) + 5;
    }
  }

  // ================= CONCLUSIONES =================
  addSectionHeading(calc.sections.conclusiones, 'CONCLUSIONES', 26);
  addParagraph(
    project.conclusionesExtra.trim() ||
      'La red propuesta cumple con los requerimientos establecidos en el RIDAA y con los criterios técnicos considerados en la presente memoria de cálculo.'
  );

  // ================= NOTAS =================
  addSectionHeading(calc.sections.notas, 'NOTAS', 32);
  const activeNotas = project.notas.filter((n) => n.trim());
  activeNotas.forEach((nota, i) => {
    addParagraph(`${i + 1}.   ${nota.trim()}`, 4.2, 1.5);
  });
  // ================= FIRMAS + QR =================
  const willRenderQr =
    project.incluirQR &&
    Boolean(project.proyectista || project.proyectistaEmail || project.proyectistaTelefono);
  const sigScale = calcFitScale(willRenderQr ? 68 : 28, 0.78);
  y += Math.round(12 * sigScale);
  const leftCenterX = marginL + contentW * 0.25;
  const rightCenterX = marginL + contentW * 0.75;

  const drawFittedSignature = async (dataUrl: string | null, centerX: number) => {
    if (dataUrl) {
      try {
        let dims = await getDataUrlDimensions(dataUrl);
        if (!dims) {
          const props = doc.getImageProperties(dataUrl);
          if (props && props.width > 0 && props.height > 0) {
            dims = { width: props.width, height: props.height };
          }
        }
        const fit = fitSizeContain(dims?.width ?? 48, dims?.height ?? 16, 48, 16, 'bottom');
        doc.addImage(
          dataUrl,
          centerX - fit.width / 2,
          y - fit.height,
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
    doc.setDrawColor(100, 100, 100);
    doc.setLineWidth(0.25);
    doc.line(centerX - 28, y, centerX + 28, y);
  };

  await drawFittedSignature(project.firmaImageDataUrl, leftCenterX);
  await drawFittedSignature(project.firmaPropietarioImageDataUrl, rightCenterX);

  y += 4.5;
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(9.2);
  doc.text((project.proyectista || 'NOMBRE PROYECTISTA').toUpperCase(), leftCenterX, y, {
    align: 'center',
  });
  doc.text((project.propietario || 'NOMBRE PROPIETARIO').toUpperCase(), rightCenterX, y, {
    align: 'center',
  });
  y += 4;
  doc.text((project.proyectistaTitulo || 'PROYECTISTA').toUpperCase(), leftCenterX, y, {
    align: 'center',
  });
  doc.text('PROPIETARIO', rightCenterX, y, { align: 'center' });

  // QR Code Datos de contacto (adaptive size if fitting at bottom of final page)
  if (willRenderQr) {
    try {
      const qrDataUrl = await QRCode.toDataURL(buildVCard(project), {
        margin: 1,
        width: 240,
        errorCorrectionLevel: 'M',
      });
      y += sigScale < 0.9 ? 8 : 12;
      const qrSize = sigScale < 0.9 ? 22 : 26;
      const qrX = pageW - marginR - qrSize;
      doc.setFont(pdfFont, 'italic');
      doc.setFontSize(8.2);
      doc.text('Datos de contacto', qrX + qrSize / 2, y, { align: 'center' });
      doc.addImage(qrDataUrl, 'PNG', qrX, y + 1.5, qrSize, qrSize);
    } catch {
      // skip QR if encoding fails
    }
  }

  // Stamp header & footer on EVERY page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawHeaderAndFooter(doc, project, p, totalPages, pdfFont);
  }

  return doc;
}

export async function generateMemoriaPdfBlob(project: ProjectData): Promise<Blob> {
  const doc = await buildMemoriaPdfDoc(project);
  return doc.output('blob');
}

export async function generateMemoriaPdf(
  project: ProjectData,
  customFileName?: string
): Promise<void> {
  const doc = await buildMemoriaPdfDoc(project);
  const fileSafe = (project.identificacionLote || project.propietario || 'proyecto')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .toUpperCase();
  doc.save(customFileName || `MEMORIA_ALCANTARILLADO_${fileSafe}.pdf`);
}
