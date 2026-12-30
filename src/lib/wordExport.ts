import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlign,
  VerticalMergeType,
  WidthType,
} from 'docx';
import QRCode from 'qrcode';
import {
  buildPuntoConexionTexto,
  calculateProject,
  fmtInt,
  fmtNum,
  type CamaraCalcResult,
} from './calculations';
import {
  CAMARAS_NCH2702,
  TABLA_ABSORCION,
  TABLA_TUBERIAS_PRINCIPALES,
  TABLA_TUBERIAS_SECUNDARIAS,
} from './normativa';
import { getDocFontSpec } from './docFonts';
import { fitSizeContain, getDataUrlDimensions } from './imageFit';
import type { CamaraCortadoraJabon, CamaraDesgrasadora, ProjectData } from './types';

let FONT = 'Arial';

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '000000',
};

const ALL_GRID_BORDERS = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
  insideHorizontal: THIN_BORDER,
  insideVertical: THIN_BORDER,
};

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
};

const NO_TABLE_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

const CELL_MARGINS = {
  top: 38,
  bottom: 38,
  left: 72,
  right: 72,
};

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

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function normalizeImageToPngBytes(dataUrl: string): Promise<Uint8Array | null> {
  if (!dataUrl) return null;
  if (dataUrl.startsWith('data:image/png;base64,')) {
    try {
      return dataUrlToUint8Array(dataUrl);
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 240;
        canvas.height = img.naturalHeight || 240;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve(dataUrlToUint8Array(canvas.toDataURL('image/png')));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

function renderRedLogoPng(logoText: string): Uint8Array {
  const size = 240;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#282828';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, size - 5, size - 5);

  const pad = 14;
  ctx.fillStyle = '#C81014';
  ctx.fillRect(pad, pad, size - pad * 2, size - pad * 2);

  const display = (logoText || 'M|A|S|').trim().slice(0, 7);
  const fontSize = display.length <= 4 ? 64 : display.length <= 6 ? 52 : 42;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold ${fontSize}px ${FONT}, Arial, Helvetica, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(display, size / 2, size / 2 + 2);

  return dataUrlToUint8Array(canvas.toDataURL('image/png'));
}

function renderAbsorptionCurvePng(measuredMinutes: number): Uint8Array {
  const w = 1000;
  const h = 500;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array();

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#999999';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  ctx.fillStyle = '#000000';
  ctx.font = 'bold 24px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CURVA PRUEBA DE ABSORCIÓN (L/m²/día vs. minutos)', w / 2, 42);

  const plotX = 95;
  const plotY = 68;
  const plotW = w - 135;
  const plotH = h - 140;
  const maxMin = 60;
  const maxRate = 220;
  const xPos = (m: number) => plotX + (m / maxMin) * plotW;
  const yPos = (r: number) => plotY + plotH - (r / maxRate) * plotH;

  // Grid lines & labels
  ctx.strokeStyle = '#E0E0E0';
  ctx.lineWidth = 1.5;
  ctx.font = '18px Arial, Helvetica, sans-serif';
  ctx.fillStyle = '#505050';

  for (let r = 0; r <= maxRate; r += 40) {
    const yy = yPos(r);
    ctx.beginPath();
    ctx.moveTo(plotX, yy);
    ctx.lineTo(plotX + plotW, yy);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(r), plotX - 12, yy);
  }

  for (let m = 0; m <= maxMin; m += 10) {
    const xx = xPos(m);
    ctx.beginPath();
    ctx.moveTo(xx, plotY);
    ctx.lineTo(xx, plotY + plotH);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(String(m), xx, plotY + plotH + 10);
  }

  // Axes
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(plotX, plotY);
  ctx.lineTo(plotX, plotY + plotH);
  ctx.lineTo(plotX + plotW, plotY + plotH);
  ctx.stroke();

  // Pozo curve (solid black)
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([]);
  ctx.beginPath();
  TABLA_ABSORCION.forEach((pt, idx) => {
    const xx = xPos(pt.minutos);
    const yy = yPos(pt.pozo);
    if (idx === 0) ctx.moveTo(xx, yy);
    else ctx.lineTo(xx, yy);
  });
  ctx.stroke();

  // Dren curve (dashed red)
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  let started = false;
  for (const pt of TABLA_ABSORCION) {
    if (pt.dren === null) continue;
    const xx = xPos(pt.minutos);
    const yy = yPos(pt.dren);
    if (!started) {
      ctx.moveTo(xx, yy);
      started = true;
    } else {
      ctx.lineTo(xx, yy);
    }
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Highlight measured minutes
  const cm = Math.max(1, Math.min(60, measuredMinutes));
  ctx.strokeStyle = '#646464';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(xPos(cm), plotY);
  ctx.lineTo(xPos(cm), plotY + plotH);
  ctx.stroke();
  ctx.setLineDash([]);

  // Legend
  const legX = plotX + plotW - 310;
  ctx.font = '19px Arial, Helvetica, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000000';

  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(legX, plotY + 26);
  ctx.lineTo(legX + 42, plotY + 26);
  ctx.stroke();
  ctx.fillText('Pozo absorbente', legX + 54, plotY + 26);

  ctx.strokeStyle = '#B91C1C';
  ctx.setLineDash([10, 6]);
  ctx.beginPath();
  ctx.moveTo(legX, plotY + 58);
  ctx.lineTo(legX + 42, plotY + 58);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillText('Dren / cañería filtrante', legX + 54, plotY + 58);

  // X-axis title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = 'bold 19px Arial, Helvetica, sans-serif';
  ctx.fillText('Tiempo (min)', plotX + plotW / 2, plotY + plotH + 40);

  return dataUrlToUint8Array(canvas.toDataURL('image/png'));
}

interface CellOpts {
  bold?: boolean;
  italic?: boolean;
  size?: number; // half-points (e.g. 17 = 8.5pt)
  align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  colSpan?: number;
  vMerge?: (typeof VerticalMergeType)[keyof typeof VerticalMergeType];
  fill?: string;
  width?: number;
  keepNext?: boolean;
}

function makeCell(text: string, opts: CellOpts = {}): TableCell {
  const lines = text.split('\n');
  const size = opts.size ?? 17;
  const paragraphs = lines.map(
    (line) =>
      new Paragraph({
        alignment: opts.align ?? AlignmentType.CENTER,
        spacing: { before: 0, after: 0, line: 220 },
        keepNext: opts.keepNext,
        children: [
          new TextRun({
            text: line,
            font: FONT,
            size,
            bold: opts.bold,
            italics: opts.italic,
            color: '000000',
          }),
        ],
      })
  );

  return new TableCell({
    verticalAlign: VerticalAlign.CENTER,
    columnSpan: opts.colSpan,
    verticalMerge: opts.vMerge,
    width: opts.width ? { size: opts.width, type: WidthType.DXA } : undefined,
    shading: opts.fill
      ? { type: ShadingType.CLEAR, color: 'auto', fill: opts.fill }
      : undefined,
    margins: CELL_MARGINS,
    children: paragraphs,
  });
}

function makeSectionHeading(num: number, title: string): Paragraph {
  return new Paragraph({
    spacing: { before: 220, after: 100 },
    keepNext: true,
    children: [
      new TextRun({
        text: `${num}.   ${title.toUpperCase()}`,
        font: FONT,
        size: 20, // 10pt
        bold: true,
        color: '000000',
      }),
    ],
  });
}

function makeSubHeading(title: string): Paragraph {
  return new Paragraph({
    spacing: { before: 140, after: 80 },
    keepNext: true,
    children: [
      new TextRun({
        text: title,
        font: FONT,
        size: 19, // 9.5pt
        bold: true,
        color: '000000',
      }),
    ],
  });
}

function makeBodyParagraph(
  text: string,
  opts?: {
    after?: number;
    leftIndent?: number;
    bold?: boolean;
    italic?: boolean;
    size?: number;
    keepNext?: boolean;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
  }
): Paragraph {
  return new Paragraph({
    alignment: opts?.align ?? AlignmentType.JUSTIFIED,
    spacing: { before: 0, after: opts?.after ?? 110, line: 250 },
    indent: opts?.leftIndent ? { left: opts.leftIndent } : undefined,
    keepNext: opts?.keepNext,
    children: [
      new TextRun({
        text,
        font: FONT,
        size: opts?.size ?? 19, // 9.5pt
        bold: opts?.bold,
        italics: opts?.italic,
        color: '000000',
      }),
    ],
  });
}

function buildCamaraUnifiedTable(
  title: string,
  cam: CamaraDesgrasadora | CamaraCortadoraJabon,
  r: CamaraCalcResult
): Table {
  const diasRed = Math.max(1, Math.floor(r.frecuenciaDias));
  const factorVol = fmtNum(cam.minutosRetencion / 1000, 2);
  const cols = [1135, 1077, 1135, 1531, 2042]; // total = 6920 dxa (~122mm)
  const totalW = 6920;

  const rows: TableRow[] = [
    // Title row
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: [
        makeCell(title, {
          colSpan: 5,
          bold: true,
          size: 18,
          width: totalW,
          keepNext: true,
        }),
      ],
    }),
    // Subheader row + vertical blank right cell start
    new TableRow({
      cantSplit: true,
      children: [
        makeCell('Artefacto', { bold: true, size: 16, width: cols[0], keepNext: true }),
        makeCell('cant', { bold: true, size: 16, width: cols[1], keepNext: true }),
        makeCell('Gasto c/u', { bold: true, size: 16, width: cols[2], keepNext: true }),
        makeCell('Lts/min. Total', { bold: true, size: 16, width: cols[3], keepNext: true }),
        makeCell('', { vMerge: VerticalMergeType.RESTART, size: 16, width: cols[4], keepNext: true }),
      ],
    }),
    // Artefactos rows
    ...cam.artefactos.map(
      (a) =>
        new TableRow({
          cantSplit: true,
          children: [
            makeCell(a.sigla, { size: 16, width: cols[0], keepNext: true }),
            makeCell(String(a.cantidad), { size: 16, width: cols[1], keepNext: true }),
            makeCell(String(a.gastoUnitario), { size: 16, width: cols[2], keepNext: true }),
            makeCell(String(a.cantidad * a.gastoUnitario), { size: 16, width: cols[3], keepNext: true }),
            makeCell('', { vMerge: VerticalMergeType.CONTINUE, size: 16, width: cols[4], keepNext: true }),
          ],
        })
    ),
    // CAUDAL (Q)
    new TableRow({
      cantSplit: true,
      children: [
        makeCell('CAUDAL (Q)', {
          colSpan: 3,
          bold: true,
          size: 16,
          width: cols[0] + cols[1] + cols[2],
          keepNext: true,
        }),
        makeCell(`${r.caudalQ} lt/min`, { size: 16, width: cols[3], keepNext: true }),
        makeCell('', { vMerge: VerticalMergeType.CONTINUE, size: 16, width: cols[4], keepNext: true }),
      ],
    }),
    // QMC
    new TableRow({
      cantSplit: true,
      children: [
        makeCell('Capacidad Máxima Retención (QMC)', {
          colSpan: 3,
          bold: true,
          size: 16,
          width: cols[0] + cols[1] + cols[2],
          keepNext: true,
        }),
        makeCell(`${fmtNum(r.cmr, 1)} kg`, { size: 16, width: cols[3], keepNext: true }),
        makeCell(`(Q*${fmtNum(cam.crm, 1)})`, { size: 16, width: cols[4], keepNext: true }),
      ],
    }),
    // Grasas removidas al día (R) - row 1
    new TableRow({
      cantSplit: true,
      children: [
        makeCell('Grasas removidas al día (R)', {
          colSpan: 3,
          vMerge: VerticalMergeType.RESTART,
          bold: true,
          size: 16,
          width: cols[0] + cols[1] + cols[2],
          keepNext: true,
        }),
        makeCell(`${fmtNum(r.r, 1)} kg/dia`, {
          vMerge: VerticalMergeType.RESTART,
          size: 16,
          width: cols[3],
          keepNext: true,
        }),
        makeCell('0,00006*C*Q*J', { size: 16, width: cols[4], keepNext: true }),
      ],
    }),
    // Grasas removidas al día (R) - row 2
    new TableRow({
      cantSplit: true,
      children: [
        makeCell('', {
          colSpan: 3,
          vMerge: VerticalMergeType.CONTINUE,
          width: cols[0] + cols[1] + cols[2],
          keepNext: true,
        }),
        makeCell('', { vMerge: VerticalMergeType.CONTINUE, width: cols[3], keepNext: true }),
        makeCell(`J=${cam.duracionJornada} hr y C=${cam.concentracionGrasas} mg/lt`, {
          size: 14,
          width: cols[4],
          keepNext: true,
        }),
      ],
    }),
    // Frecuencia de Limpieza (F) - row 1
    new TableRow({
      cantSplit: true,
      children: [
        makeCell('Frecuencia de Limpieza (F)', {
          colSpan: 3,
          vMerge: VerticalMergeType.RESTART,
          bold: true,
          size: 16,
          width: cols[0] + cols[1] + cols[2],
          keepNext: true,
        }),
        makeCell(`${fmtNum(r.frecuenciaDias, 1)} dias`, { size: 16, width: cols[3], keepNext: true }),
        makeCell('QMC/R', { size: 16, width: cols[4], keepNext: true }),
      ],
    }),
    // Frecuencia de Limpieza (F) - row 2
    new TableRow({
      cantSplit: true,
      children: [
        makeCell('', {
          colSpan: 3,
          vMerge: VerticalMergeType.CONTINUE,
          width: cols[0] + cols[1] + cols[2],
          keepNext: true,
        }),
        makeCell(`FRECUENCIA DE LIMPIEZA CADA ${diasRed} DIAS`, {
          colSpan: 2,
          bold: true,
          size: 14,
          width: cols[3] + cols[4],
          keepNext: true,
        }),
      ],
    }),
    // Volumen (V m3)
    new TableRow({
      cantSplit: true,
      children: [
        makeCell('Volumen (V m3)', {
          colSpan: 3,
          bold: true,
          size: 16,
          width: cols[0] + cols[1] + cols[2],
          keepNext: true,
        }),
        makeCell(`${fmtNum(r.volumenRequeridoM3, 2)} m3`, {
          bold: true,
          size: 16,
          width: cols[3],
          keepNext: true,
        }),
        makeCell(`Q*${factorVol}`, { size: 16, width: cols[4], keepNext: true }),
      ],
    }),
    // DIMENSIONES
    new TableRow({
      cantSplit: true,
      children: [
        makeCell('DIMENSIONES', {
          colSpan: 5,
          bold: true,
          size: 16,
          width: totalW,
          keepNext: true,
        }),
      ],
    }),
    // Dimensiones headers (clean white cells)
    new TableRow({
      cantSplit: true,
      children: [
        makeCell('Volumen', { bold: true, size: 16, width: cols[0], keepNext: true }),
        makeCell('Ancho', { size: 16, width: cols[1], keepNext: true }),
        makeCell('Largo', { size: 16, width: cols[2], keepNext: true }),
        makeCell('Prof. Liquido', { size: 16, width: cols[3], keepNext: true }),
        makeCell('Prof. Min. Cámara\n(Prof. Liq. *1,2)', {
          size: 14,
          width: cols[4],
          keepNext: true,
        }),
      ],
    }),
    // Dimensiones values
    new TableRow({
      cantSplit: true,
      children: [
        makeCell(`${fmtNum(r.volumenProyectadoM3, 2)} m3`, {
          bold: true,
          size: 16,
          width: cols[0],
        }),
        makeCell(`${fmtNum(cam.ancho, 2)} m`, { size: 16, width: cols[1] }),
        makeCell(`${fmtNum(cam.largo, 2)} m`, { size: 16, width: cols[2] }),
        makeCell(`${fmtNum(cam.profLiquido, 2)} m`, { size: 16, width: cols[3] }),
        makeCell(`${fmtNum(r.profMinimaM, 2)} m`, { size: 16, width: cols[4] }),
      ],
    }),
  ];

  return new Table({
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    width: { size: totalW, type: WidthType.DXA },
    columnWidths: cols,
    borders: ALL_GRID_BORDERS,
    rows,
  });
}

export async function generateMemoriaWord(project: ProjectData): Promise<void> {
  const fontSpec = getDocFontSpec(project.tipografia);
  FONT = fontSpec.wordFont;
  const calc = calculateProject(project);
  const pc = buildPuntoConexionTexto(project);
  const isPart = project.tipoSolucion === 'particular';
  const isA4 = project.formatoPapel === 'a4';

  const pageWidth = isA4 ? 11906 : 12240;
  const pageHeight = isA4 ? 16838 : 15840;
  const marginL = 1814; // ~32mm (+1 cm left binding margin)
  const marginR = 1134; // ~20mm
  const contentW = pageWidth - marginL - marginR;

  // Prepare raster assets (Logo, Signature, Absorption Curve, QR)
  const logoBytes =
    (await normalizeImageToPngBytes(project.logoImageDataUrl || '')) ??
    renderRedLogoPng(project.logoTexto);

  const firmaBytes = project.firmaImageDataUrl
    ? await normalizeImageToPngBytes(project.firmaImageDataUrl)
    : null;
  const firmaDims = project.firmaImageDataUrl
    ? await getDataUrlDimensions(project.firmaImageDataUrl)
    : null;
  const firmaFit = fitSizeContain(firmaDims?.width ?? 155, firmaDims?.height ?? 52, 155, 52, 'bottom');

  const firmaPropietarioBytes = project.firmaPropietarioImageDataUrl
    ? await normalizeImageToPngBytes(project.firmaPropietarioImageDataUrl)
    : null;
  const firmaPropietarioDims = project.firmaPropietarioImageDataUrl
    ? await getDataUrlDimensions(project.firmaPropietarioImageDataUrl)
    : null;
  const firmaPropietarioFit = fitSizeContain(
    firmaPropietarioDims?.width ?? 155,
    firmaPropietarioDims?.height ?? 52,
    155,
    52,
    'bottom'
  );

  let qrBytes: Uint8Array | null = null;
  if (project.incluirQR && (project.proyectista || project.proyectistaEmail || project.proyectistaTelefono)) {
    try {
      const qrDataUrl = await QRCode.toDataURL(buildVCard(project), {
        margin: 1,
        width: 240,
        errorCorrectionLevel: 'M',
      });
      qrBytes = dataUrlToUint8Array(qrDataUrl);
    } catch {
      qrBytes = null;
    }
  }

  // Header right lines
  const lineaDir = [project.identificacionLote, project.direccion, project.sector]
    .filter((s) => s && s.trim())
    .join(', ')
    .toUpperCase();

  const headerRightParagraphs: Paragraph[] = [];
  if (project.codigoProyecto.trim()) {
    headerRightParagraphs.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 0, after: 20 },
        children: [
          new TextRun({
            text: project.codigoProyecto.trim(),
            font: FONT,
            size: 15,
            color: '000000',
          }),
        ],
      })
    );
  }
  headerRightParagraphs.push(
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { before: 0, after: 20 },
      children: [
        new TextRun({
          text: isPart
            ? 'PROYECTO DE ALCANTARILLADO PARTICULAR'
            : 'PROYECTO DE ALCANTARILLADO DOMICILIARIO',
          font: FONT,
          size: 17,
          bold: true,
          color: '000000',
        }),
      ],
    })
  );
  if (lineaDir) {
    headerRightParagraphs.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 0, after: 20 },
        children: [
          new TextRun({
            text: lineaDir,
            font: FONT,
            size: 15,
            color: '000000',
          }),
        ],
      })
    );
  }
  if (project.comuna.trim()) {
    headerRightParagraphs.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text: `COMUNA DE ${project.comuna.trim().toUpperCase()}`,
            font: FONT,
            size: 15,
            color: '000000',
          }),
        ],
      })
    );
  }

  const headerTable = new Table({
    width: { size: contentW, type: WidthType.DXA },
    columnWidths: [1400, contentW - 1400],
    layout: TableLayoutType.FIXED,
    borders: NO_TABLE_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 1400, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            children: [
              new Paragraph({
                spacing: { before: 0, after: 0 },
                children:
                  logoBytes.length > 0
                    ? [
                        new ImageRun({
                          type: 'png',
                          data: logoBytes,
                          transformation: { width: 58, height: 58 },
                        }),
                      ]
                    : [],
              }),
            ],
          }),
          new TableCell({
            width: { size: contentW - 1400, type: WidthType.DXA },
            verticalAlign: VerticalAlign.TOP,
            children: headerRightParagraphs,
          }),
        ],
      }),
    ],
  });

  // Footer
  const email = (project.proyectistaEmail || '').trim();
  const tel = (project.proyectistaTelefono || '').trim();
  const footerContactRuns: TextRun[] = [];
  if (email) {
    footerContactRuns.push(
      new TextRun({
        text: email,
        font: FONT,
        size: 17,
        color: '0000EE',
        underline: { type: UnderlineType.SINGLE, color: '0000EE' },
      })
    );
  }
  if (email && tel) {
    footerContactRuns.push(
      new TextRun({
        text: ' - ',
        font: FONT,
        size: 17,
        color: '000000',
      })
    );
  }
  if (tel) {
    footerContactRuns.push(
      new TextRun({
        text: tel,
        font: FONT,
        size: 17,
        color: '000000',
      })
    );
  }

  const docChildren: Array<Paragraph | Table> = [];

  // ================= MAIN TITLE =================
  docChildren.push(
    new Paragraph({
      spacing: { before: 60, after: 180 },
      children: [
        new TextRun({
          text: isPart
            ? 'MEMORIA DE CÁLCULO - SISTEMA DE ALCANTARILLADO PARTICULAR'
            : 'MEMORIA DE CÁLCULO - SISTEMA DE ALCANTARILLADO DOMICILIARIO',
          font: FONT,
          size: 23, // 11.5pt
          bold: true,
          underline: { type: UnderlineType.SINGLE, color: '000000' },
          color: '000000',
        }),
      ],
    })
  );

  // Right-aligned metadata summary block (2-column borderless table)
  const metaLines: Paragraph[] = [];
  if (project.identificacionLote.trim()) {
    metaLines.push(
      new Paragraph({
        spacing: { before: 0, after: 40 },
        children: [
          new TextRun({
            text: project.identificacionLote.trim().toUpperCase(),
            font: FONT,
            size: 19,
            bold: true,
          }),
        ],
      })
    );
  }
  const summaryStrings = [
    project.direccion.trim().toUpperCase(),
    project.sector.trim().toUpperCase(),
    project.comuna.trim() ? `COMUNA DE ${project.comuna.trim().toUpperCase()}` : '',
    project.mesAnio.trim().toUpperCase(),
    project.proyectista.trim() ? `PROYECTISTA: ${project.proyectista.trim().toUpperCase()}` : '',
  ].filter(Boolean);

  for (const s of summaryStrings) {
    metaLines.push(
      new Paragraph({
        spacing: { before: 0, after: 25 },
        children: [new TextRun({ text: s, font: FONT, size: 18 })],
      })
    );
  }

  if (metaLines.length > 0) {
    const rightBlockW = 4650;
    docChildren.push(
      new Table({
        width: { size: contentW, type: WidthType.DXA },
        columnWidths: [contentW - rightBlockW, rightBlockW],
        layout: TableLayoutType.FIXED,
        borders: NO_TABLE_BORDERS,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: contentW - rightBlockW, type: WidthType.DXA },
                children: [new Paragraph('')],
              }),
              new TableCell({
                width: { size: rightBlockW, type: WidthType.DXA },
                children: metaLines,
              }),
            ],
          }),
        ],
      })
    );
  }

  // ================= 1. GENERALIDADES =================
  docChildren.push(makeSectionHeading(calc.sections.generalidades, 'GENERALIDADES'));
  const fullLoc = [
    project.identificacionLote ? `el ${project.identificacionLote.toLowerCase()}` : '',
    project.direccion,
    project.sector,
    project.comuna ? `comuna de ${project.comuna}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  docChildren.push(
    makeBodyParagraph(
      `El presente documento se refiere a los trabajos relacionados con las instalaciones del sistema de alcantarillado del proyecto de ${
        project.tipoInstalacionTexto || 'vivienda'
      } ubicado en ${fullLoc || 'la dirección indicada en planos'}.`
    )
  );

  // ================= 2. PUNTO DE CONEXIÓN =================
  docChildren.push(makeSectionHeading(calc.sections.puntoConexion, 'PUNTO DE CONEXIÓN'));
  docChildren.push(
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { before: 0, after: 110, line: 250 },
      children: [
        new TextRun({ text: pc.prefijo, font: FONT, size: 19 }),
        new TextRun({ text: pc.destacado, font: FONT, size: 19, bold: true }),
        new TextRun({ text: pc.sufijo, font: FONT, size: 19 }),
      ],
    })
  );

  // ================= 3. REQUERIMIENTOS DE ALCANTARILLADO =================
  docChildren.push(
    makeSectionHeading(calc.sections.requerimientos, 'REQUERIMIENTOS DE ALCANTARILLADO')
  );
  docChildren.push(
    makeBodyParagraph(
      'Los requerimientos del sistema de alcantarillado para el caso particular analizado se estimarán en función del número de artefactos, usuarios del sistema y las unidades de equivalencia hidráulica (U.E.H.) asociadas (ver planos de proyecto).'
    )
  );

  // ================= 4. BASES DE CÁLCULO =================
  docChildren.push(makeSectionHeading(calc.sections.basesCalculo, 'BASES DE CÁLCULO'));
  docChildren.push(
    makeBodyParagraph(
      'Para la red de alcantarillado de los recintos se han considerado, en el diseño de tuberías, los criterios intradomiciliarios, de acuerdo con las U.E.H. de los artefactos involucrados y las recomendaciones señaladas en el Reglamento de Instalaciones Domiciliarias de Agua Potable y Alcantarillado (RIDAA).'
    )
  );
  docChildren.push(makeSubHeading('UNIDADES DE EQUIVALENCIA HIDRÁULICA (U.E.H.)'));
  docChildren.push(
    makeBodyParagraph(
      'El diseño ha considerado el número de artefactos totales a instalar, definiendo las U.E.H. asociadas, las que reflejan el caudal de aguas servidas a ser evacuado al sistema de alcantarillado. El RIDAA entrega la siguiente tabla, donde se indican las U.E.H. y el diámetro mínimo de descarga correspondiente a cada artefacto.'
    )
  );

  // TABLA N°1 (narrow & centered matching PDF: 112mm -> 6350 twips)
  const claseNote =
    calc.clasesUsadas.length === 1
      ? `PARA EL CASO DE ESTE PROYECTO TODOS LOS ARTEFACTOS CORRESPONDEN A LA CLASE ${calc.clasesUsadas[0]}.`
      : `PARA ESTE PROYECTO SE CONSIDERAN ARTEFACTOS CLASES ${calc.clasesUsadas.join(' Y ')}.`;

  const t1Cols = [2495, 1020, 907, 1928];
  docChildren.push(
    new Table({
      alignment: AlignmentType.CENTER,
      layout: TableLayoutType.FIXED,
      width: { size: 6350, type: WidthType.DXA },
      columnWidths: t1Cols,
      borders: ALL_GRID_BORDERS,
      rows: [
        new TableRow({
          tableHeader: true,
          children: [makeCell('TABLA N°1', { colSpan: 4, italic: true, size: 17, width: 6350 })],
        }),
        new TableRow({
          tableHeader: true,
          children: [
            makeCell('Artefacto', { bold: true, size: 16, width: t1Cols[0] }),
            makeCell('Sigla', { bold: true, size: 16, width: t1Cols[1] }),
            makeCell('U.E.H.', { bold: true, size: 16, width: t1Cols[2] }),
            makeCell('Diámetro Mínimo\nDescarga (mm)', { bold: true, size: 16, width: t1Cols[3] }),
          ],
        }),
        ...calc.tabla1.map(
          (r) =>
            new TableRow({
              children: [
                makeCell(r.nombre, { size: 16, width: t1Cols[0] }),
                makeCell(r.sigla, { size: 16, width: t1Cols[1] }),
                makeCell(String(r.ueh), { size: 16, width: t1Cols[2] }),
                makeCell(String(r.dmd), { size: 16, width: t1Cols[3] }),
              ],
            })
        ),
        new TableRow({
          children: [makeCell(claseNote, { colSpan: 4, bold: true, size: 15, width: 6350 })],
        }),
      ],
    })
  );

  docChildren.push(
    makeBodyParagraph(
      'A continuación, se presenta la tabla con la U.E.H. total para las instalaciones proyectadas.',
      { after: 60 }
    )
  );

  // TABLA N°2
  docChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 40 },
      keepNext: true,
      children: [new TextRun({ text: 'TABLA N°2', font: FONT, size: 17 })],
    })
  );

  const t2FooterLabel =
    calc.clasesUsadas.length === 1
      ? `Artefactos son Clase ${calc.clasesUsadas[0]}`
      : `Artefactos Clases ${calc.clasesUsadas.join(' / ')}`;
  const t2Cols = [1800, 1440, 1200, 1680]; // 6120 dxa
  docChildren.push(
    new Table({
      alignment: AlignmentType.CENTER,
      layout: TableLayoutType.FIXED,
      width: { size: 6120, type: WidthType.DXA },
      columnWidths: t2Cols,
      borders: ALL_GRID_BORDERS,
      rows: [
        new TableRow({
          tableHeader: true,
          children: [makeCell('CUADRO DE U.E.H', { colSpan: 4, bold: true, size: 19, width: 6120 })],
        }),
        new TableRow({
          tableHeader: true,
          children: [
            makeCell('ARTEFACTO', { bold: true, width: t2Cols[0] }),
            makeCell('U.E.H.\nARTEFACTO', { bold: true, width: t2Cols[1] }),
            makeCell('CANT', { bold: true, width: t2Cols[2] }),
            makeCell('TOTAL U.E.H.', { bold: true, width: t2Cols[3] }),
          ],
        }),
        ...(calc.tabla2.length > 0
          ? calc.tabla2.map(
              (r) =>
                new TableRow({
                  children: [
                    makeCell(r.siglaTabla2, { width: t2Cols[0] }),
                    makeCell(String(r.uehUnitario), { width: t2Cols[1] }),
                    makeCell(String(r.cantidad), { bold: true, width: t2Cols[2] }),
                    makeCell(String(r.totalUeh), { width: t2Cols[3] }),
                  ],
                })
            )
          : [
              new TableRow({
                children: [
                  makeCell('Sin artefactos registrados', {
                    colSpan: 4,
                    italic: true,
                    width: 6120,
                  }),
                ],
              }),
            ]),
        new TableRow({
          children: [
            makeCell('TOTALES', { bold: true, width: t2Cols[0] }),
            makeCell('', { width: t2Cols[1] }),
            makeCell(String(calc.totalArtefactos), { bold: true, width: t2Cols[2] }),
            makeCell(String(calc.totalUEH), {
              bold: true,
              size: 19,
              vMerge: VerticalMergeType.RESTART,
              width: t2Cols[3],
            }),
          ],
        }),
        new TableRow({
          children: [
            makeCell(t2FooterLabel, {
              colSpan: 3,
              bold: true,
              size: 16,
              width: t2Cols[0] + t2Cols[1] + t2Cols[2],
            }),
            makeCell('', { vMerge: VerticalMergeType.CONTINUE, width: t2Cols[3] }),
          ],
        }),
      ],
    })
  );

  // TUBERÍAS + TABLA N°3
  docChildren.push(makeSubHeading('TUBERÍAS'));
  docChildren.push(
    makeBodyParagraph(
      'Los diámetros de las cañerías horizontales y verticales, así como las pendientes de las primeras, se han determinado de acuerdo con el RIDAA. Las pendientes consideradas corresponden a valores entre 3% y 15% para el caso de tuberías horizontales. Los diámetros, pendientes y niveles aparecen en los planos del proyecto.'
    )
  );
  docChildren.push(
    makeBodyParagraph(
      'El ángulo suplementario que forman los ejes de los ramales será el más pequeño posible y en ningún caso mayor de 120°, salvo caída. En el caso de los artefactos con pendientes menores a 3%, esto se justifica técnicamente a partir de la siguiente tabla que entrega el RIDAA, donde se indica el número de U.E.H. posibles de descargar por una tubería de diámetro y pendiente fijos.'
    )
  );

  const show4 = project.incluirTabla3CuatroPorCiento;
  const colsT3 = show4 ? 5 : 4;
  const t3Cols = show4 ? [2268, 1077, 1077, 1077, 1077] : [2496, 1134, 1133, 1133];
  const t3TotalW = t3Cols.reduce((a, b) => a + b, 0);

  docChildren.push(
    new Table({
      alignment: AlignmentType.CENTER,
      layout: TableLayoutType.FIXED,
      width: { size: t3TotalW, type: WidthType.DXA },
      columnWidths: t3Cols,
      borders: ALL_GRID_BORDERS,
      rows: [
        new TableRow({
          tableHeader: true,
          children: [makeCell('TABLA N°3', { colSpan: colsT3, italic: true, size: 16, width: t3TotalW })],
        }),
        new TableRow({
          tableHeader: true,
          children: [
            makeCell('CAPACIDAD DE TUBERÍAS HORIZONTALES', {
              colSpan: colsT3,
              bold: true,
              size: 16,
              width: t3TotalW,
            }),
          ],
        }),
        new TableRow({
          tableHeader: true,
          children: [
            makeCell('Diámetro de la\ntubería [mm]', {
              bold: true,
              size: 15,
              vMerge: VerticalMergeType.RESTART,
              width: t3Cols[0],
            }),
            makeCell('Máximo unidades equivalencia\nhidráulica instalada', {
              bold: true,
              size: 15,
              colSpan: colsT3 - 1,
              width: t3TotalW - t3Cols[0],
            }),
          ],
        }),
        new TableRow({
          tableHeader: true,
          children: [
            makeCell('', { vMerge: VerticalMergeType.CONTINUE, width: t3Cols[0] }),
            makeCell('i = 1%', { bold: true, size: 15, width: t3Cols[1] }),
            makeCell('i = 2%', { bold: true, size: 15, width: t3Cols[2] }),
            makeCell('i = 3%', { bold: true, size: 15, width: t3Cols[3] }),
            ...(show4 ? [makeCell('i = 4%', { bold: true, size: 15, width: t3Cols[4] })] : []),
          ],
        }),
        new TableRow({
          children: [
            makeCell('TUBERÍAS PRINCIPALES', {
              colSpan: colsT3,
              bold: true,
              size: 15,
              width: t3TotalW,
            }),
          ],
        }),
        ...TABLA_TUBERIAS_PRINCIPALES.map(
          (r) =>
            new TableRow({
              children: [
                makeCell(String(r.d), { size: 15, width: t3Cols[0] }),
                makeCell(String(r.i1), { size: 15, width: t3Cols[1] }),
                makeCell(String(r.i2), { size: 15, width: t3Cols[2] }),
                makeCell(String(r.i3), { size: 15, width: t3Cols[3] }),
                ...(show4 ? [makeCell(String(r.i4), { size: 15, width: t3Cols[4] })] : []),
              ],
            })
        ),
        new TableRow({
          children: [
            makeCell('TUBERÍAS SECUNDARIAS', {
              colSpan: colsT3,
              bold: true,
              size: 15,
              width: t3TotalW,
            }),
          ],
        }),
        ...TABLA_TUBERIAS_SECUNDARIAS.map(
          (r) =>
            new TableRow({
              children: [
                makeCell(String(r.d), { size: 15, width: t3Cols[0] }),
                makeCell(String(r.i1), { size: 15, width: t3Cols[1] }),
                makeCell(String(r.i2), { size: 15, width: t3Cols[2] }),
                makeCell(String(r.i3), { size: 15, width: t3Cols[3] }),
                ...(show4 ? [makeCell(String(r.i4), { size: 15, width: t3Cols[4] })] : []),
              ],
            })
        ),
      ],
    })
  );

  docChildren.push(
    makeBodyParagraph(
      'En el caso de las tuberías de descarga, estas llevarán una tapa de registro según las normas del RIDAA.',
      { after: 120 }
    )
  );

  // ================= CÁMARAS DE INSPECCIÓN =================
  if (calc.sections.camarasInspeccion !== null) {
    const nchSpec = CAMARAS_NCH2702[project.tipoCamaraInspeccion][project.profundidadMaxCamara];
    docChildren.push(makeSectionHeading(calc.sections.camarasInspeccion, 'CÁMARAS DE INSPECCIÓN'));
    docChildren.push(
      makeBodyParagraph(
        `Las cámaras serán del tipo domiciliario y su disposición se señala en los planos del proyecto. Dichas cámaras se ajustarán a lo indicado en los planos y a la norma chilena NCh2702.Of2002${
          project.camarasPrefabs ? ', pudiendo prefabricarse cumpliendo la normativa aplicable' : ''
        }. Las dimensiones interiores serán de ${nchSpec.texto} y altura variable.`
      )
    );
  }

  // ================= CÁMARAS DESGRASADORAS =================
  if (calc.sections.desgrasadoras !== null) {
    docChildren.push(makeSectionHeading(calc.sections.desgrasadoras, 'CÁMARAS DESGRASADORAS'));
    const cantText =
      project.desgrasadoras.length === 1
        ? 'UNA CÁMARA DESGRASADORA:'
        : `${project.desgrasadoras.length} CÁMARAS DESGRASADORAS:`;
    docChildren.push(
      new Paragraph({
        spacing: { before: 0, after: 80, line: 250 },
        children: [
          new TextRun({ text: 'Se contempla la instalación de ', font: FONT, size: 19 }),
          new TextRun({ text: cantText, font: FONT, size: 19, bold: true }),
        ],
      })
    );

    for (const dg of project.desgrasadoras) {
      const r = calc.desgrasadorasCalc[dg.id];
      const names = dg.artefactos.map((a) => a.nombre.toLowerCase()).join(' y ');
      docChildren.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { before: 0, after: 60, line: 240 },
          children: [
            new TextRun({
              text: `Cámara desgrasadora N.° ${dg.numero}: `,
              font: FONT,
              size: 18,
              bold: true,
            }),
            new TextRun({ text: 'Atenderá al recinto ', font: FONT, size: 18 }),
            new TextRun({ text: dg.recinto.toLowerCase(), font: FONT, size: 18, bold: true }),
            new TextRun({
              text: `; esto es, la descarga de los artefactos ${names}, con un volumen útil de ${fmtNum(
                r.volumenProyectadoM3,
                2
              )} m³ (${fmtNum(dg.ancho, 2)} × ${fmtNum(dg.largo, 2)} × ${fmtNum(dg.profLiquido, 2)} m).`,
              font: FONT,
              size: 18,
            }),
          ],
        })
      );
    }

    docChildren.push(
      makeBodyParagraph(
        'A continuación, se presenta el cálculo según el estándar técnico Esval OC-03.',
        { after: 100, keepNext: true }
      )
    );

    for (const dg of project.desgrasadoras) {
      const titleSuffix = dg.recinto.trim() ? ` - ${dg.recinto.trim().toUpperCase()}` : '';
      docChildren.push(
        buildCamaraUnifiedTable(
          `CALCULO PARA DESGRASADORA N°${dg.numero}${titleSuffix}`,
          dg,
          calc.desgrasadorasCalc[dg.id]
        )
      );
      docChildren.push(new Paragraph({ spacing: { before: 0, after: 100 } }));
    }

    const minFreq = Math.min(
      ...project.desgrasadoras.map((d) => calc.desgrasadorasCalc[d.id]?.frecuenciaDias ?? 0)
    );
    const allVolOk = project.desgrasadoras.every((d) => calc.desgrasadorasCalc[d.id]?.cumpleVolumen);

    docChildren.push(makeSubHeading('CONCLUSIONES'));
    docChildren.push(
      makeBodyParagraph(
        `1. Los volúmenes proyectados ${
          allVolOk
            ? 'son mayores o iguales que los requeridos para 30 minutos de retención, por lo cual cumplen.'
            : 'NO cumplen el mínimo requerido; revisar dimensionamiento.'
        }`,
        { after: 45, leftIndent: 240, size: 18 }
      )
    );
    docChildren.push(
      makeBodyParagraph(
        '2. Las profundidades mínimas de cámara corresponden a 1,2 veces la altura del líquido proyectado.',
        { after: 45, leftIndent: 240, size: 18 }
      )
    );
    docChildren.push(
      makeBodyParagraph(
        `3. La frecuencia de limpieza recomendada es cada ${Math.max(1, Math.floor(minFreq))} días.`,
        { after: 120, leftIndent: 240, size: 18 }
      )
    );
  }

  // ================= CÁMARA CORTADORA DE JABÓN =================
  if (calc.sections.cortadoraJabon !== null) {
    const cj = project.cortadoraJabon;
    const cjTitleSuffix = cj.recinto.trim() ? ` - ${cj.recinto.trim().toUpperCase()}` : '';
    docChildren.push(
      makeSectionHeading(calc.sections.cortadoraJabon, 'CÁMARA CORTADORA DE JABÓN')
    );
    docChildren.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { before: 0, after: 100, line: 250 },
        keepNext: true,
        children: [
          new TextRun({ text: 'Se contempla la instalación de ', font: FONT, size: 19 }),
          new TextRun({
            text: `UNA CÁMARA CORTADORA DE JABÓN CON UN VOLUMEN ÚTIL DE ${fmtNum(
              calc.cortadoraJabonCalc.volumenProyectadoM3,
              2
            )} M³`,
            font: FONT,
            size: 19,
            bold: true,
          }),
          new TextRun({
            text: ` (${fmtNum(cj.ancho, 2)} × ${fmtNum(cj.largo, 2)} × ${fmtNum(
              cj.profLiquido,
              2
            )} m); esta cámara servirá al recinto `,
            font: FONT,
            size: 19,
          }),
          new TextRun({ text: cj.recinto.toUpperCase(), font: FONT, size: 19, bold: true }),
          new TextRun({
            text: '. A continuación, se presenta el cálculo según el estándar técnico Esval OC-03.',
            font: FONT,
            size: 19,
          }),
        ],
      })
    );

    docChildren.push(
      buildCamaraUnifiedTable(
        `CALCULO PARA CORTADORA DE JABON${cjTitleSuffix}`,
        cj,
        calc.cortadoraJabonCalc
      )
    );
    docChildren.push(new Paragraph({ spacing: { before: 0, after: 80 } }));

    docChildren.push(makeSubHeading('CONCLUSIONES'));
    docChildren.push(
      makeBodyParagraph(
        `1. El volumen proyectado ${
          calc.cortadoraJabonCalc.cumpleVolumen
            ? 'es mayor o igual que el requerido para 30 minutos de retención, por lo cual cumple.'
            : 'es inferior al requerido; verificar dimensionamiento.'
        }`,
        { after: 45, leftIndent: 240, size: 18 }
      )
    );
    docChildren.push(
      makeBodyParagraph(
        `2. La profundidad mínima de cámara corresponde a 1,2 veces la altura del líquido proyectado (${fmtNum(
          calc.cortadoraJabonCalc.profMinimaM,
          2
        )} m).`,
        { after: 45, leftIndent: 240, size: 18 }
      )
    );
    docChildren.push(
      makeBodyParagraph(
        `3. La frecuencia de limpieza recomendada es cada ${Math.max(
          1,
          Math.floor(calc.cortadoraJabonCalc.frecuenciaDias)
        )} días.`,
        { after: 120, leftIndent: 240, size: 18 }
      )
    );
  }

  // ================= PLANTA DE TRATAMIENTO / FOSA SÉPTICA =================
  if (calc.sections.tratamiento !== null) {
    const isPlanta = project.tipoTratamiento === 'planta_prefabricada';
    const tituloTrat = isPlanta ? 'PLANTA DE TRATAMIENTO' : 'FOSA SÉPTICA';
    docChildren.push(makeSectionHeading(calc.sections.tratamiento, tituloTrat));
    docChildren.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { before: 0, after: 80, line: 250 },
        children: [
          new TextRun({ text: 'Se dispondrá de ', font: FONT, size: 19 }),
          new TextRun({
            text: `${
              isPlanta ? 'una PLANTA DE TRATAMIENTO COMPACTA' : 'una FOSA SÉPTICA'
            } "${project.modeloTratamiento.toUpperCase()}"`,
            font: FONT,
            size: 19,
            bold: true,
          }),
          new TextRun({
            text: `, de ${fmtInt(
              project.volumenUtilDisponibleLitros
            )} L útiles, la que deberá limpiarse ${project.frecuenciaLimpiezaTratamiento}.`,
            font: FONT,
            size: 19,
          }),
        ],
      })
    );
    docChildren.push(
      makeBodyParagraph(
        `El volumen útil ${
          calc.tratamiento.cumple
            ? 'supera el cálculo realizado en base al número de usuarios.'
            : 'NO supera el cálculo requerido; ajustar capacidad del equipo.'
        }`,
        { after: 80, keepNext: true }
      )
    );

    const tratCols = [3500, 2400];
    docChildren.push(
      new Table({
        alignment: AlignmentType.CENTER,
        layout: TableLayoutType.FIXED,
        width: { size: 5900, type: WidthType.DXA },
        columnWidths: tratCols,
        borders: ALL_GRID_BORDERS,
        rows: [
          new TableRow({
            tableHeader: true,
            children: [
              makeCell(
                `MEMORIA DE CÁLCULO ${(project.tipoInstalacionTexto || 'VIVIENDA').toUpperCase()}`,
                { colSpan: 2, bold: true, width: 5900 }
              ),
            ],
          }),
          new TableRow({
            tableHeader: true,
            children: [
              makeCell(`${tituloTrat} ${project.modeloTratamiento.toUpperCase()}`, {
                colSpan: 2,
                bold: true,
                width: 5900,
              }),
            ],
          }),
          new TableRow({
            children: [
              makeCell(`N° ${project.etiquetaUsuarios.toUpperCase()}`, {
                bold: true,
                align: AlignmentType.LEFT,
                width: tratCols[0],
              }),
              makeCell(fmtInt(project.numeroUsuarios), { bold: true, width: tratCols[1] }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('DOTACIÓN', { align: AlignmentType.LEFT, width: tratCols[0] }),
              makeCell(`${fmtInt(project.dotacion)} LT/HAB/DIA`, { width: tratCols[1] }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('CONSUMO TOTAL', { align: AlignmentType.LEFT, width: tratCols[0] }),
              makeCell(`${fmtInt(calc.tratamiento.consumoTotalLitros)} LT`, { width: tratCols[1] }),
            ],
          }),
          new TableRow({
            children: [
              makeCell(`${project.porcentajeLodos}% LODOS`, {
                align: AlignmentType.LEFT,
                width: tratCols[0],
              }),
              makeCell(`${fmtInt(calc.tratamiento.volumenLodosLitros)} LT`, { width: tratCols[1] }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('VOLUMEN UTIL NECESARIO', {
                align: AlignmentType.LEFT,
                width: tratCols[0],
              }),
              makeCell(`${fmtInt(calc.tratamiento.volumenUtilNecesarioLitros)} LT`, {
                width: tratCols[1],
              }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('VOLUMEN UTIL NECESARIO', {
                bold: true,
                align: AlignmentType.LEFT,
                width: tratCols[0],
              }),
              makeCell(`${fmtNum(calc.tratamiento.volumenUtilNecesarioM3, 2)} M3`, {
                bold: true,
                width: tratCols[1],
              }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('VOLUMEN UTIL DISPONIBLE', {
                bold: true,
                align: AlignmentType.LEFT,
                width: tratCols[0],
              }),
              makeCell(`${fmtNum(calc.tratamiento.volumenUtilDisponibleM3, 2)} M3`, {
                bold: true,
                width: tratCols[1],
              }),
            ],
          }),
        ],
      })
    );

    if (
      project.tipoTratamiento === 'planta_prefabricada' &&
      project.sistemaTratamientoDescripcion.trim()
    ) {
      docChildren.push(
        makeBodyParagraph(
          `Los detalles técnicos del funcionamiento de ${project.modeloTratamiento.toUpperCase()} y de la calidad del efluente se exponen en ficha adjunta del fabricante. ${project.sistemaTratamientoDescripcion}`,
          { after: 110 }
        )
      );
    }
  }

  // ================= CÁMARA DE CONTACTO =================
  if (calc.sections.camaraContacto !== null) {
    docChildren.push(
      makeSectionHeading(calc.sections.camaraContacto, 'CÁLCULO DE CÁMARA DE CONTACTO')
    );
    docChildren.push(
      makeBodyParagraph(
        'Para el dimensionamiento se considera la situación más desfavorable que es que el 100% de la dotación sea dirigida a la cámara de contacto.',
        { after: 80, keepNext: true }
      )
    );

    const ccCols = [3200, 1500, 1200];
    docChildren.push(
      new Table({
        alignment: AlignmentType.CENTER,
        layout: TableLayoutType.FIXED,
        width: { size: 5900, type: WidthType.DXA },
        columnWidths: ccCols,
        borders: ALL_GRID_BORDERS,
        rows: [
          new TableRow({
            tableHeader: true,
            children: [makeCell('CÁMARA DE CONTACTO', { colSpan: 3, bold: true, width: 5900 })],
          }),
          new TableRow({
            children: [
              makeCell('VOLUMEN AGUAS SERVIDAS', { align: AlignmentType.LEFT, width: ccCols[0] }),
              makeCell(fmtInt(calc.camaraContacto.volumenDiaLitros), { width: ccCols[1] }),
              makeCell('LT/DIA', { width: ccCols[2] }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('VOLUMEN AGUAS SERVIDAS', { align: AlignmentType.LEFT, width: ccCols[0] }),
              makeCell(fmtNum(calc.camaraContacto.volumenMinLitros, 2), { width: ccCols[1] }),
              makeCell('LT/MIN', { width: ccCols[2] }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('RETENCION MINIMA', {
                bold: true,
                align: AlignmentType.LEFT,
                width: ccCols[0],
              }),
              makeCell(String(calc.camaraContacto.retencionMin), { bold: true, width: ccCols[1] }),
              makeCell('MIN', { bold: true, width: ccCols[2] }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('VOLUMEN MINIMO', {
                bold: true,
                align: AlignmentType.LEFT,
                width: ccCols[0],
              }),
              makeCell(fmtNum(calc.camaraContacto.volumenMinimoLitros, 1), {
                bold: true,
                width: ccCols[1],
              }),
              makeCell('LT', { bold: true, width: ccCols[2] }),
            ],
          }),
          new TableRow({
            children: [
              makeCell('VOLUMEN PROYECTADO', { align: AlignmentType.LEFT, width: ccCols[0] }),
              makeCell(fmtInt(calc.camaraContacto.volumenProyectadoLitros), { width: ccCols[1] }),
              makeCell('LT', { width: ccCols[2] }),
            ],
          }),
        ],
      })
    );
  }

  // ================= PRUEBA DE INFILTRACIÓN =================
  if (calc.sections.pruebaInfiltracion !== null) {
    docChildren.push(
      makeSectionHeading(calc.sections.pruebaInfiltracion, 'PRUEBA DE INFILTRACIÓN')
    );
    const indiceLabel =
      project.tipoInfiltracion === 'pozo'
        ? `índice K5 de ${calc.pozo.tasaInfiltracion} L/m²/día para pozo absorbente`
        : project.tipoInfiltracion === 'dren'
        ? `índice K5 de ${calc.dren.tasaInfiltracion} L/m²/día para drenes`
        : `índice K5 de ${calc.dren.tasaInfiltracion} L/m²/día para drenes y ${calc.pozo.tasaInfiltracion} L/m²/día para pozo`;

    docChildren.push(
      makeBodyParagraph(
        `Se realizó una prueba de infiltración con ${project.calicatasMinutos.length} calicata(s) en el sector destinado a infiltración. El tiempo promedio medido fue de ${fmtNum(
          calc.infiltracion.promedioMinutos,
          project.calicatasMinutos.length > 1 ? 1 : 0
        )} minutos, lo que corresponde a un ${indiceLabel}, según la tabla de absorción anexa.`,
        { after: 80 }
      )
    );

    docChildren.push(makeBodyParagraph('MÉTODO:', { after: 30, size: 18, keepNext: true }));
    const metodo = [
      '1. Se realiza una calicata con la profundidad media estimada del sistema de infiltración. En el fondo, se excava un cuadrado de 0,30 x 0,30 x 0,30 m.',
      '2. Se llena con agua hasta una altura de 15 cm y se marca dicho nivel.',
      '3. Se espera que el terreno absorba el agua completamente.',
      '4. Se vuelve a llenar con agua hasta la altura de 15 cm.',
      '5. Se toma el tiempo de absorción en bajar 2,5 cm de la marca de los 15 cm.',
      '6. Con ese tiempo se consulta la tabla de absorción y, según la curva del gráfico de tiempo de absorción, se determina el valor correspondiente al caso analizado.',
    ];
    for (const m of metodo) {
      docChildren.push(
        makeBodyParagraph(m, { after: 25, leftIndent: 320, size: 17, keepNext: true })
      );
    }

    const curvePng = renderAbsorptionCurvePng(calc.infiltracion.promedioMinutos);
    if (curvePng.length > 0) {
      docChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 70, after: 100 },
          children: [
            new ImageRun({
              type: 'png',
              data: curvePng,
              transformation: { width: 390, height: 178 },
            }),
          ],
        })
      );
    }
  }

  // ================= DREN / POZO ABSORBENTE =================
  if (calc.sections.infiltracionFinal !== null) {
    const infHeading =
      project.tipoInfiltracion === 'dren'
        ? 'DREN ABSORBENTE'
        : project.tipoInfiltracion === 'pozo'
        ? 'POZO ABSORBENTE'
        : 'DREN Y POZO ABSORBENTE';
    docChildren.push(makeSectionHeading(calc.sections.infiltracionFinal, infHeading));
    docChildren.push(
      makeBodyParagraph(
        'Tendrán las dimensiones indicadas en los planos según el dimensionamiento a continuación:',
        { after: 80, keepNext: true }
      )
    );

    const infCols = [3700, 2200];
    if (project.tipoInfiltracion === 'dren' || project.tipoInfiltracion === 'ambos') {
      docChildren.push(
        new Table({
          alignment: AlignmentType.CENTER,
          layout: TableLayoutType.FIXED,
          width: { size: 5900, type: WidthType.DXA },
          columnWidths: infCols,
          borders: ALL_GRID_BORDERS,
          rows: [
            new TableRow({
              tableHeader: true,
              children: [makeCell('DREN ABSORBENTE', { colSpan: 2, bold: true, width: 5900 })],
            }),
            new TableRow({
              children: [
                makeCell('VOLUMEN AGUAS SERVIDAS', { align: AlignmentType.LEFT, width: infCols[0] }),
                makeCell(`${fmtInt(calc.dren.volumenAguasServidas)} LT`, { width: infCols[1] }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('TASA DE INFILTRACIÓN', { align: AlignmentType.LEFT, width: infCols[0] }),
                makeCell(`${calc.dren.tasaInfiltracion} LT/M2/DIA`, { width: infCols[1] }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('SUP. ABSORCIÓN NECESARIA', {
                  bold: true,
                  align: AlignmentType.LEFT,
                  width: infCols[0],
                }),
                makeCell(`${calc.dren.supNecesariaRedondeada} M2`, {
                  bold: true,
                  width: infCols[1],
                }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('SUP. ABSORCIÓN PROYECTADA', {
                  bold: true,
                  align: AlignmentType.LEFT,
                  width: infCols[0],
                }),
                makeCell(`${fmtNum(calc.dren.supProyectada, 1)} M2`, {
                  bold: true,
                  width: infCols[1],
                }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('PROFUNDIDAD ÚTIL DREN', { align: AlignmentType.LEFT, width: infCols[0] }),
                makeCell(`${fmtNum(project.profundidadUtilDren, 2)} M`, { width: infCols[1] }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('LARGO CADA DREN', { align: AlignmentType.LEFT, width: infCols[0] }),
                makeCell(`${fmtNum(project.largoCadaDren, 1)} M`, { width: infCols[1] }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('SUP. FILTRANTE CADA DREN (2 CARAS)', {
                  align: AlignmentType.LEFT,
                  width: infCols[0],
                }),
                makeCell(`${fmtNum(calc.dren.supPorDren, 2)} M2`, { width: infCols[1] }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('NUMERO DE DRENES', {
                  bold: true,
                  align: AlignmentType.LEFT,
                  width: infCols[0],
                }),
                makeCell(String(project.numeroDrenes), { bold: true, width: infCols[1] }),
              ],
            }),
          ],
        })
      );
      docChildren.push(
        makeBodyParagraph(
          `Por lo cual se construirán ${project.numeroDrenes} dren(es) absorbente(s) con las características antes señaladas.`,
          { after: 110 }
        )
      );
    }

    if (project.tipoInfiltracion === 'pozo' || project.tipoInfiltracion === 'ambos') {
      docChildren.push(
        new Table({
          alignment: AlignmentType.CENTER,
          layout: TableLayoutType.FIXED,
          width: { size: 5900, type: WidthType.DXA },
          columnWidths: infCols,
          borders: ALL_GRID_BORDERS,
          rows: [
            new TableRow({
              tableHeader: true,
              children: [makeCell('POZO ABSORBENTE', { colSpan: 2, bold: true, width: 5900 })],
            }),
            new TableRow({
              children: [
                makeCell('VOLUMEN AGUAS SERVIDAS', { align: AlignmentType.LEFT, width: infCols[0] }),
                makeCell(`${fmtInt(calc.pozo.volumenAguasServidas)} LT`, { width: infCols[1] }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('TASA DE INFILTRACIÓN', { align: AlignmentType.LEFT, width: infCols[0] }),
                makeCell(`${calc.pozo.tasaInfiltracion} LT/M2/DIA`, { width: infCols[1] }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('SUP. ABSORCIÓN NECESARIA', {
                  bold: true,
                  align: AlignmentType.LEFT,
                  width: infCols[0],
                }),
                makeCell(`${calc.pozo.supNecesariaRedondeada} M2`, {
                  bold: true,
                  width: infCols[1],
                }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('DIÁMETRO ÚTIL POZO', { align: AlignmentType.LEFT, width: infCols[0] }),
                makeCell(`${fmtNum(project.diametroUtilPozo, 2)} M`, { width: infCols[1] }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('PROF. ÚTIL MÍNIMA', { align: AlignmentType.LEFT, width: infCols[0] }),
                makeCell(`${fmtNum(calc.pozo.profundidadUtilMin, 2)} M`, { width: infCols[1] }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('PROF. PROYECTADA POZO', { align: AlignmentType.LEFT, width: infCols[0] }),
                makeCell(`${fmtNum(project.profundidadProyectadaPozo, 2)} M`, {
                  width: infCols[1],
                }),
              ],
            }),
            new TableRow({
              children: [
                makeCell('SUP. ABSORCIÓN PROYECTADA', {
                  bold: true,
                  align: AlignmentType.LEFT,
                  width: infCols[0],
                }),
                makeCell(`${fmtNum(calc.pozo.supProyectada, 2)} M2`, {
                  bold: true,
                  width: infCols[1],
                }),
              ],
            }),
          ],
        })
      );
    }
  }

  // ================= CONCLUSIONES =================
  docChildren.push(makeSectionHeading(calc.sections.conclusiones, 'CONCLUSIONES'));
  docChildren.push(
    makeBodyParagraph(
      project.conclusionesExtra.trim() ||
        'La red propuesta cumple con los requerimientos establecidos en el RIDAA y con los criterios técnicos considerados en la presente memoria de cálculo.'
    )
  );

  // ================= NOTAS =================
  docChildren.push(makeSectionHeading(calc.sections.notas, 'NOTAS'));
  const activeNotas = project.notas.filter((n) => n.trim());
  activeNotas.forEach((nota, i) => {
    docChildren.push(
      makeBodyParagraph(`${i + 1}.   ${nota.trim()}`, {
        after: 50,
        leftIndent: 260,
        size: 18,
      })
    );
  });

  // ================= FIRMAS =================
  docChildren.push(new Paragraph({ spacing: { before: 420, after: 0 } }));

  const halfW = Math.floor(contentW / 2);
  const leftSigChildren: Paragraph[] = [];
  if (firmaBytes && firmaBytes.length > 0) {
    leftSigChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 40 },
        children: [
          new ImageRun({
            type: 'png',
            data: firmaBytes,
            transformation: {
              width: Math.max(1, Math.round(firmaFit.width)),
              height: Math.max(1, Math.round(firmaFit.height)),
            },
          }),
        ],
      })
    );
  } else {
    leftSigChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 260, after: 40 },
        children: [
          new TextRun({ text: '______________________________', font: FONT, size: 18, color: '555555' }),
        ],
      })
    );
  }
  leftSigChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 20 },
      children: [
        new TextRun({
          text: (project.proyectista || 'NOMBRE PROYECTISTA').toUpperCase(),
          font: FONT,
          size: 18,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 0 },
      keepNext: Boolean(qrBytes && qrBytes.length > 0),
      children: [
        new TextRun({
          text: (project.proyectistaTitulo || 'PROYECTISTA').toUpperCase(),
          font: FONT,
          size: 18,
          bold: true,
        }),
      ],
    })
  );

  const rightSigChildren: Paragraph[] = [];
  if (firmaPropietarioBytes && firmaPropietarioBytes.length > 0) {
    rightSigChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 80, after: 40 },
        children: [
          new ImageRun({
            type: 'png',
            data: firmaPropietarioBytes,
            transformation: {
              width: Math.max(1, Math.round(firmaPropietarioFit.width)),
              height: Math.max(1, Math.round(firmaPropietarioFit.height)),
            },
          }),
        ],
      })
    );
  } else {
    rightSigChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: firmaBytes ? 240 : 260, after: 40 },
        children: [
          new TextRun({ text: '______________________________', font: FONT, size: 18, color: '555555' }),
        ],
      })
    );
  }
  rightSigChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 20 },
      children: [
        new TextRun({
          text: (project.propietario || 'NOMBRE PROPIETARIO').toUpperCase(),
          font: FONT,
          size: 18,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 0 },
      keepNext: Boolean(qrBytes && qrBytes.length > 0),
      children: [
        new TextRun({
          text: 'PROPIETARIO',
          font: FONT,
          size: 18,
          bold: true,
        }),
      ],
    })
  );

  docChildren.push(
    new Table({
      width: { size: contentW, type: WidthType.DXA },
      columnWidths: [halfW, contentW - halfW],
      layout: TableLayoutType.FIXED,
      borders: NO_TABLE_BORDERS,
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              width: { size: halfW, type: WidthType.DXA },
              verticalAlign: VerticalAlign.BOTTOM,
              children: leftSigChildren,
            }),
            new TableCell({
              width: { size: contentW - halfW, type: WidthType.DXA },
              verticalAlign: VerticalAlign.BOTTOM,
              children: rightSigChildren,
            }),
          ],
        }),
      ],
    })
  );

  // ================= QR CONTACTO =================
  if (qrBytes && qrBytes.length > 0) {
    docChildren.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 220, after: 30 },
        keepNext: true,
        children: [
          new TextRun({
            text: 'Datos de contacto',
            font: FONT,
            size: 17,
            italics: true,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { before: 0, after: 0 },
        children: [
          new ImageRun({
            type: 'png',
            data: qrBytes,
            transformation: { width: 92, height: 92 },
          }),
        ],
      })
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: pageWidth,
              height: pageHeight,
            },
            margin: {
              top: 1850,
              bottom: 1180,
              left: marginL,
              right: marginR,
              header: 620,
              footer: 540,
            },
          },
        },
        headers: {
          default: new Header({
            children: [headerTable],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                spacing: { before: 0, after: 40 },
                children: [
                  new TextRun({
                    children: [PageNumber.CURRENT, '/', PageNumber.TOTAL_PAGES],
                    font: FONT,
                    size: 17,
                    color: '000000',
                  }),
                ],
              }),
              ...(footerContactRuns.length > 0
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { before: 0, after: 0 },
                      children: footerContactRuns,
                    }),
                  ]
                : []),
            ],
          }),
        },
        children: docChildren,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const fileSafe = (project.identificacionLote || project.propietario || 'proyecto')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .toUpperCase();

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `MEMORIA_ALCANTARILLADO_${fileSafe}.docx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
