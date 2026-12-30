import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Link2,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  buildPendientesTsv,
  createBlankPendientesState,
  createExamplePendientesState,
  exportPendientesCsv,
  exportPendientesPdf,
  fmtCoord,
  solvePendientesNetwork,
  type PendienteTramo,
  type PendientesSheetState,
  type TipoCamaraMedida,
} from '../lib/pendientesCalc';

function parseLocalizedNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function suggestNextDestination(currentDest: string): string {
  const m = currentDest.trim().match(/^(.*?)(\d+)$/);
  if (m) {
    return `${m[1]}${Number(m[2]) + 1}`;
  }
  return '';
}

interface DecimalCellProps {
  value: number | null;
  displayValue: number;
  decimals?: number;
  placeholder?: string;
  allowEmpty?: boolean;
  suffix?: string;
  title?: string;
  className?: string;
  onCommit: (val: number | null) => void;
}

function DecimalCellInput({
  value,
  displayValue,
  decimals = 2,
  placeholder,
  allowEmpty = false,
  suffix = '',
  title,
  className = '',
  onCommit,
}: DecimalCellProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const formatted = `${fmtCoord(displayValue, decimals)}${suffix}`;

  return (
    <input
      type="text"
      inputMode="decimal"
      title={title}
      placeholder={placeholder}
      value={editing ? draft : value === null && allowEmpty ? formatted : formatted}
      onFocus={(e) => {
        setEditing(true);
        setDraft(
          value !== null
            ? String(Number(value.toFixed(decimals))).replace('.', ',')
            : allowEmpty
            ? ''
            : String(Number(displayValue.toFixed(decimals))).replace('.', ',')
        );
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        const parsed = parseLocalizedNumber(next);
        if (parsed !== null) {
          onCommit(parsed);
        } else if (allowEmpty && next.trim() === '') {
          onCommit(null);
        }
      }}
      onBlur={() => {
        setEditing(false);
        const trimmed = draft.trim();
        if (!trimmed) {
          if (allowEmpty) onCommit(null);
          return;
        }
        const parsed = parseLocalizedNumber(trimmed);
        if (parsed !== null) {
          onCommit(parsed);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setEditing(false);
          e.currentTarget.blur();
        }
      }}
      className={`w-full bg-transparent text-right font-mono tabular-nums text-xs px-2 py-1.5 rounded-none focus:outline-none focus:bg-blue-50/70 focus:ring-1 focus:ring-inset focus:ring-slate-900 ${className}`}
    />
  );
}

interface PendientesWorkspaceProps {
  state: PendientesSheetState;
  onChange: (
    next: PendientesSheetState | ((prev: PendientesSheetState) => PendientesSheetState)
  ) => void;
}

export function PendientesWorkspace({ state, onChange: setState }: PendientesWorkspaceProps) {
  const [copied, setCopied] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const result = useMemo(() => solvePendientesNetwork(state), [state]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return result.rows;
    return result.rows.filter(
      (r) =>
        r.tramo.origen.toLowerCase().includes(q) ||
        r.tramo.destino.toLowerCase().includes(q) ||
        r.tramo.obs.toLowerCase().includes(q)
    );
  }, [result.rows, searchTerm]);

  const updateTramo = (id: string, patch: Partial<PendienteTramo>) => {
    setState((prev) => ({
      ...prev,
      tramos: prev.tramos.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  };

  const addTramoAfter = (afterIndex?: number, chainFrom?: PendienteTramo) => {
    const prevRow =
      chainFrom ??
      (afterIndex !== undefined ? state.tramos[afterIndex] : state.tramos[state.tramos.length - 1]);
    const newOrigen = chainFrom ? chainFrom.destino : prevRow?.destino || '';
    const newDestino = newOrigen ? suggestNextDestination(newOrigen) : 'C.I. 1';

    const newRow: PendienteTramo = {
      id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      origen: newOrigen,
      cotaInicioManual: null, // auto-chains to CRS of origen if it exists
      destino: newDestino,
      largoM: 3.0,
      pendientePct: state.pendienteDefaultPct,
      ctManual: prevRow ? prevRow.ctManual : null,
      desnivelCamaraM: state.desnivelCamaraDefaultM,
      obs: '',
    };

    setState((prev) => {
      if (afterIndex === undefined || afterIndex < 0 || afterIndex >= prev.tramos.length) {
        return { ...prev, tramos: [...prev.tramos, newRow] };
      }
      const next = [...prev.tramos];
      next.splice(afterIndex + 1, 0, newRow);
      return { ...prev, tramos: next };
    });
  };

  const addIndependentBranch = () => {
    const newRow: PendienteTramo = {
      id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      origen: `Recinto ${state.tramos.length + 1}`,
      cotaInicioManual: Number((state.nptDefault - 0.1).toFixed(2)),
      destino: '',
      largoM: 5.0,
      pendientePct: state.pendienteDefaultPct,
      ctManual: null,
      desnivelCamaraM: state.desnivelCamaraDefaultM,
      obs: '',
    };
    setState((prev) => ({ ...prev, tramos: [...prev.tramos, newRow] }));
  };

  const removeTramo = (id: string) => {
    setState((prev) => ({
      ...prev,
      tramos: prev.tramos.filter((t) => t.id !== id),
    }));
  };

  const moveTramo = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= state.tramos.length) return;
    setState((prev) => {
      const next = [...prev.tramos];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, tramos: next };
    });
  };

  const handleCopyTsv = async () => {
    try {
      const tsv = buildPendientesTsv(state, result);
      await navigator.clipboard.writeText(tsv);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback: export CSV if clipboard is blocked
      exportPendientesCsv(state, result);
    }
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportPendientesPdf(state, result);
    } finally {
      setExportingPdf(false);
    }
  };

  const applyDefaultsToEmptyCt = (newNpt: number) => {
    setState((prev) => ({
      ...prev,
      nptDefault: newNpt,
    }));
  };

  return (
    <div className="w-full flex-1 bg-[#F4F6F8] overflow-y-auto clean-scroll">
      <div className="w-full max-w-[1760px] mx-auto px-4 lg:px-6 py-5 space-y-5">
        {/* Top Title + Quiet Inline Metrics + Export Actions */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-3 border-b border-slate-200">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <input
                type="text"
                aria-label="Título de la planilla"
                value={state.titulo}
                onChange={(e) => setState((prev) => ({ ...prev, titulo: e.target.value }))}
                className="text-lg font-semibold tracking-tight text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-slate-900 focus:outline-none py-0.5 min-w-[280px] sm:min-w-[380px]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
              <span>
                <strong className="font-mono tabular-nums text-slate-900">{result.rows.length}</strong>{' '}
                tramos
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                <strong className="font-mono tabular-nums text-slate-900">
                  {result.chambers.length}
                </strong>{' '}
                cámaras destino
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                Longitud total:{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {fmtCoord(result.totalLargoM, 2)} m
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                Prof. máxima:{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {fmtCoord(result.maxProfundidadM, 2)} m
                </strong>
              </span>
              {result.alertCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {result.alertCount} {result.alertCount === 1 ? 'alerta' : 'alertas'}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyTsv}
              title="Copiar planilla lista para pegar en Excel / Google Sheets"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied ? 'Copiado para Excel' : 'Copiar para Excel'}
            </button>
            <button
              type="button"
              onClick={() => exportPendientesCsv(state, result)}
              title="Descargar archivo CSV compatible con Excel en español"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button
              type="button"
              disabled={exportingPdf || result.rows.length === 0}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#B91C1C] text-white hover:bg-[#991B1B] disabled:bg-slate-300 disabled:text-slate-500 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {exportingPdf ? 'Generando…' : 'Exportar PDF'}
            </button>
          </div>
        </div>

        {/* Global Defaults & Sheet Controls Bar */}
        <div className="bg-white border border-slate-200 rounded-md px-4 py-3 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                NPT / CT ref. (m)
              </label>
              <div className="w-24 border border-slate-300 rounded bg-white">
                <DecimalCellInput
                  value={state.nptDefault}
                  displayValue={state.nptDefault}
                  decimals={2}
                  onCommit={(v) => {
                    if (v !== null) applyDefaultsToEmptyCt(v);
                  }}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Pendiente base (%)
              </label>
              <div className="w-24 border border-slate-300 rounded bg-white">
                <DecimalCellInput
                  value={state.pendienteDefaultPct}
                  displayValue={state.pendienteDefaultPct}
                  decimals={2}
                  onCommit={(v) => {
                    if (v !== null) {
                      setState((prev) => ({ ...prev, pendienteDefaultPct: Math.abs(v) }));
                    }
                  }}
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Desnivel cámara (m)
              </label>
              <div className="w-24 border border-slate-300 rounded bg-white">
                <DecimalCellInput
                  value={state.desnivelCamaraDefaultM}
                  displayValue={state.desnivelCamaraDefaultM}
                  decimals={2}
                  onCommit={(v) => {
                    if (v !== null) {
                      setState((prev) => ({
                        ...prev,
                        desnivelCamaraDefaultM: Math.max(0, v),
                      }));
                    }
                  }}
                />
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-medium text-slate-600 mb-1">
                Medida mínima
              </span>
              <div className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded border border-slate-200">
                {(['rectangular', 'circular'] as TipoCamaraMedida[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setState((prev) => ({ ...prev, tipoCamara: t }))}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      state.tipoCamara === t
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t === 'rectangular' ? 'Rectangular' : 'Circular Ø'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Filtrar tramo / cámara
              </label>
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Ej: C.I. 2, FOSA…"
                className="w-40 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-900 focus:border-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => addTramoAfter()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Continuar red
            </button>
            <button
              type="button"
              onClick={addIndependentBranch}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Nuevo ramal
            </button>
            <button
              type="button"
              onClick={() => setState(createExamplePendientesState())}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap"
            >
              Cargar ejemplo
            </button>
            <button
              type="button"
              onClick={() => setState(createBlankPendientesState())}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 transition-colors whitespace-nowrap"
            >
              Limpiar
            </button>
          </div>
        </div>

        {/* Main Full-Width Spreadsheet */}
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-4 py-2 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">
              Planilla de tramos — Encadenamiento automático por cámara de origen
            </span>
            <span>
              Al escribir un <strong>Origen</strong> que ya fue calculado como <strong>Destino</strong>, su{' '}
              <strong>Cota Inicio</strong> toma automáticamente la <strong>CRS</strong> de salida (puedes sobreescribirla si lo necesitas).
            </span>
          </div>

          <datalist id="pendientes-node-list">
            {result.allNodeNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs min-w-[1160px]">
              <thead>
                <tr className="bg-slate-100/90 border-b border-slate-300 text-slate-700">
                  <th className="w-9 px-2 py-2 text-center font-semibold border-r border-slate-200">
                    #
                  </th>
                  <th className="min-w-[130px] px-2.5 py-2 text-left font-semibold border-r border-slate-200">
                    Origen
                  </th>
                  <th
                    className="w-[116px] px-2 py-2 text-right font-semibold border-r border-slate-200"
                    title="Cota de salida del origen / inicio del tramo (se hereda automáticamente si el origen existe como destino)"
                  >
                    Inicio Tramo (m)
                  </th>
                  <th className="min-w-[130px] px-2.5 py-2 text-left font-semibold border-r border-slate-200">
                    Destino (Cám.)
                  </th>
                  <th className="w-[82px] px-2 py-2 text-right font-semibold border-r border-slate-200">
                    L Tramo (m)
                  </th>
                  <th className="w-[84px] px-2 py-2 text-right font-semibold border-r border-slate-200">
                    i (%)
                  </th>
                  <th className="w-[78px] px-2 py-2 text-right font-semibold border-r border-slate-200 bg-slate-200/50">
                    H (m)
                  </th>
                  <th className="w-[86px] px-2 py-2 text-right font-semibold border-r border-slate-200">
                    CT (m)
                  </th>
                  <th className="w-[86px] px-2 py-2 text-right font-semibold border-r border-slate-200 bg-slate-200/50">
                    CRE (m)
                  </th>
                  <th
                    className="w-[76px] px-2 py-2 text-right font-semibold border-r border-slate-200"
                    title="Desnivel interno entre radier de entrada (CRE) y radier de salida (CRS)"
                  >
                    Desn. (m)
                  </th>
                  <th className="w-[86px] px-2 py-2 text-right font-semibold border-r border-slate-200 bg-slate-200/50">
                    CRS (m)
                  </th>
                  <th className="w-[82px] px-2 py-2 text-right font-semibold border-r border-slate-200 bg-slate-200/50">
                    Prof. (m)
                  </th>
                  <th className="w-[100px] px-2 py-2 text-center font-semibold border-r border-slate-200 bg-slate-200/50">
                    Med. Mín.
                  </th>
                  <th className="min-w-[140px] px-2.5 py-2 text-left font-semibold border-r border-slate-200">
                    Observaciones
                  </th>
                  <th className="w-[104px] px-2 py-2 text-center font-semibold">Acciones</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={15} className="px-4 py-10 text-center text-slate-500">
                      {state.tramos.length === 0 ? (
                        <div className="space-y-2">
                          <p>No hay tramos en la planilla.</p>
                          <button
                            type="button"
                            onClick={addIndependentBranch}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Agregar primer tramo
                          </button>
                        </div>
                      ) : (
                        'Ningún tramo coincide con el filtro ingresado.'
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const { tramo, index } = row;
                    const profColor =
                      row.nivelAlerta === 'error'
                        ? 'text-red-700 bg-red-50/70 font-semibold'
                        : row.nivelAlerta === 'warn'
                        ? 'text-amber-800 bg-amber-50/70 font-semibold'
                        : 'text-slate-900 bg-slate-50/70 font-medium';

                    return (
                      <tr
                        key={tramo.id}
                        className="hover:bg-slate-50/80 transition-colors group"
                      >
                        {/* # */}
                        <td className="px-2 py-1 text-center font-mono tabular-nums text-[11px] text-slate-400 border-r border-slate-200">
                          {index + 1}
                        </td>

                        {/* Origen */}
                        <td className="p-0 border-r border-slate-200">
                          <input
                            type="text"
                            list="pendientes-node-list"
                            value={tramo.origen}
                            placeholder="Ej: Baño 1 o C.I. 1"
                            onChange={(e) => updateTramo(tramo.id, { origen: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-transparent focus:outline-none focus:bg-blue-50/70 focus:ring-1 focus:ring-inset focus:ring-slate-900"
                          />
                        </td>

                        {/* Cota Inicio Tramo (auto-linked or manual) */}
                        <td
                          className={`p-0 border-r border-slate-200 ${
                            row.cotaInicioFuente === 'auto' ? 'bg-emerald-50/45' : ''
                          }`}
                        >
                          <div className="flex items-center">
                            {row.cotaInicioFuente === 'auto' && (
                              <span
                                title={`Automático: CRS de salida de ${row.origenVinculado}`}
                                className="pl-1.5 text-emerald-700 shrink-0"
                              >
                                <Link2 className="w-3 h-3" />
                              </span>
                            )}
                            {row.cotaInicioFuente === 'manual' && (
                              <button
                                type="button"
                                title="Volver a cota automática (heredar de origen o NPT)"
                                onClick={() =>
                                  updateTramo(tramo.id, { cotaInicioManual: null })
                                }
                                className="pl-1.5 text-slate-400 hover:text-slate-800 shrink-0"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                            <DecimalCellInput
                              value={tramo.cotaInicioManual}
                              displayValue={row.cotaInicio}
                              decimals={2}
                              allowEmpty
                              title={
                                row.cotaInicioFuente === 'auto'
                                  ? `Heredado automáticamente de ${row.origenVinculado} (${fmtCoord(row.cotaInicio, 2)} m). Haz clic para ingresar manual.`
                                  : row.cotaInicioFuente === 'manual'
                                  ? 'Cota manual. Haz clic en la flecha para volver a automático.'
                                  : `Cota inicial por defecto (NPT - 0,10 = ${fmtCoord(row.cotaInicio, 2)} m). Haz clic para editar.`
                              }
                              className={
                                row.cotaInicioFuente === 'auto'
                                  ? 'text-emerald-900 font-medium'
                                  : 'text-slate-900'
                              }
                              onCommit={(v) => updateTramo(tramo.id, { cotaInicioManual: v })}
                            />
                          </div>
                        </td>

                        {/* Destino */}
                        <td className="p-0 border-r border-slate-200">
                          <input
                            type="text"
                            list="pendientes-node-list"
                            value={tramo.destino}
                            placeholder="Ej: C.I. 1, FOSA"
                            onChange={(e) => updateTramo(tramo.id, { destino: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-transparent focus:outline-none focus:bg-blue-50/70 focus:ring-1 focus:ring-inset focus:ring-slate-900"
                          />
                        </td>

                        {/* L Tramo */}
                        <td className="p-0 border-r border-slate-200">
                          <DecimalCellInput
                            value={tramo.largoM}
                            displayValue={tramo.largoM}
                            decimals={2}
                            onCommit={(v) =>
                              updateTramo(tramo.id, { largoM: Math.max(0, v ?? 0) })
                            }
                          />
                        </td>

                        {/* i Tramo (%) */}
                        <td className="p-0 border-r border-slate-200">
                          <DecimalCellInput
                            value={tramo.pendientePct}
                            displayValue={row.pendienteEfectivaPct}
                            decimals={2}
                            suffix="%"
                            title="Pendiente del tramo en % (ingresa 3 o -3 para -3,00%)"
                            onCommit={(v) =>
                              updateTramo(tramo.id, { pendientePct: Math.abs(v ?? 0) })
                            }
                          />
                        </td>

                        {/* H Tramo (calc) */}
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-700 bg-slate-50/70 border-r border-slate-200">
                          {fmtCoord(row.hTramo, 2)}
                        </td>

                        {/* CT (Cota terreno) */}
                        <td className="p-0 border-r border-slate-200">
                          <DecimalCellInput
                            value={tramo.ctManual}
                            displayValue={row.ct}
                            decimals={2}
                            allowEmpty
                            title="Cota de terreno / tapa en destino (vacío = NPT de referencia)"
                            className={tramo.ctManual === null ? 'text-slate-500' : 'text-slate-900'}
                            onCommit={(v) => updateTramo(tramo.id, { ctManual: v })}
                          />
                        </td>

                        {/* CRE (calc) */}
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-900 bg-slate-50/70 border-r border-slate-200">
                          {fmtCoord(row.cre, 2)}
                        </td>

                        {/* Desnivel interno cámara */}
                        <td className="p-0 border-r border-slate-200">
                          <DecimalCellInput
                            value={tramo.desnivelCamaraM}
                            displayValue={tramo.desnivelCamaraM}
                            decimals={2}
                            title="Desnivel interno en cámara (estándar 0,02 m; 0,00 m para dren)"
                            className="text-slate-700"
                            onCommit={(v) =>
                              updateTramo(tramo.id, {
                                desnivelCamaraM: Math.max(0, v ?? 0),
                              })
                            }
                          />
                        </td>

                        {/* CRS (calc) */}
                        <td className="px-2 py-1.5 text-right font-mono tabular-nums font-semibold text-slate-900 bg-slate-50/70 border-r border-slate-200">
                          {fmtCoord(row.crs, 2)}
                        </td>

                        {/* Profundidad (calc) */}
                        <td
                          className={`px-2 py-1.5 text-right font-mono tabular-nums border-r border-slate-200 ${profColor}`}
                        >
                          {fmtCoord(row.profundidad, 2)}
                        </td>

                        {/* Medida mínima (calc) */}
                        <td className="px-2 py-1.5 text-center font-mono tabular-nums text-slate-800 bg-slate-50/70 border-r border-slate-200 whitespace-nowrap">
                          {row.medidaMinima}
                        </td>

                        {/* Observaciones + alerta */}
                        <td className="p-0 border-r border-slate-200">
                          <div className="flex items-center">
                            <input
                              type="text"
                              value={tramo.obs}
                              placeholder={row.alerta ?? 'OK'}
                              onChange={(e) => updateTramo(tramo.id, { obs: e.target.value })}
                              className={`w-full px-2.5 py-1.5 text-xs bg-transparent focus:outline-none focus:bg-blue-50/70 focus:ring-1 focus:ring-inset focus:ring-slate-900 ${
                                row.alerta && !tramo.obs
                                  ? row.nivelAlerta === 'error'
                                    ? 'placeholder:text-red-600'
                                    : 'placeholder:text-amber-700'
                                  : 'text-slate-800 placeholder:text-slate-300'
                              }`}
                            />
                          </div>
                        </td>

                        {/* Acciones fila */}
                        <td className="px-1.5 py-1 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => addTramoAfter(index, tramo)}
                              title={`Continuar tramo desde ${tramo.destino || 'esta cámara'}`}
                              className="p-1 rounded text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                            >
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => moveTramo(index, -1)}
                              title="Subir fila"
                              className="p-1 rounded text-slate-400 hover:text-slate-800 disabled:opacity-25 transition-colors"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={index === state.tramos.length - 1}
                              onClick={() => moveTramo(index, 1)}
                              title="Bajar fila"
                              className="p-1 rounded text-slate-400 hover:text-slate-800 disabled:opacity-25 transition-colors"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeTramo(tramo.id)}
                              title="Eliminar tramo"
                              className="p-1 rounded text-slate-400 hover:text-red-700 hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Consolidated Chambers Summary Table (ALC_RESUMEN CAMARAS) */}
        {result.chambers.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800">
                Resumen de cámaras (cotas definitivas para rotulado en plano)
              </span>
              <span className="text-slate-500">
                Si llegan varios ramales a una misma cámara, la CRS definitiva corresponde a la cota más profunda.
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs min-w-[780px]">
                <thead>
                  <tr className="bg-slate-100/80 border-b border-slate-200 text-slate-700">
                    <th className="px-3 py-2 text-left font-semibold border-r border-slate-200">
                      Cámara
                    </th>
                    <th className="px-3 py-2 text-left font-semibold border-r border-slate-200">
                      Acometidas desde
                    </th>
                    <th className="px-3 py-2 text-right font-semibold border-r border-slate-200">
                      CT (m)
                    </th>
                    <th className="px-3 py-2 text-right font-semibold border-r border-slate-200">
                      CRE (m)
                    </th>
                    <th className="px-3 py-2 text-right font-semibold border-r border-slate-200">
                      CRS Def. (m)
                    </th>
                    <th className="px-3 py-2 text-right font-semibold border-r border-slate-200">
                      Prof. (m)
                    </th>
                    <th className="px-3 py-2 text-center font-semibold border-r border-slate-200">
                      Medida Mín.
                    </th>
                    <th className="px-3 py-2 text-left font-semibold">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {result.chambers.map((c) => {
                    const creLabel =
                      Math.abs(c.creMax - c.creMin) > 0.004
                        ? `${fmtCoord(c.creMin, 2)} / ${fmtCoord(c.creMax, 2)}`
                        : fmtCoord(c.creMin, 2);
                    return (
                      <tr key={c.key} className="hover:bg-slate-50/80">
                        <td className="px-3 py-2 font-semibold text-slate-900 border-r border-slate-200">
                          {c.nombre}
                        </td>
                        <td className="px-3 py-2 text-slate-600 border-r border-slate-200">
                          {c.origenes.join(', ')}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800 border-r border-slate-200">
                          {fmtCoord(c.ct, 2)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-800 border-r border-slate-200">
                          {creLabel}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-slate-900 border-r border-slate-200">
                          {fmtCoord(c.crsDefinitiva, 2)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono tabular-nums font-semibold border-r border-slate-200 ${
                            c.estado === 'error'
                              ? 'text-red-700'
                              : c.estado === 'warn'
                              ? 'text-amber-700'
                              : 'text-slate-900'
                          }`}
                        >
                          {fmtCoord(c.profundidad, 2)}
                        </td>
                        <td className="px-3 py-2 text-center font-mono tabular-nums text-slate-800 border-r border-slate-200">
                          {c.medidaMinima}
                        </td>
                        <td
                          className={`px-3 py-2 font-medium ${
                            c.estado === 'error'
                              ? 'text-red-700'
                              : c.estado === 'warn'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {c.notaEstado}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
