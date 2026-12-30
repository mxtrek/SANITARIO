import { calculateProject, fmtInt, fmtNum } from './calculations';
import type { ProjectData } from './types';

export type DxfLayoutMode = 'grid2' | 'horizontal' | 'vertical';

export interface DxfTableOverride {
  colWidths?: number[];
  rowHeights?: Record<number, number>;
  enabled?: boolean;
}

export interface DxfExportSettings {
  /** Base single-line text height in CAD drawing units (default 2.2) */
  textHeight: number;
  /** Tight horizontal border padding inside each cell (CAD units, default 1.2) */
  paddingX: number;
  /** Tight vertical border padding inside each cell (CAD units, default 0.8) */
  paddingY: number;
  /** Base row height multiplier / fixed value in CAD units (default 5.0) */
  rowHeight: number;
  /** Header/title row height in CAD units (default 6.0) */
  headerRowHeight: number;
  /** Horizontal & vertical gap between tables in the combined DXF (CAD units, default 14) */
  tableGap: number;
  /** Arrangement of multiple tables inside the single DXF */
  layoutMode: DxfLayoutMode;
  /** Per-table overrides for column widths, row heights, and inclusion */
  tableOverrides: Record<string, DxfTableOverride>;
}

export function createDefaultDxfSettings(): DxfExportSettings {
  return {
    textHeight: 2.2,
    paddingX: 1.2,
    paddingY: 0.8,
    rowHeight: 5.0,
    headerRowHeight: 6.0,
    tableGap: 14,
    layoutMode: 'grid2',
    tableOverrides: {},
  };
}

export function hydrateDxfSettings(raw: unknown): DxfExportSettings {
  const def = createDefaultDxfSettings();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Partial<DxfExportSettings>;
  const num = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

  const overrides: Record<string, DxfTableOverride> = {};
  if (obj.tableOverrides && typeof obj.tableOverrides === 'object') {
    for (const [k, v] of Object.entries(obj.tableOverrides)) {
      if (!v || typeof v !== 'object') continue;
      const ov = v as DxfTableOverride;
      const nextOv: DxfTableOverride = {};
      if (typeof ov.enabled === 'boolean') nextOv.enabled = ov.enabled;
      if (Array.isArray(ov.colWidths)) {
        nextOv.colWidths = ov.colWidths.map((w) =>
          typeof w === 'number' && Number.isFinite(w) ? Math.max(4, Math.min(180, w)) : 20
        );
      }
      if (ov.rowHeights && typeof ov.rowHeights === 'object') {
        const rh: Record<number, number> = {};
        for (const [rk, rv] of Object.entries(ov.rowHeights)) {
          const idx = Number(rk);
          if (Number.isInteger(idx) && idx >= 0 && typeof rv === 'number' && Number.isFinite(rv)) {
            rh[idx] = Math.max(3, Math.min(40, rv));
          }
        }
        if (Object.keys(rh).length > 0) nextOv.rowHeights = rh;
      }
      overrides[k] = nextOv;
    }
  }

  return {
    textHeight: num(obj.textHeight, def.textHeight, 0.8, 10),
    paddingX: num(obj.paddingX, def.paddingX, 0.2, 12),
    paddingY: num(obj.paddingY, def.paddingY, 0.2, 10),
    rowHeight: num(obj.rowHeight, def.rowHeight, 3.0, 24),
    headerRowHeight: num(obj.headerRowHeight, def.headerRowHeight, 3.5, 28),
    tableGap: num(obj.tableGap, def.tableGap, 4, 80),
    layoutMode:
      obj.layoutMode === 'horizontal' || obj.layoutMode === 'vertical' || obj.layoutMode === 'grid2'
        ? obj.layoutMode
        : def.layoutMode,
    tableOverrides: overrides,
  };
}

export interface DxfCellSpec {
  text: string;
  colSpan?: number;
  rowSpan?: number;
  bold?: boolean;
  /** Optional relative scale for text height (e.g. 1.08 for main header, 0.9 for small note) */
  textScale?: number;
}

export interface DxfRowSpec {
  cells: DxfCellSpec[];
  isHeader?: boolean;
  /** Row label shown in the editor when adjusting individual row heights */
  label?: string;
}

export interface DxfTableSpec {
  id: string;
  shortName: string;
  category: 'tabla2' | 'desgrasadora' | 'cortadora' | 'vivienda' | 'dren';
  colCount: number;
  colLabels: string[];
  defaultColWidths: number[];
  rows: DxfRowSpec[];
  /** Whether the table is active by default based on project configuration */
  defaultEnabled: boolean;
}

export interface DxfLineEntity {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: number; // ACI 8 = dark gray
  layer: string;
}

export interface DxfTextEntity {
  x: number;
  y: number;
  text: string;
  height: number;
  widthFactor: number;
  color: number; // ACI 7 = white
  layer: string;
  bold?: boolean;
}

export interface PlacedDxfTable {
  spec: DxfTableSpec;
  enabled: boolean;
  /** Origin in CAD coordinates (x = left, yTop = top edge; CAD Y grows upward) */
  x: number;
  yTop: number;
  width: number;
  height: number;
  colWidths: number[];
  rowHeights: number[];
  lines: DxfLineEntity[];
  texts: DxfTextEntity[];
}

export interface DxfScene {
  tables: PlacedDxfTable[];
  enabledTables: PlacedDxfTable[];
  lines: DxfLineEntity[];
  texts: DxfTextEntity[];
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  };
}

/** Estimate single-line text width in CAD units (conservative for Arial/Simplex at widthFactor 0.88) */
function estimateTextWidth(text: string, height: number, widthFactor = 0.88): number {
  let units = 0;
  for (const ch of text) {
    if ('ilI1.,:;|! '.includes(ch)) units += 0.42;
    else if ('MWÑÓÁÉÍÚ@#%&'.includes(ch)) units += 0.82;
    else if (ch === ch.toUpperCase() && /[A-Z]/.test(ch)) units += 0.72;
    else units += 0.62;
  }
  return units * height * widthFactor;
}

function buildCamaraDxfSpec(
  id: string,
  shortName: string,
  category: 'desgrasadora' | 'cortadora',
  title: string,
  cam: ProjectData['desgrasadoras'][number] | ProjectData['cortadoraJabon'],
  res: ReturnType<typeof calculateProject>['cortadoraJabonCalc'],
  defaultEnabled: boolean
): DxfTableSpec {
  const diasRed = Math.max(1, Math.floor(res.frecuenciaDias));
  const factorVol = fmtNum(cam.minutosRetencion / 1000, 2);
  const rightBlankSpan = 2 + cam.artefactos.length;

  const rows: DxfRowSpec[] = [
    {
      isHeader: true,
      label: 'Título',
      cells: [{ text: title, colSpan: 5, bold: true, textScale: 1.06 }],
    },
    {
      isHeader: true,
      label: 'Encabezado artefactos',
      cells: [
        { text: 'Artefacto', bold: true },
        { text: 'Cant.', bold: true },
        { text: 'Gasto c/u', bold: true },
        { text: 'Lts/min. Total', bold: true },
        { text: '', rowSpan: rightBlankSpan },
      ],
    },
    ...cam.artefactos.map((a, idx) => ({
      label: `Artefacto ${idx + 1} (${a.sigla})`,
      cells: [
        { text: a.sigla },
        { text: String(a.cantidad) },
        { text: String(a.gastoUnitario) },
        { text: String(a.cantidad * a.gastoUnitario) },
      ],
    })),
    {
      label: 'Caudal (Q)',
      cells: [
        { text: 'CAUDAL (Q)', colSpan: 3, bold: true },
        { text: `${res.caudalQ} lt/min` },
      ],
    },
    {
      label: 'Capacidad Máxima (QMC)',
      cells: [
        { text: 'Capacidad Máxima Retención (QMC)', colSpan: 3, bold: true },
        { text: `${fmtNum(res.cmr, 1)} kg` },
        { text: `(Q*${fmtNum(cam.crm, 1)})` },
      ],
    },
    {
      label: 'Grasas removidas (R) - Fórm.',
      cells: [
        { text: 'Grasas removidas al día (R)', colSpan: 3, rowSpan: 2, bold: true },
        { text: `${fmtNum(res.r, 1)} kg/dia`, rowSpan: 2 },
        { text: '0,00006*C*Q*J' },
      ],
    },
    {
      label: 'Grasas removidas (R) - Parám.',
      cells: [
        { text: `J=${cam.duracionJornada} hr y C=${cam.concentracionGrasas} mg/lt`, textScale: 0.9 },
      ],
    },
    {
      label: 'Frecuencia Limpieza (F)',
      cells: [
        { text: 'Frecuencia de Limpieza (F)', colSpan: 3, rowSpan: 2, bold: true },
        { text: `${fmtNum(res.frecuenciaDias, 1)} dias` },
        { text: 'QMC/R' },
      ],
    },
    {
      label: 'Frecuencia cada X días',
      cells: [
        {
          text: `FRECUENCIA DE LIMPIEZA CADA ${diasRed} DIAS`,
          colSpan: 2,
          bold: true,
          textScale: 0.9,
        },
      ],
    },
    {
      label: 'Volumen requerido',
      cells: [
        { text: 'Volumen (V m3)', colSpan: 3, bold: true },
        { text: `${fmtNum(res.volumenRequeridoM3, 2)} m3`, bold: true },
        { text: `Q*${factorVol}` },
      ],
    },
    {
      isHeader: true,
      label: 'Subtítulo Dimensiones',
      cells: [{ text: 'DIMENSIONES', colSpan: 5, bold: true }],
    },
    {
      isHeader: true,
      label: 'Cabecera Dimensiones',
      cells: [
        { text: 'Volumen', bold: true },
        { text: 'Ancho' },
        { text: 'Largo' },
        { text: 'Prof. Liquido' },
        { text: 'Prof. Min. Cámara\n(Prof. Liq. *1,2)', textScale: 0.88 },
      ],
    },
    {
      label: 'Valores Dimensiones',
      cells: [
        { text: `${fmtNum(res.volumenProyectadoM3, 2)} m3`, bold: true },
        { text: `${fmtNum(cam.ancho, 2)} m` },
        { text: `${fmtNum(cam.largo, 2)} m` },
        { text: `${fmtNum(cam.profLiquido, 2)} m` },
        { text: `${fmtNum(res.profMinimaM, 2)} m` },
      ],
    },
  ];

  return {
    id,
    shortName,
    category,
    colCount: 5,
    colLabels: ['Col 1', 'Col 2', 'Col 3', 'Col 4', 'Col 5'],
    defaultColWidths: [19, 15, 19, 24, 34],
    rows,
    defaultEnabled,
  };
}

export function buildMemoriaDxfTableSpecs(project: ProjectData): DxfTableSpec[] {
  const calc = calculateProject(project);
  const specs: DxfTableSpec[] = [];

  // 1. TABLA N°2 — CUADRO DE U.E.H.
  const tabla2Rows: DxfRowSpec[] = [
    {
      isHeader: true,
      label: 'Título',
      cells: [{ text: 'CUADRO DE U.E.H.', colSpan: 4, bold: true, textScale: 1.08 }],
    },
    {
      isHeader: true,
      label: 'Encabezados',
      cells: [
        { text: 'ARTEFACTO', bold: true },
        { text: 'U.E.H.\nARTEFACTO', bold: true },
        { text: 'CANT', bold: true },
        { text: 'TOTAL U.E.H.', bold: true },
      ],
    },
    ...(calc.tabla2.length > 0
      ? calc.tabla2.map((r) => ({
          label: r.siglaTabla2,
          cells: [
            { text: r.siglaTabla2 },
            { text: String(r.uehUnitario) },
            { text: String(r.cantidad), bold: true },
            { text: String(r.totalUeh) },
          ],
        }))
      : [
          {
            label: 'Sin artefactos',
            cells: [{ text: 'Sin artefactos registrados', colSpan: 4 }],
          },
        ]),
    {
      label: 'Totales',
      cells: [
        { text: 'TOTALES', bold: true },
        { text: '' },
        { text: String(calc.totalArtefactos), bold: true },
        { text: String(calc.totalUEH), rowSpan: 2, bold: true, textScale: 1.15 },
      ],
    },
    {
      label: 'Clase de artefactos',
      cells: [
        {
          text:
            calc.clasesUsadas.length === 1
              ? `Artefactos son Clase ${calc.clasesUsadas[0]}`
              : `Artefactos Clases ${calc.clasesUsadas.join(' / ')}`,
          colSpan: 3,
          bold: true,
        },
      ],
    },
  ];

  specs.push({
    id: 'tabla2',
    shortName: 'Tabla N°2 (U.E.H.)',
    category: 'tabla2',
    colCount: 4,
    colLabels: ['Artefacto', 'U.E.H. Art.', 'Cant.', 'Total U.E.H.'],
    defaultColWidths: [24, 21, 14, 23],
    rows: tabla2Rows,
    defaultEnabled: true,
  });

  // 2. CÁMARAS DESGRASADORAS (una tabla por cada desgrasadora configurada)
  for (const dg of project.desgrasadoras) {
    const res = calc.desgrasadorasCalc[dg.id];
    if (!res) continue;
    const suffix = dg.recinto.trim() ? ` - ${dg.recinto.trim().toUpperCase()}` : '';
    specs.push(
      buildCamaraDxfSpec(
        `desgrasadora-${dg.id}`,
        `Desgrasadora N°${dg.numero}${dg.recinto.trim() ? ` (${dg.recinto.trim()})` : ''}`,
        'desgrasadora',
        `CALCULO PARA DESGRASADORA N°${dg.numero}${suffix}`,
        dg,
        res,
        project.incluirDesgrasadoras
      )
    );
  }

  // 3. CÁMARA CORTADORA DE JABÓN
  const cj = project.cortadoraJabon;
  const cjSuffix = cj.recinto.trim() ? ` - ${cj.recinto.trim().toUpperCase()}` : '';
  specs.push(
    buildCamaraDxfSpec(
      'cortadora_jabon',
      `Cortadora de Jabón${cj.recinto.trim() ? ` (${cj.recinto.trim()})` : ''}`,
      'cortadora',
      `CALCULO PARA CORTADORA DE JABON${cjSuffix}`,
      cj,
      calc.cortadoraJabonCalc,
      project.tipoSolucion === 'particular' && project.incluirCortadoraJabon
    )
  );

  // 4. CÁLCULO DE LA VIVIENDA (Fosa Séptica / Planta de Tratamiento)
  const isPlanta = project.tipoTratamiento === 'planta_prefabricada';
  const tituloTrat = isPlanta ? 'PLANTA DE TRATAMIENTO' : 'FOSA SÉPTICA';
  const viviendaRows: DxfRowSpec[] = [
    {
      isHeader: true,
      label: 'Título memoria',
      cells: [
        {
          text: `MEMORIA DE CÁLCULO ${(project.tipoInstalacionTexto || 'VIVIENDA').toUpperCase()}`,
          colSpan: 2,
          bold: true,
          textScale: 1.05,
        },
      ],
    },
    {
      isHeader: true,
      label: 'Subtítulo equipo',
      cells: [
        {
          text: `${tituloTrat} ${project.modeloTratamiento.toUpperCase()}`.trim(),
          colSpan: 2,
          bold: true,
        },
      ],
    },
    {
      label: 'Usuarios',
      cells: [
        { text: `N° ${project.etiquetaUsuarios.toUpperCase()}`, bold: true },
        { text: fmtInt(project.numeroUsuarios), bold: true },
      ],
    },
    {
      label: 'Dotación',
      cells: [
        { text: 'DOTACIÓN' },
        { text: `${fmtInt(project.dotacion)} LT/HAB/DIA` },
      ],
    },
    {
      label: 'Consumo total',
      cells: [
        { text: 'CONSUMO TOTAL' },
        { text: `${fmtInt(calc.tratamiento.consumoTotalLitros)} LT` },
      ],
    },
    {
      label: 'Lodos',
      cells: [
        { text: `${project.porcentajeLodos}% LODOS` },
        { text: `${fmtInt(calc.tratamiento.volumenLodosLitros)} LT` },
      ],
    },
    {
      label: 'Vol. útil nec. (LT)',
      cells: [
        { text: 'VOLUMEN UTIL NECESARIO' },
        { text: `${fmtInt(calc.tratamiento.volumenUtilNecesarioLitros)} LT` },
      ],
    },
    {
      label: 'Vol. útil nec. (M3)',
      cells: [
        { text: 'VOLUMEN UTIL NECESARIO', bold: true },
        { text: `${fmtNum(calc.tratamiento.volumenUtilNecesarioM3, 2)} M3`, bold: true },
      ],
    },
    {
      label: 'Vol. útil disp. (M3)',
      cells: [
        { text: 'VOLUMEN UTIL DISPONIBLE', bold: true },
        { text: `${fmtNum(calc.tratamiento.volumenUtilDisponibleM3, 2)} M3`, bold: true },
      ],
    },
  ];

  specs.push({
    id: 'vivienda',
    shortName: 'Cálculo Vivienda (Fosa/Planta)',
    category: 'vivienda',
    colCount: 2,
    colLabels: ['Parámetro', 'Valor'],
    defaultColWidths: [48, 34],
    rows: viviendaRows,
    defaultEnabled: project.tipoSolucion === 'particular' && project.tipoTratamiento !== 'ninguno',
  });

  // 5. DREN ABSORBENTE
  const drenRows: DxfRowSpec[] = [
    {
      isHeader: true,
      label: 'Título',
      cells: [{ text: 'DREN ABSORBENTE', colSpan: 2, bold: true, textScale: 1.06 }],
    },
    {
      label: 'Vol. aguas servidas',
      cells: [
        { text: 'VOLUMEN AGUAS SERVIDAS' },
        { text: `${fmtInt(calc.dren.volumenAguasServidas)} LT` },
      ],
    },
    {
      label: 'Tasa infiltración',
      cells: [
        { text: 'TASA DE INFILTRACIÓN' },
        { text: `${calc.dren.tasaInfiltracion} LT/M2/DIA` },
      ],
    },
    {
      label: 'Sup. absorción nec.',
      cells: [
        { text: 'SUP. ABSORCIÓN NECESARIA', bold: true },
        { text: `${calc.dren.supNecesariaRedondeada} M2`, bold: true },
      ],
    },
    {
      label: 'Sup. absorción proy.',
      cells: [
        { text: 'SUP. ABSORCIÓN PROYECTADA', bold: true },
        { text: `${fmtNum(calc.dren.supProyectada, 1)} M2`, bold: true },
      ],
    },
    {
      label: 'Profundidad útil',
      cells: [
        { text: 'PROFUNDIDAD ÚTIL DREN' },
        { text: `${fmtNum(project.profundidadUtilDren, 2)} M` },
      ],
    },
    {
      label: 'Largo cada dren',
      cells: [
        { text: 'LARGO CADA DREN' },
        { text: `${fmtNum(project.largoCadaDren, 1)} M` },
      ],
    },
    {
      label: 'Sup. filtrante c/dren',
      cells: [
        { text: 'SUP. FILTRANTE CADA DREN (2 CARAS)' },
        { text: `${fmtNum(calc.dren.supPorDren, 2)} M2` },
      ],
    },
    {
      label: 'Número de drenes',
      cells: [
        { text: 'NUMERO DE DRENES', bold: true },
        { text: String(project.numeroDrenes), bold: true },
      ],
    },
  ];

  specs.push({
    id: 'dren',
    shortName: 'Dren Absorbente',
    category: 'dren',
    colCount: 2,
    colLabels: ['Parámetro', 'Valor'],
    defaultColWidths: [54, 28],
    rows: drenRows,
    defaultEnabled:
      project.tipoSolucion === 'particular' &&
      (project.tipoInfiltracion === 'dren' || project.tipoInfiltracion === 'ambos'),
  });

  return specs;
}

interface PlacedCell {
  id: number;
  r: number;
  c: number;
  rowSpan: number;
  colSpan: number;
  cell: DxfCellSpec;
}

function buildTableGrid(spec: DxfTableSpec): {
  owner: number[][];
  cells: PlacedCell[];
} {
  const rowCount = spec.rows.length;
  const colCount = spec.colCount;
  const owner: number[][] = Array.from({ length: rowCount }, () =>
    Array.from({ length: colCount }, () => -1)
  );
  const cells: PlacedCell[] = [];

  for (let r = 0; r < rowCount; r++) {
    let c = 0;
    for (const cell of spec.rows[r].cells) {
      while (c < colCount && owner[r][c] !== -1) c++;
      if (c >= colCount) break;
      const colSpan = Math.min(cell.colSpan ?? 1, colCount - c);
      const rowSpan = Math.min(cell.rowSpan ?? 1, rowCount - r);
      const id = cells.length;
      cells.push({ id, r, c, rowSpan, colSpan, cell });
      for (let rr = r; rr < r + rowSpan; rr++) {
        for (let cc = c; cc < c + colSpan; cc++) {
          owner[rr][cc] = id;
        }
      }
      c += colSpan;
    }
  }

  return { owner, cells };
}

/**
 * Compute tight/compact column widths for a given table spec & current textHeight / paddingX
 */
export function computeAutoFitColWidths(
  spec: DxfTableSpec,
  settings: DxfExportSettings
): number[] {
  const { cells } = buildTableGrid(spec);
  const widths = Array.from({ length: spec.colCount }, () => 10);

  // First pass: single-column cells
  for (const item of cells) {
    if (item.colSpan !== 1) continue;
    const lines = item.cell.text.split('\n');
    const th = settings.textHeight * (item.cell.textScale ?? 1);
    const maxW = Math.max(...lines.map((l) => estimateTextWidth(l, th)));
    const needed = Math.ceil((maxW + settings.paddingX * 2) * 2) / 2;
    if (needed > widths[item.c]) widths[item.c] = needed;
  }

  // Second pass: multi-column spanning cells distribute shortfall proportionally
  for (const item of cells) {
    if (item.colSpan <= 1) continue;
    const lines = item.cell.text.split('\n');
    const th = settings.textHeight * (item.cell.textScale ?? 1);
    const maxW = Math.max(...lines.map((l) => estimateTextWidth(l, th)));
    const needed = Math.ceil((maxW + settings.paddingX * 2) * 2) / 2;
    let current = 0;
    for (let cc = item.c; cc < item.c + item.colSpan; cc++) current += widths[cc];
    if (needed > current) {
      const extraPerCol = Math.ceil(((needed - current) / item.colSpan) * 2) / 2;
      for (let cc = item.c; cc < item.c + item.colSpan; cc++) {
        widths[cc] += extraPerCol;
      }
    }
  }

  return widths.map((w) => Number(Math.max(8, w).toFixed(1)));
}

function layoutSingleTable(
  spec: DxfTableSpec,
  settings: DxfExportSettings,
  originX: number,
  originYTop: number,
  enabled: boolean
): PlacedDxfTable {
  const override = settings.tableOverrides[spec.id];
  const { owner, cells } = buildTableGrid(spec);

  const colWidths = Array.from({ length: spec.colCount }, (_, idx) => {
    const custom = override?.colWidths?.[idx];
    if (typeof custom === 'number' && Number.isFinite(custom) && custom > 0) return custom;
    return spec.defaultColWidths[idx] ?? 22;
  });

  // Compute row heights: respect explicit per-row override, otherwise auto-accommodate multiline cells + paddingY
  const rowHeights = spec.rows.map((row, rIdx) => {
    const custom = override?.rowHeights?.[rIdx];
    if (typeof custom === 'number' && Number.isFinite(custom) && custom > 0) return custom;
    const baseH = row.isHeader ? settings.headerRowHeight : settings.rowHeight;
    let maxLines = 1;
    let maxTextH = settings.textHeight;
    for (const cell of row.cells) {
      if ((cell.rowSpan ?? 1) > 1) continue;
      const lc = cell.text.split('\n').length;
      if (lc > maxLines) maxLines = lc;
      const th = settings.textHeight * (cell.textScale ?? 1);
      if (th > maxTextH) maxTextH = th;
    }
    const lineGap = maxTextH * 0.35;
    const minNeeded = maxLines * maxTextH + (maxLines - 1) * lineGap + settings.paddingY * 2;
    return Number(Math.max(baseH, minNeeded).toFixed(2));
  });

  // Prefix sums for X (left -> right) and Y (top -> bottom, CAD Y goes downward from originYTop)
  const colX: number[] = [originX];
  for (let c = 0; c < colWidths.length; c++) {
    colX.push(colX[c] + colWidths[c]);
  }
  const rowY: number[] = [originYTop];
  for (let r = 0; r < rowHeights.length; r++) {
    rowY.push(rowY[r] - rowHeights[r]);
  }

  const totalWidth = colX[colX.length - 1] - originX;
  const totalHeight = originYTop - rowY[rowY.length - 1];

  const lines: DxfLineEntity[] = [];
  const rowCount = spec.rows.length;
  const colCount = spec.colCount;

  // Deduplicated, merged horizontal lines (ACI Color 8, layer TABLAS_LINEAS)
  for (let r = 0; r <= rowCount; r++) {
    let segStart: number | null = null;
    for (let c = 0; c < colCount; c++) {
      const needsEdge = r === 0 || r === rowCount || owner[r - 1][c] !== owner[r][c];
      if (needsEdge && segStart === null) {
        segStart = c;
      } else if (!needsEdge && segStart !== null) {
        lines.push({
          x1: colX[segStart],
          y1: rowY[r],
          x2: colX[c],
          y2: rowY[r],
          color: 8,
          layer: 'TABLAS_LINEAS',
        });
        segStart = null;
      }
    }
    if (segStart !== null) {
      lines.push({
        x1: colX[segStart],
        y1: rowY[r],
        x2: colX[colCount],
        y2: rowY[r],
        color: 8,
        layer: 'TABLAS_LINEAS',
      });
    }
  }

  // Deduplicated, merged vertical lines (ACI Color 8, layer TABLAS_LINEAS)
  for (let c = 0; c <= colCount; c++) {
    let segStart: number | null = null;
    for (let r = 0; r < rowCount; r++) {
      const needsEdge = c === 0 || c === colCount || owner[r][c - 1] !== owner[r][c];
      if (needsEdge && segStart === null) {
        segStart = r;
      } else if (!needsEdge && segStart !== null) {
        lines.push({
          x1: colX[c],
          y1: rowY[segStart],
          x2: colX[c],
          y2: rowY[r],
          color: 8,
          layer: 'TABLAS_LINEAS',
        });
        segStart = null;
      }
    }
    if (segStart !== null) {
      lines.push({
        x1: colX[c],
        y1: rowY[segStart],
        x2: colX[c],
        y2: rowY[rowCount],
        color: 8,
        layer: 'TABLAS_LINEAS',
      });
    }
  }

  // Centered TEXT entities (ACI Color 7 = White in AutoCAD, layer TABLAS_TEXTO)
  const texts: DxfTextEntity[] = [];
  for (const item of cells) {
    const raw = item.cell.text.trim();
    if (!raw) continue;

    const xLeft = colX[item.c];
    const xRight = colX[item.c + item.colSpan];
    const yTop = rowY[item.r];
    const yBottom = rowY[item.r + item.rowSpan];

    const cellW = xRight - xLeft;
    const cellH = yTop - yBottom;
    const cx = (xLeft + xRight) / 2;
    const cy = (yTop + yBottom) / 2;

    const textLines = raw.split('\n').map((s) => s.trim()).filter(Boolean);
    const lineCount = textLines.length;
    if (lineCount === 0) continue;

    let textH = settings.textHeight * (item.cell.textScale ?? 1);
    const availH = Math.max(1.0, cellH - settings.paddingY * 2);
    const lineStepRatio = 1.32;
    const neededH = textH * (1 + (lineCount - 1) * lineStepRatio);
    if (neededH > availH) {
      textH = Math.max(0.7, textH * (availH / neededH));
    }

    const availW = Math.max(2.0, cellW - settings.paddingX * 2);
    const baseWf = 0.88;
    const lineStep = textH * lineStepRatio;

    for (let i = 0; i < lineCount; i++) {
      const lineStr = textLines[i];
      const estW = estimateTextWidth(lineStr, textH, baseWf);
      let wf = baseWf;
      let lineH = textH;
      if (estW > availW) {
        const ratio = availW / estW;
        if (ratio >= 0.62) {
          wf = Number((baseWf * ratio).toFixed(3));
        } else {
          wf = 0.62;
          lineH = Math.max(0.65, Number((textH * (ratio / 0.62)).toFixed(3)));
        }
      }
      const offsetY = ((lineCount - 1) / 2 - i) * lineStep;
      texts.push({
        x: cx,
        y: cy + offsetY,
        text: lineStr,
        height: lineH,
        widthFactor: wf,
        color: 7,
        layer: 'TABLAS_TEXTO',
        bold: item.cell.bold,
      });
    }
  }

  return {
    spec,
    enabled,
    x: originX,
    yTop: originYTop,
    width: totalWidth,
    height: totalHeight,
    colWidths,
    rowHeights,
    lines,
    texts,
  };
}

export function buildDxfScene(
  project: ProjectData,
  settings: DxfExportSettings,
  onlyTableId?: string
): DxfScene {
  const specs = buildMemoriaDxfTableSpecs(project);

  // Determine enabled state per table
  const resolvedSpecs = specs.map((spec) => {
    const ov = settings.tableOverrides[spec.id];
    const enabled = onlyTableId
      ? spec.id === onlyTableId
      : typeof ov?.enabled === 'boolean'
      ? ov.enabled
      : spec.defaultEnabled;
    return { spec, enabled };
  });

  // First measure every enabled table at (0, 0) to lay them out cleanly without overlap
  const measured = resolvedSpecs.map(({ spec, enabled }) =>
    layoutSingleTable(spec, settings, 0, 0, enabled)
  );

  const enabledMeasured = measured.filter((m) => m.enabled);
  const gap = settings.tableGap;

  // Position enabled tables according to layoutMode
  const positions = new Map<string, { x: number; yTop: number }>();

  if (settings.layoutMode === 'horizontal') {
    let curX = 0;
    for (const t of enabledMeasured) {
      positions.set(t.spec.id, { x: curX, yTop: 0 });
      curX += t.width + gap;
    }
  } else if (settings.layoutMode === 'vertical') {
    let curY = 0;
    for (const t of enabledMeasured) {
      positions.set(t.spec.id, { x: 0, yTop: curY });
      curY -= t.height + gap;
    }
  } else {
    // 2-column CAD sheet grid: pairs tables into rows of 2 with balanced column width
    const col0MaxW = Math.max(
      0,
      ...enabledMeasured.filter((_, idx) => idx % 2 === 0).map((t) => t.width)
    );
    let curY = 0;
    for (let i = 0; i < enabledMeasured.length; i += 2) {
      const left = enabledMeasured[i];
      const right = enabledMeasured[i + 1];
      positions.set(left.spec.id, { x: 0, yTop: curY });
      if (right) {
        positions.set(right.spec.id, { x: col0MaxW + gap, yTop: curY });
      }
      const rowMaxH = Math.max(left.height, right ? right.height : 0);
      curY -= rowMaxH + gap;
    }
  }

  // Re-layout at final coordinates
  const tables: PlacedDxfTable[] = resolvedSpecs.map(({ spec, enabled }) => {
    const pos = positions.get(spec.id) ?? { x: 0, yTop: 0 };
    return layoutSingleTable(spec, settings, pos.x, pos.yTop, enabled);
  });

  const enabledTables = tables.filter((t) => t.enabled);
  const allLines: DxfLineEntity[] = [];
  const allTexts: DxfTextEntity[] = [];

  for (const t of enabledTables) {
    allLines.push(...t.lines);
    allTexts.push(...t.texts);
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const t of enabledTables) {
    minX = Math.min(minX, t.x);
    maxX = Math.max(maxX, t.x + t.width);
    minY = Math.min(minY, t.yTop - t.height);
    maxY = Math.max(maxY, t.yTop);
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = -40;
    maxX = 100;
    maxY = 0;
  }

  return {
    tables,
    enabledTables,
    lines: allLines,
    texts: allTexts,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    },
  };
}

function fmtDxfNum(n: number): string {
  return Number.isFinite(n) ? n.toFixed(4) : '0.0000';
}

function sanitizeDxfText(text: string): string {
  // Replace Unicode superscripts/symbols with clean ANSI-1252 / AutoCAD compatible equivalents
  return text
    .replace(/\r?\n/g, ' ')
    .replace(/×/g, 'x')
    .replace(/Ø/g, '%%c')
    .replace(/–|—/g, '-');
}

/**
 * Encode string to Windows-1252 bytes (matches $DWGCODEPAGE = ANSI_1252 in AutoCAD R12 DXF)
 */
function encodeWindows1252(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0xff) {
      bytes[i] = code;
    } else {
      // Fallback for rare chars outside Latin-1
      bytes[i] = 0x3f; // '?'
    }
  }
  return bytes;
}

/**
 * Generate a 100% AutoCAD R12 (AC1009) compliant ASCII DXF string.
 * - Lines on layer TABLAS_LINEAS, ACI Color 8 (dark gray)
 * - Centered Texts on layer TABLAS_TEXTO, ACI Color 7 (white in AutoCAD Model Space)
 */
export function generateDxfString(scene: DxfScene): string {
  const out: string[] = [];
  const add = (code: number, value: string | number) => {
    out.push(String(code), String(value));
  };

  // HEADER SECTION
  add(0, 'SECTION');
  add(2, 'HEADER');
  add(9, '$ACADVER');
  add(1, 'AC1009');
  add(9, '$DWGCODEPAGE');
  add(3, 'ANSI_1252');
  add(9, '$INSUNITS');
  add(70, 4); // Millimeters
  add(9, '$EXTMIN');
  add(10, fmtDxfNum(scene.bounds.minX));
  add(20, fmtDxfNum(scene.bounds.minY));
  add(30, '0.0000');
  add(9, '$EXTMAX');
  add(10, fmtDxfNum(scene.bounds.maxX));
  add(20, fmtDxfNum(scene.bounds.maxY));
  add(30, '0.0000');
  add(9, '$LIMMIN');
  add(10, fmtDxfNum(scene.bounds.minX - 10));
  add(20, fmtDxfNum(scene.bounds.minY - 10));
  add(9, '$LIMMAX');
  add(10, fmtDxfNum(scene.bounds.maxX + 10));
  add(20, fmtDxfNum(scene.bounds.maxY + 10));
  add(0, 'ENDSEC');

  // TABLES SECTION (LTYPE, LAYER, STYLE)
  add(0, 'SECTION');
  add(2, 'TABLES');

  // LTYPE
  add(0, 'TABLE');
  add(2, 'LTYPE');
  add(70, 1);
  add(0, 'LTYPE');
  add(2, 'CONTINUOUS');
  add(70, 0);
  add(3, 'Solid line');
  add(72, 65);
  add(73, 0);
  add(40, '0.0');
  add(0, 'ENDTAB');

  // LAYER
  add(0, 'TABLE');
  add(2, 'LAYER');
  add(70, 3);
  // Layer 0
  add(0, 'LAYER');
  add(2, '0');
  add(70, 0);
  add(62, 7);
  add(6, 'CONTINUOUS');
  // Layer TABLAS_LINEAS (Color 8)
  add(0, 'LAYER');
  add(2, 'TABLAS_LINEAS');
  add(70, 0);
  add(62, 8);
  add(6, 'CONTINUOUS');
  // Layer TABLAS_TEXTO (Color 7 - White)
  add(0, 'LAYER');
  add(2, 'TABLAS_TEXTO');
  add(70, 0);
  add(62, 7);
  add(6, 'CONTINUOUS');
  add(0, 'ENDTAB');

  // STYLE
  add(0, 'TABLE');
  add(2, 'STYLE');
  add(70, 1);
  add(0, 'STYLE');
  add(2, 'STANDARD');
  add(70, 0);
  add(40, '0.0');
  add(41, '0.88');
  add(50, '0.0');
  add(71, 0);
  add(42, '2.2');
  add(3, 'arial.ttf');
  add(4, '');
  add(0, 'ENDTAB');

  add(0, 'ENDSEC');

  // ENTITIES SECTION
  add(0, 'SECTION');
  add(2, 'ENTITIES');

  for (const l of scene.lines) {
    add(0, 'LINE');
    add(8, l.layer);
    add(62, l.color);
    add(10, fmtDxfNum(l.x1));
    add(20, fmtDxfNum(l.y1));
    add(30, '0.0000');
    add(11, fmtDxfNum(l.x2));
    add(21, fmtDxfNum(l.y2));
    add(31, '0.0000');
  }

  for (const t of scene.texts) {
    add(0, 'TEXT');
    add(8, t.layer);
    add(62, t.color);
    add(7, 'STANDARD');
    add(10, fmtDxfNum(t.x));
    add(20, fmtDxfNum(t.y));
    add(30, '0.0000');
    add(40, fmtDxfNum(t.height));
    add(41, fmtDxfNum(t.widthFactor));
    add(1, sanitizeDxfText(t.text));
    add(72, 1); // Horizontal center
    add(73, 2); // Vertical middle
    add(11, fmtDxfNum(t.x));
    add(21, fmtDxfNum(t.y));
    add(31, '0.0000');
  }

  add(0, 'ENDSEC');
  add(0, 'EOF');

  return out.join('\r\n') + '\r\n';
}

export function downloadDxfFile(scene: DxfScene, fileName: string): void {
  const dxfContent = generateDxfString(scene);
  const bytes = encodeWindows1252(dxfContent);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/dxf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.dxf') ? fileName : `${fileName}.dxf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildDxfFileName(project: ProjectData, suffix?: string): string {
  const base = (project.identificacionLote || project.propietario || 'PROYECTO')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
  return suffix ? `TABLA_${suffix}_${base || 'PROYECTO'}.dxf` : `TABLAS_MEMORIA_${base || 'PROYECTO'}.dxf`;
}
