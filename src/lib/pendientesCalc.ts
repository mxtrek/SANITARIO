import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ensureCustomPdfFont } from './docFonts';

export type TipoCamaraMedida = 'rectangular' | 'circular';

export interface PendienteTramo {
  id: string;
  origen: string;
  /** Optional manual override for Cota Inicio Tramo (m). When null/empty, auto-inherits CRS of origen if available, otherwise defaults to nptDefault - 0.10 */
  cotaInicioManual: number | null;
  destino: string;
  largoM: number;
  /** Slope magnitude in % (positive number e.g. 3 means -3.00% downward; negative inputs also accepted as downward) */
  pendientePct: number;
  /** Cota de terreno / tapa at destination chamber (m). When null, uses default CT/NPT */
  ctManual: number | null;
  /** Internal chamber drop (m), default 0.02 m */
  desnivelCamaraM: number;
  obs: string;
}

export interface PendientesSheetState {
  titulo: string;
  nptDefault: number;
  pendienteDefaultPct: number;
  desnivelCamaraDefaultM: number;
  tipoCamara: TipoCamaraMedida;
  tramos: PendienteTramo[];
}

export interface ComputedTramo {
  tramo: PendienteTramo;
  index: number;
  cotaInicio: number;
  cotaInicioFuente: 'auto' | 'manual' | 'npt';
  origenVinculado: string | null;
  pendienteEfectivaPct: number; // negative e.g. -3.00
  hTramo: number; // negative drop in meters
  ct: number;
  cre: number;
  crs: number;
  profundidad: number;
  medidaMinima: string;
  alerta: string | null;
  nivelAlerta: 'ok' | 'warn' | 'error';
  cicloDetectado: boolean;
}

export interface ChamberSummary {
  key: string;
  nombre: string;
  origenes: string[];
  tramosEntrantes: number;
  ct: number;
  creMin: number;
  creMax: number;
  crsDefinitiva: number;
  profundidad: number;
  medidaMinima: string;
  estado: 'ok' | 'warn' | 'error';
  notaEstado: string;
}

export interface PendientesNetworkResult {
  rows: ComputedTramo[];
  chambers: ChamberSummary[];
  totalLargoM: number;
  maxProfundidadM: number;
  alertCount: number;
  allNodeNames: string[];
}

const STORAGE_KEY = 'memoria_sanitaria_pendientes_v1';

export function normalizeNodeKey(name: string): string {
  return name.trim().toUpperCase().replace(/\s+/g, ' ');
}

export function getMedidaMinimaCamara(profundidad: number, tipo: TipoCamaraMedida): string {
  if (!Number.isFinite(profundidad) || profundidad <= 0) return '—';
  if (tipo === 'circular') {
    if (profundidad <= 1.0) return 'Ø 0,60 m';
    if (profundidad <= 2.0) return 'Ø 0,80 m';
    return 'Ø 1,00 m';
  }
  if (profundidad <= 1.0) return '0,60 × 0,60';
  if (profundidad <= 2.0) return '1,00 × 0,70';
  return '1,20 × 0,75';
}

export function createExamplePendientesState(): PendientesSheetState {
  return {
    titulo: 'Planilla de Pendientes y Cotas de Cámaras',
    nptDefault: 100.0,
    pendienteDefaultPct: 3.0,
    desnivelCamaraDefaultM: 0.02,
    tipoCamara: 'rectangular',
    tramos: [
      {
        id: 'tr-1',
        origen: 'Baño 1',
        cotaInicioManual: 99.9,
        destino: 'C.I. 1',
        largoM: 17.2,
        pendientePct: 3.0,
        ctManual: 100.0,
        desnivelCamaraM: 0.02,
        obs: 'OK',
      },
      {
        id: 'tr-2',
        origen: 'C.I. 1',
        cotaInicioManual: null,
        destino: 'C.I. 2',
        largoM: 3.7,
        pendientePct: 3.0,
        ctManual: 100.0,
        desnivelCamaraM: 0.02,
        obs: 'OK',
      },
      {
        id: 'tr-3',
        origen: 'Lavado',
        cotaInicioManual: 99.9,
        destino: 'C.C.J.',
        largoM: 6.3,
        pendientePct: 4.8,
        ctManual: 100.0,
        desnivelCamaraM: 0.02,
        obs: 'OK',
      },
      {
        id: 'tr-4',
        origen: 'Cocina',
        cotaInicioManual: 99.9,
        destino: 'C.I.G.',
        largoM: 10.0,
        pendientePct: 3.0,
        ctManual: 100.0,
        desnivelCamaraM: 0.02,
        obs: 'OK',
      },
      {
        id: 'tr-5',
        origen: 'C.I.G.',
        cotaInicioManual: null,
        destino: 'C.I. 3',
        largoM: 1.9,
        pendientePct: 10.0,
        ctManual: 100.0,
        desnivelCamaraM: 0.02,
        obs: 'OK',
      },
      {
        id: 'tr-6',
        origen: 'C.C.J.',
        cotaInicioManual: null,
        destino: 'C.I. 3',
        largoM: 2.9,
        pendientePct: 6.5,
        ctManual: 100.0,
        desnivelCamaraM: 0.02,
        obs: 'OK',
      },
      {
        id: 'tr-7',
        origen: 'C.I. 3',
        cotaInicioManual: null,
        destino: 'C.I. 2',
        largoM: 2.9,
        pendientePct: 4.0,
        ctManual: 100.0,
        desnivelCamaraM: 0.02,
        obs: '',
      },
      {
        id: 'tr-8',
        origen: 'C.I. 2',
        cotaInicioManual: null,
        destino: 'FOSA',
        largoM: 1.0,
        pendientePct: 3.0,
        ctManual: 100.0,
        desnivelCamaraM: 0.02,
        obs: '',
      },
      {
        id: 'tr-9',
        origen: 'FOSA',
        cotaInicioManual: null,
        destino: 'Cám. Rep.',
        largoM: 1.7,
        pendientePct: 3.0,
        ctManual: 100.0,
        desnivelCamaraM: 0.02,
        obs: '',
      },
      {
        id: 'tr-10',
        origen: 'Cám. Rep.',
        cotaInicioManual: null,
        destino: 'DREN',
        largoM: 1.3,
        pendientePct: 3.0,
        ctManual: 100.0,
        desnivelCamaraM: 0.02,
        obs: '',
      },
    ],
  };
}

export function createBlankPendientesState(): PendientesSheetState {
  return {
    titulo: 'Planilla de Pendientes y Cotas de Cámaras',
    nptDefault: 100.0,
    pendienteDefaultPct: 3.0,
    desnivelCamaraDefaultM: 0.02,
    tipoCamara: 'rectangular',
    tramos: [
      {
        id: `tr-${Date.now()}`,
        origen: 'Baño 1',
        cotaInicioManual: 99.9,
        destino: 'C.I. 1',
        largoM: 5.0,
        pendientePct: 3.0,
        ctManual: null,
        desnivelCamaraM: 0.02,
        obs: '',
      },
    ],
  };
}

export function hydratePendientesState(
  raw: unknown,
  fallback?: PendientesSheetState
): PendientesSheetState {
  const base = fallback ?? createExamplePendientesState();
  if (!raw || typeof raw !== 'object') return base;
  const parsed = raw as Partial<PendientesSheetState>;
  if (!Array.isArray(parsed.tramos)) return base;

  return {
    titulo:
      typeof parsed.titulo === 'string' && parsed.titulo.trim()
        ? parsed.titulo
        : base.titulo,
    nptDefault:
      typeof parsed.nptDefault === 'number' && Number.isFinite(parsed.nptDefault)
        ? parsed.nptDefault
        : 100.0,
    pendienteDefaultPct:
      typeof parsed.pendienteDefaultPct === 'number' && Number.isFinite(parsed.pendienteDefaultPct)
        ? parsed.pendienteDefaultPct
        : 3.0,
    desnivelCamaraDefaultM:
      typeof parsed.desnivelCamaraDefaultM === 'number' &&
      Number.isFinite(parsed.desnivelCamaraDefaultM)
        ? parsed.desnivelCamaraDefaultM
        : 0.02,
    tipoCamara: parsed.tipoCamara === 'circular' ? 'circular' : 'rectangular',
    tramos: parsed.tramos.map((t, idx) => ({
      id: typeof t?.id === 'string' && t.id ? t.id : `tr-${idx + 1}`,
      origen: typeof t?.origen === 'string' ? t.origen : '',
      cotaInicioManual:
        typeof t?.cotaInicioManual === 'number' && Number.isFinite(t.cotaInicioManual)
          ? t.cotaInicioManual
          : null,
      destino: typeof t?.destino === 'string' ? t.destino : '',
      largoM: typeof t?.largoM === 'number' && Number.isFinite(t.largoM) ? t.largoM : 0,
      pendientePct:
        typeof t?.pendientePct === 'number' && Number.isFinite(t.pendientePct)
          ? t.pendientePct
          : 3.0,
      ctManual:
        typeof t?.ctManual === 'number' && Number.isFinite(t.ctManual) ? t.ctManual : null,
      desnivelCamaraM:
        typeof t?.desnivelCamaraM === 'number' && Number.isFinite(t.desnivelCamaraM)
          ? t.desnivelCamaraM
          : 0.02,
      obs: typeof t?.obs === 'string' ? t.obs : '',
    })),
  };
}

export function loadLegacyPendientesState(): PendientesSheetState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return hydratePendientesState(parsed);
  } catch {
    return null;
  }
}

export function loadPendientesState(): PendientesSheetState {
  return loadLegacyPendientesState() ?? createExamplePendientesState();
}

export function savePendientesState(state: PendientesSheetState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

/**
 * Multi-pass fixed-point network solver:
 * - Resolves chamber CRS regardless of row ordering (even if a feeder branch is listed below).
 * - When multiple incoming pipes arrive at the same destination chamber, the governing CRS
 *   propagated downstream is the lowest (deepest) CRS among all incoming branches.
 * - Detects cycles gracefully so invalid loops never hang or produce NaN.
 */
export function solvePendientesNetwork(state: PendientesSheetState): PendientesNetworkResult {
  const defaultStart = Number((state.nptDefault - 0.1).toFixed(4));

  // Build adjacency for cycle detection (only for auto-linked edges)
  const incomingEdges = new Map<string, Set<string>>();
  for (const t of state.tramos) {
    const oKey = normalizeNodeKey(t.origen);
    const dKey = normalizeNodeKey(t.destino);
    if (oKey && dKey && t.cotaInicioManual === null) {
      if (!incomingEdges.has(dKey)) incomingEdges.set(dKey, new Set());
      incomingEdges.get(dKey)!.add(oKey);
    }
  }

  const cycleNodes = new Set<string>();
  const checkCycle = (start: string) => {
    const visited = new Set<string>();
    const stack = Array.from(incomingEdges.get(start) ?? []);
    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (curr === start) {
        cycleNodes.add(start);
        return;
      }
      if (visited.has(curr)) continue;
      visited.add(curr);
      for (const prev of incomingEdges.get(curr) ?? []) {
        stack.push(prev);
      }
    }
  };
  for (const node of incomingEdges.keys()) {
    checkCycle(node);
  }

  // Track which node keys are computed as destinations
  const destinationKeys = new Set<string>();
  const canonicalDisplayName = new Map<string, string>();
  for (const t of state.tramos) {
    const oKey = normalizeNodeKey(t.origen);
    const dKey = normalizeNodeKey(t.destino);
    if (oKey && !canonicalDisplayName.has(oKey)) canonicalDisplayName.set(oKey, t.origen.trim());
    if (dKey) {
      destinationKeys.add(dKey);
      if (!canonicalDisplayName.has(dKey)) canonicalDisplayName.set(dKey, t.destino.trim());
    }
  }

  // Fixed-point iteration: resolve governing (minimum) CRS for each destination chamber
  let chamberCrs = new Map<string, number>();
  const maxPasses = Math.min(30, Math.max(4, state.tramos.length + 2));

  for (let pass = 0; pass < maxPasses; pass++) {
    const nextCrs = new Map<string, number>();
    let changed = false;

    for (const t of state.tramos) {
      const oKey = normalizeNodeKey(t.origen);
      const dKey = normalizeNodeKey(t.destino);
      if (!dKey) continue;

      let cotaInicio: number;
      if (t.cotaInicioManual !== null && Number.isFinite(t.cotaInicioManual)) {
        cotaInicio = t.cotaInicioManual;
      } else if (oKey && !cycleNodes.has(oKey) && chamberCrs.has(oKey)) {
        cotaInicio = chamberCrs.get(oKey)!;
      } else {
        cotaInicio = defaultStart;
      }

      const slopeAbs = Math.abs(Number.isFinite(t.pendientePct) ? t.pendientePct : 0);
      const largo = Math.max(0, Number.isFinite(t.largoM) ? t.largoM : 0);
      const hTramo = -(largo * slopeAbs) / 100;
      const cre = cotaInicio + hTramo;
      const drop = Math.max(0, Number.isFinite(t.desnivelCamaraM) ? t.desnivelCamaraM : 0);
      const crs = cre - drop;

      const prev = nextCrs.get(dKey);
      if (prev === undefined || crs < prev) {
        nextCrs.set(dKey, crs);
      }
    }

    for (const [k, v] of nextCrs.entries()) {
      const old = chamberCrs.get(k);
      if (old === undefined || Math.abs(old - v) > 1e-6) {
        changed = true;
      }
    }
    chamberCrs = nextCrs;
    if (!changed) break;
  }

  // Compute detailed rows
  const rows: ComputedTramo[] = [];
  let totalLargoM = 0;
  let maxProfundidadM = 0;
  let alertCount = 0;

  const chamberAgg = new Map<
    string,
    {
      nombre: string;
      origenes: string[];
      tramosEntrantes: number;
      ct: number;
      creMin: number;
      creMax: number;
      crsMin: number;
    }
  >();

  state.tramos.forEach((tramo, index) => {
    const oKey = normalizeNodeKey(tramo.origen);
    const dKey = normalizeNodeKey(tramo.destino);
    const cicloDetectado = Boolean(dKey && cycleNodes.has(dKey));

    let cotaInicio: number;
    let cotaInicioFuente: 'auto' | 'manual' | 'npt';
    let origenVinculado: string | null = null;

    if (tramo.cotaInicioManual !== null && Number.isFinite(tramo.cotaInicioManual)) {
      cotaInicio = tramo.cotaInicioManual;
      cotaInicioFuente = 'manual';
    } else if (oKey && destinationKeys.has(oKey) && !cicloDetectado && chamberCrs.has(oKey)) {
      cotaInicio = chamberCrs.get(oKey)!;
      cotaInicioFuente = 'auto';
      origenVinculado = canonicalDisplayName.get(oKey) ?? tramo.origen.trim();
    } else {
      cotaInicio = defaultStart;
      cotaInicioFuente = 'npt';
    }

    const slopeAbs = Math.abs(Number.isFinite(tramo.pendientePct) ? tramo.pendientePct : 0);
    const pendienteEfectivaPct = -slopeAbs;
    const largo = Math.max(0, Number.isFinite(tramo.largoM) ? tramo.largoM : 0);
    const hTramo = -(largo * slopeAbs) / 100;
    const cre = cotaInicio + hTramo;
    const drop = Math.max(0, Number.isFinite(tramo.desnivelCamaraM) ? tramo.desnivelCamaraM : 0);
    const crs = cre - drop;
    const ct =
      tramo.ctManual !== null && Number.isFinite(tramo.ctManual)
        ? tramo.ctManual
        : state.nptDefault;
    const profundidad = ct - crs;
    const medidaMinima = getMedidaMinimaCamara(profundidad, state.tipoCamara);

    let alerta: string | null = null;
    let nivelAlerta: 'ok' | 'warn' | 'error' = 'ok';

    if (cicloDetectado) {
      alerta = 'Ciclo entre cámaras';
      nivelAlerta = 'error';
    } else if (profundidad <= 0) {
      alerta = 'Radier sobre terreno';
      nivelAlerta = 'error';
    } else if (slopeAbs < 1.0 && largo > 0) {
      alerta = 'Pendiente < 1%';
      nivelAlerta = 'warn';
    } else if (profundidad < 0.4) {
      alerta = 'Prof. < 0,40 m';
      nivelAlerta = 'warn';
    }

    if (nivelAlerta !== 'ok') alertCount++;
    totalLargoM += largo;
    if (profundidad > maxProfundidadM && profundidad < 50) {
      maxProfundidadM = profundidad;
    }

    rows.push({
      tramo,
      index,
      cotaInicio,
      cotaInicioFuente,
      origenVinculado,
      pendienteEfectivaPct,
      hTramo,
      ct,
      cre,
      crs,
      profundidad,
      medidaMinima,
      alerta,
      nivelAlerta,
      cicloDetectado,
    });

    if (dKey) {
      const existing = chamberAgg.get(dKey);
      const origenName = tramo.origen.trim() || '—';
      if (!existing) {
        chamberAgg.set(dKey, {
          nombre: tramo.destino.trim(),
          origenes: [origenName],
          tramosEntrantes: 1,
          ct,
          creMin: cre,
          creMax: cre,
          crsMin: crs,
        });
      } else {
        if (!existing.origenes.includes(origenName)) {
          existing.origenes.push(origenName);
        }
        existing.tramosEntrantes += 1;
        existing.creMin = Math.min(existing.creMin, cre);
        existing.creMax = Math.max(existing.creMax, cre);
        if (crs < existing.crsMin) {
          existing.crsMin = crs;
        }
        // Keep last non-default CT if provided
        if (tramo.ctManual !== null) {
          existing.ct = ct;
        }
      }
    }
  });

  const chambers: ChamberSummary[] = Array.from(chamberAgg.entries()).map(([key, c]) => {
    const profundidad = c.ct - c.crsMin;
    const medidaMinima = getMedidaMinimaCamara(profundidad, state.tipoCamara);
    let estado: 'ok' | 'warn' | 'error' = 'ok';
    let notaEstado = 'OK';
    if (profundidad <= 0) {
      estado = 'error';
      notaEstado = 'Revisar CT / radier';
    } else if (profundidad < 0.4) {
      estado = 'warn';
      notaEstado = 'Recubrimiento bajo (< 0,40 m)';
    } else if (c.tramosEntrantes > 1) {
      notaEstado = `${c.tramosEntrantes} acometidas`;
    }
    return {
      key,
      nombre: c.nombre,
      origenes: c.origenes,
      tramosEntrantes: c.tramosEntrantes,
      ct: c.ct,
      creMin: c.creMin,
      creMax: c.creMax,
      crsDefinitiva: c.crsMin,
      profundidad,
      medidaMinima,
      estado,
      notaEstado,
    };
  });

  const allNodeNames = Array.from(canonicalDisplayName.values());

  return {
    rows,
    chambers,
    totalLargoM,
    maxProfundidadM,
    alertCount,
    allNodeNames,
  };
}

export function fmtCoord(n: number, decimals = 2): string {
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(decimals).replace('.', ',');
}

export function buildPendientesTsv(
  state: PendientesSheetState,
  result: PendientesNetworkResult
): string {
  const headers = [
    'Origen',
    'Cota Inicio (m)',
    'Destino',
    'L Tramo (m)',
    'i Tramo (%)',
    'H Tramo (m)',
    'CT (m)',
    'CRE (m)',
    'Desnivel (m)',
    'CRS (m)',
    'Prof. (m)',
    'Medida Mín.',
    'Obs.',
  ];
  const lines = [headers.join('\t')];
  for (const r of result.rows) {
    lines.push(
      [
        r.tramo.origen,
        fmtCoord(r.cotaInicio, 2),
        r.tramo.destino,
        fmtCoord(r.tramo.largoM, 2),
        `${fmtCoord(r.pendienteEfectivaPct, 2)}%`,
        fmtCoord(r.hTramo, 2),
        fmtCoord(r.ct, 2),
        fmtCoord(r.cre, 2),
        fmtCoord(r.tramo.desnivelCamaraM, 2),
        fmtCoord(r.crs, 2),
        fmtCoord(r.profundidad, 2),
        r.medidaMinima,
        r.tramo.obs || (r.alerta ?? ''),
      ].join('\t')
    );
  }
  if (result.chambers.length > 0) {
    lines.push('');
    lines.push(`RESUMEN DE CÁMARAS (${state.tipoCamara === 'circular' ? 'Circular' : 'Rectangular'})`);
    lines.push(['Cámara', 'Acometidas desde', 'CT (m)', 'CRE (m)', 'CRS Def. (m)', 'Prof. (m)', 'Medida Mín.'].join('\t'));
    for (const c of result.chambers) {
      const creTxt =
        Math.abs(c.creMax - c.creMin) > 0.004
          ? `${fmtCoord(c.creMin, 2)} / ${fmtCoord(c.creMax, 2)}`
          : fmtCoord(c.creMin, 2);
      lines.push(
        [
          c.nombre,
          c.origenes.join(', '),
          fmtCoord(c.ct, 2),
          creTxt,
          fmtCoord(c.crsDefinitiva, 2),
          fmtCoord(c.profundidad, 2),
          c.medidaMinima,
        ].join('\t')
      );
    }
  }
  return lines.join('\n');
}

export function exportPendientesCsv(
  state: PendientesSheetState,
  result: PendientesNetworkResult
): void {
  const sep = ';';
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const headers = [
    'Origen',
    'Cota Inicio (m)',
    'Destino',
    'L Tramo (m)',
    'i Tramo (%)',
    'H Tramo (m)',
    'CT (m)',
    'CRE (m)',
    'Desnivel (m)',
    'CRS (m)',
    'Prof. (m)',
    'Medida Mín.',
    'Obs.',
  ];
  const rows = [headers.map(esc).join(sep)];
  for (const r of result.rows) {
    rows.push(
      [
        r.tramo.origen,
        fmtCoord(r.cotaInicio, 2),
        r.tramo.destino,
        fmtCoord(r.tramo.largoM, 2),
        `${fmtCoord(r.pendienteEfectivaPct, 2)}%`,
        fmtCoord(r.hTramo, 2),
        fmtCoord(r.ct, 2),
        fmtCoord(r.cre, 2),
        fmtCoord(r.tramo.desnivelCamaraM, 2),
        fmtCoord(r.crs, 2),
        fmtCoord(r.profundidad, 2),
        r.medidaMinima,
        r.tramo.obs || (r.alerta ?? ''),
      ]
        .map(esc)
        .join(sep)
    );
  }

  const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const slug = (state.titulo || 'PENDIENTES_CAMARAS')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .toUpperCase();
  a.href = url;
  a.download = `${slug}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportPendientesPdf(
  state: PendientesSheetState,
  result: PendientesNetworkResult
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'letter',
  });
  const pdfFont = await ensureCustomPdfFont(doc, 'narrow');

  const pageW = doc.internal.pageSize.getWidth();
  const marginX = 14;

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.text((state.titulo || 'CÁLCULO DE PENDIENTES Y COTAS DE CÁMARAS').toUpperCase(), marginX, 16);

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(60, 60, 60);
  doc.text(
    `NPT / CT ref.: ${fmtCoord(state.nptDefault, 2)} m  ·  Pendiente base: ${fmtCoord(
      state.pendienteDefaultPct,
      2
    )}%  ·  Desnivel cámara base: ${fmtCoord(state.desnivelCamaraDefaultM, 2)} m  ·  Longitud total: ${fmtCoord(
      result.totalLargoM,
      2
    )} m  ·  Cámaras: ${result.chambers.length}`,
    marginX,
    21.5
  );

  autoTable(doc, {
    startY: 26,
    margin: { left: marginX, right: marginX, top: 16, bottom: 16 },
    theme: 'grid',
    styles: {
      font: pdfFont,
      fontSize: 8.2,
      textColor: [0, 0, 0],
      fillColor: [255, 255, 255],
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
      cellPadding: { top: 1.4, bottom: 1.4, left: 1.8, right: 1.8 },
      halign: 'right',
      valign: 'middle',
    },
    headStyles: {
      font: pdfFont,
      fontStyle: 'bold',
      fillColor: [242, 244, 247],
      textColor: [0, 0, 0],
      halign: 'center',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 8 },
      1: { halign: 'left', cellWidth: 26 },
      2: { cellWidth: 19 },
      3: { halign: 'left', cellWidth: 26 },
      4: { cellWidth: 16 },
      5: { cellWidth: 16 },
      6: { cellWidth: 16 },
      7: { cellWidth: 16 },
      8: { cellWidth: 17 },
      9: { cellWidth: 14 },
      10: { cellWidth: 17 },
      11: { cellWidth: 16 },
      12: { halign: 'center', cellWidth: 21 },
      13: { halign: 'left' },
    },
    head: [
      [
        '#',
        'Origen',
        'Inicio Tramo',
        'Destino',
        'L (m)',
        'i (%)',
        'H (m)',
        'CT (m)',
        'CRE (m)',
        'Desn.',
        'CRS (m)',
        'Prof. (m)',
        'Med. Mín.',
        'Observaciones',
      ],
    ],
    body: result.rows.map((r) => [
      String(r.index + 1),
      r.tramo.origen || '—',
      fmtCoord(r.cotaInicio, 2),
      r.tramo.destino || '—',
      fmtCoord(r.tramo.largoM, 2),
      `${fmtCoord(r.pendienteEfectivaPct, 2)}%`,
      fmtCoord(r.hTramo, 2),
      fmtCoord(r.ct, 2),
      fmtCoord(r.cre, 2),
      fmtCoord(r.tramo.desnivelCamaraM, 2),
      fmtCoord(r.crs, 2),
      fmtCoord(r.profundidad, 2),
      r.medidaMinima,
      r.tramo.obs || (r.alerta ?? ''),
    ]),
  });

  if (result.chambers.length > 0) {
    const afterY =
      ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100) + 8;
    const startSummaryY = afterY > doc.internal.pageSize.getHeight() - 45 ? 20 : afterY;
    if (startSummaryY === 20) doc.addPage();

    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(10);
    doc.setTextColor(0, 0, 0);
    doc.text('RESUMEN DE CÁMARAS (COTAS DEFINITIVAS)', marginX, startSummaryY);

    autoTable(doc, {
      startY: startSummaryY + 3,
      margin: { left: marginX, right: marginX, top: 16, bottom: 16 },
      tableWidth: Math.min(200, pageW - marginX * 2),
      theme: 'grid',
      styles: {
        font: pdfFont,
        fontSize: 8.2,
        textColor: [0, 0, 0],
        fillColor: [255, 255, 255],
        lineColor: [0, 0, 0],
        lineWidth: 0.2,
        cellPadding: { top: 1.3, bottom: 1.3, left: 2.0, right: 2.0 },
        halign: 'right',
        valign: 'middle',
      },
      headStyles: {
        font: pdfFont,
        fontStyle: 'bold',
        fillColor: [242, 244, 247],
        textColor: [0, 0, 0],
        halign: 'center',
      },
      columnStyles: {
        0: { halign: 'left', fontStyle: 'bold' },
        1: { halign: 'left' },
        6: { halign: 'center' },
        7: { halign: 'left' },
      },
      head: [['Cámara', 'Acometidas desde', 'CT (m)', 'CRE (m)', 'CRS Def. (m)', 'Prof. (m)', 'Medida Mín.', 'Estado']],
      body: result.chambers.map((c) => {
        const creTxt =
          Math.abs(c.creMax - c.creMin) > 0.004
            ? `${fmtCoord(c.creMin, 2)} / ${fmtCoord(c.creMax, 2)}`
            : fmtCoord(c.creMin, 2);
        return [
          c.nombre,
          c.origenes.join(', '),
          fmtCoord(c.ct, 2),
          creTxt,
          fmtCoord(c.crsDefinitiva, 2),
          fmtCoord(c.profundidad, 2),
          c.medidaMinima,
          c.notaEstado,
        ];
      }),
    });
  }

  const slug = (state.titulo || 'PENDIENTES_CAMARAS')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .toUpperCase();
  doc.save(`${slug}.pdf`);
}
