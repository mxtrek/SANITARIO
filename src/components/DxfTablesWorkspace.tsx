import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Download,
  Grid,
  Maximize2,
  Minimize2,
  RotateCcw,
  SlidersHorizontal,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  buildDxfFileName,
  buildDxfScene,
  computeAutoFitColWidths,
  createDefaultDxfSettings,
  downloadDxfFile,
  type DxfExportSettings,
  type DxfLayoutMode,
  type PlacedDxfTable,
} from '../lib/dxfExport';
import type { ProjectData } from '../lib/types';

interface DxfTablesWorkspaceProps {
  project: ProjectData;
  settings: DxfExportSettings;
  onChangeSettings: (
    next: DxfExportSettings | ((prev: DxfExportSettings) => DxfExportSettings)
  ) => void;
}

interface NumberSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}

function NumberSlider({
  label,
  value,
  min,
  max,
  step,
  unit = 'u',
  onChange,
}: NumberSliderProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-700 font-medium">{label}</span>
        <div className="flex items-center gap-1">
          <input
            type="number"
            value={Number(value.toFixed(2))}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) {
                onChange(Math.min(max, Math.max(min, v)));
              }
            }}
            className="w-16 px-1.5 py-0.5 text-right text-xs font-mono tabular-nums bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-900"
          />
          <span className="text-[11px] text-slate-400 font-mono w-3">{unit}</span>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 accent-slate-900 cursor-pointer"
      />
    </div>
  );
}

export function DxfTablesWorkspace({
  project,
  settings,
  onChangeSettings,
}: DxfTablesWorkspaceProps) {
  const scene = useMemo(() => buildDxfScene(project, settings), [project, settings]);

  const [selectedTableId, setSelectedTableId] = useState<string>('tabla2');
  const [showGrid, setShowGrid] = useState(true);
  const [showRowsPanel, setShowRowsPanel] = useState(false);

  // CAD viewport transform: pixels per CAD unit + pan offset in pixels
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState<number>(3.4);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 36, y: 36 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ mx: number; my: number; px: number; py: number } | null>(null);

  // Direct column-border drag handle state on the CAD canvas
  const [colDrag, setColDrag] = useState<{
    tableId: string;
    colIndex: number;
    startClientX: number;
    startWidth: number;
  } | null>(null);

  // Direct row-border drag handle state on the CAD canvas
  const [rowDrag, setRowDrag] = useState<{
    tableId: string;
    rowIndex: number;
    startClientY: number;
    startHeight: number;
  } | null>(null);

  // Ensure selectedTableId always points to an existing table
  const selectedTable: PlacedDxfTable | undefined = useMemo(() => {
    return (
      scene.tables.find((t) => t.spec.id === selectedTableId) ??
      scene.enabledTables[0] ??
      scene.tables[0]
    );
  }, [scene, selectedTableId]);

  useEffect(() => {
    if (selectedTable && selectedTable.spec.id !== selectedTableId) {
      setSelectedTableId(selectedTable.spec.id);
    }
  }, [selectedTable, selectedTableId]);

  const fitViewToBounds = (
    targetBounds?: { minX: number; minY: number; maxX: number; maxY: number }
  ) => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const b = targetBounds ?? scene.bounds;
    const bw = Math.max(10, b.maxX - b.minX);
    const bh = Math.max(10, b.maxY - b.minY);
    const padPx = 48;
    const fitScale = Math.min(
      (rect.width - padPx * 2) / bw,
      (rect.height - padPx * 2) / bh
    );
    const clampedScale = Math.max(0.8, Math.min(18, Number(fitScale.toFixed(2))));
    // In SVG screen coordinates, CAD (x, y) maps to:
    // sx = x * scale + pan.x
    // sy = -y * scale + pan.y
    const cxCad = (b.minX + b.maxX) / 2;
    const cyCad = (b.minY + b.maxY) / 2;
    setScale(clampedScale);
    setPan({
      x: rect.width / 2 - cxCad * clampedScale,
      y: rect.height / 2 + cyCad * clampedScale,
    });
  };

  // Initial fit once viewport mounts
  const hasAutoFitRef = useRef(false);
  useEffect(() => {
    if (hasAutoFitRef.current) return;
    const id = window.requestAnimationFrame(() => {
      fitViewToBounds();
      hasAutoFitRef.current = true;
    });
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Handle mouse drag for panning, column width resize, or row height resize
  useEffect(() => {
    if (!isPanning && !colDrag && !rowDrag) return;

    const onMove = (e: PointerEvent) => {
      if (isPanning && panStartRef.current) {
        const dx = e.clientX - panStartRef.current.mx;
        const dy = e.clientY - panStartRef.current.my;
        setPan({
          x: panStartRef.current.px + dx,
          y: panStartRef.current.py + dy,
        });
      } else if (colDrag) {
        const dxCad = (e.clientX - colDrag.startClientX) / scale;
        const nextW = Math.max(6, Math.min(160, Math.round((colDrag.startWidth + dxCad) * 2) / 2));
        const target = scene.tables.find((t) => t.spec.id === colDrag.tableId);
        if (!target) return;
        onChangeSettings((prev) => {
          const existing = prev.tableOverrides[colDrag.tableId] ?? {};
          const nextCols = [...(existing.colWidths ?? target.colWidths)];
          nextCols[colDrag.colIndex] = nextW;
          return {
            ...prev,
            tableOverrides: {
              ...prev.tableOverrides,
              [colDrag.tableId]: { ...existing, colWidths: nextCols },
            },
          };
        });
      } else if (rowDrag) {
        const dyCad = (e.clientY - rowDrag.startClientY) / scale;
        const nextH = Math.max(3, Math.min(35, Math.round((rowDrag.startHeight + dyCad) * 2) / 2));
        onChangeSettings((prev) => {
          const existing = prev.tableOverrides[rowDrag.tableId] ?? {};
          return {
            ...prev,
            tableOverrides: {
              ...prev.tableOverrides,
              [rowDrag.tableId]: {
                ...existing,
                rowHeights: {
                  ...(existing.rowHeights ?? {}),
                  [rowDrag.rowIndex]: nextH,
                },
              },
            },
          };
        });
      }
    };

    const onUp = () => {
      setIsPanning(false);
      panStartRef.current = null;
      setColDrag(null);
      setRowDrag(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [isPanning, colDrag, rowDrag, scale, scene.tables, onChangeSettings]);

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
    const nextScale = Math.max(0.8, Math.min(20, Number((scale * factor).toFixed(3))));
    const ratio = nextScale / scale;
    setScale(nextScale);
    setPan({
      x: mx - (mx - pan.x) * ratio,
      y: my - (my - pan.y) * ratio,
    });
  };

  const zoomAroundCenter = (factor: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const nextScale = Math.max(0.8, Math.min(20, Number((scale * factor).toFixed(3))));
    const ratio = nextScale / scale;
    setScale(nextScale);
    setPan({
      x: cx - (cx - pan.x) * ratio,
      y: cy - (cy - pan.y) * ratio,
    });
  };

  const toggleTableEnabled = (tableId: string, nextEnabled: boolean) => {
    onChangeSettings((prev) => ({
      ...prev,
      tableOverrides: {
        ...prev.tableOverrides,
        [tableId]: {
          ...(prev.tableOverrides[tableId] ?? {}),
          enabled: nextEnabled,
        },
      },
    }));
  };

  const handleEnableAll = () => {
    onChangeSettings((prev) => {
      const nextOv = { ...prev.tableOverrides };
      for (const t of scene.tables) {
        nextOv[t.spec.id] = { ...(nextOv[t.spec.id] ?? {}), enabled: true };
      }
      return { ...prev, tableOverrides: nextOv };
    });
  };

  const handleAutoFitTable = (table: PlacedDxfTable) => {
    const fitCols = computeAutoFitColWidths(table.spec, settings);
    onChangeSettings((prev) => ({
      ...prev,
      tableOverrides: {
        ...prev.tableOverrides,
        [table.spec.id]: {
          ...(prev.tableOverrides[table.spec.id] ?? {}),
          colWidths: fitCols,
          rowHeights: undefined,
        },
      },
    }));
  };

  const handleAutoFitAll = () => {
    onChangeSettings((prev) => {
      const nextOv = { ...prev.tableOverrides };
      for (const t of scene.tables) {
        nextOv[t.spec.id] = {
          ...(nextOv[t.spec.id] ?? {}),
          colWidths: computeAutoFitColWidths(t.spec, prev),
          rowHeights: undefined,
        };
      }
      return { ...prev, tableOverrides: nextOv };
    });
  };

  const updateColumnWidth = (table: PlacedDxfTable, colIndex: number, nextW: number) => {
    const clamped = Math.max(6, Math.min(160, Number(nextW.toFixed(1))));
    onChangeSettings((prev) => {
      const existing = prev.tableOverrides[table.spec.id] ?? {};
      const cols = [...(existing.colWidths ?? table.colWidths)];
      cols[colIndex] = clamped;
      return {
        ...prev,
        tableOverrides: {
          ...prev.tableOverrides,
          [table.spec.id]: { ...existing, colWidths: cols },
        },
      };
    });
  };

  const updateRowHeight = (table: PlacedDxfTable, rowIndex: number, nextH: number) => {
    const clamped = Math.max(3, Math.min(35, Number(nextH.toFixed(1))));
    onChangeSettings((prev) => {
      const existing = prev.tableOverrides[table.spec.id] ?? {};
      return {
        ...prev,
        tableOverrides: {
          ...prev.tableOverrides,
          [table.spec.id]: {
            ...existing,
            rowHeights: {
              ...(existing.rowHeights ?? {}),
              [rowIndex]: clamped,
            },
          },
        },
      };
    });
  };

  const resetTableRowHeights = (tableId: string) => {
    onChangeSettings((prev) => {
      const existing = prev.tableOverrides[tableId];
      if (!existing) return prev;
      const nextExisting = { ...existing };
      delete nextExisting.rowHeights;
      return {
        ...prev,
        tableOverrides: {
          ...prev.tableOverrides,
          [tableId]: nextExisting,
        },
      };
    });
  };

  const handleDownloadAll = () => {
    if (scene.enabledTables.length === 0) return;
    downloadDxfFile(scene, buildDxfFileName(project));
  };

  const handleDownloadSingle = (table: PlacedDxfTable) => {
    const singleScene = buildDxfScene(project, settings, table.spec.id);
    const slug = table.spec.shortName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toUpperCase();
    downloadDxfFile(singleScene, buildDxfFileName(project, slug));
  };

  const zoomPercent = Math.round((scale / 3.4) * 100);

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 lg:h-[calc(100vh-96px)] bg-[#F4F6F8]">
      {/* Left Configuration Sidebar */}
      <aside className="w-full lg:w-[375px] xl:w-[400px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 overflow-y-auto clean-scroll">
        <div className="p-5 space-y-6">
          {/* Header & Primary Export */}
          <div className="space-y-2 pb-4 border-b border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-base font-semibold text-slate-900 tracking-tight">
                Tablas de Memoria en DXF
              </h1>
              <button
                type="button"
                onClick={() => onChangeSettings(createDefaultDxfSettings())}
                title="Restablecer anchos, filas y bordes por defecto"
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restablecer
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Líneas en <strong className="font-mono text-slate-800">Color 8</strong> y textos
              centrados en <strong className="font-mono text-slate-800">Blanco</strong> listos para
              abrir en AutoCAD y copiar al plano.
            </p>
          </div>

          {/* 1. Tables Included in the Combined DXF */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-900">
                Tablas incluidas ({scene.enabledTables.length}/{scene.tables.length})
              </h2>
              <div className="flex items-center gap-2.5 text-xs">
                <button
                  type="button"
                  onClick={handleEnableAll}
                  className="text-slate-600 hover:text-slate-900 font-medium whitespace-nowrap"
                >
                  Activar todas
                </button>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <button
                  type="button"
                  onClick={handleAutoFitAll}
                  className="text-slate-600 hover:text-slate-900 font-medium whitespace-nowrap"
                >
                  Autoajustar todas
                </button>
              </div>
            </div>

            <div className="border border-slate-200 rounded-md divide-y divide-slate-200">
              {scene.tables.map((t) => {
                const isSelected = selectedTable?.spec.id === t.spec.id;
                return (
                  <div
                    key={t.spec.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                      isSelected ? 'bg-slate-100/90' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleTableEnabled(t.spec.id, !t.enabled)}
                      aria-label={`${t.enabled ? 'Quitar' : 'Incluir'} ${t.spec.shortName}`}
                      className="text-slate-700 hover:text-slate-900 shrink-0"
                    >
                      {t.enabled ? (
                        <CheckSquare className="w-4 h-4 text-slate-900" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTableId(t.spec.id);
                        if (t.enabled) {
                          fitViewToBounds({
                            minX: t.x,
                            maxX: t.x + t.width,
                            minY: t.yTop - t.height,
                            maxY: t.yTop,
                          });
                        }
                      }}
                      className="flex-1 text-left min-w-0"
                    >
                      <div
                        className={`truncate ${
                          isSelected
                            ? 'font-semibold text-slate-900'
                            : t.enabled
                            ? 'font-medium text-slate-800'
                            : 'text-slate-400 line-through'
                        }`}
                      >
                        {t.spec.shortName}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {t.width.toFixed(1)} × {t.height.toFixed(1)} u · {t.spec.rows.length} filas
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownloadSingle(t)}
                      title={`Descargar solo ${t.spec.shortName} en DXF`}
                      className="p-1.5 text-slate-400 hover:text-slate-900 rounded hover:bg-slate-200/70 transition-colors shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 2. Global Geometry, Row Heights & Border Padding */}
          <section className="space-y-3.5 pt-4 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                Bordes, filas y distribución
              </h2>
            </div>

            {/* Layout Mode Segmented Control */}
            <div className="space-y-1">
              <div className="text-xs font-medium text-slate-700">Orden en el archivo DXF</div>
              <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded-md">
                {(
                  [
                    { id: 'grid2', label: '2 columnas' },
                    { id: 'horizontal', label: 'En fila' },
                    { id: 'vertical', label: 'Vertical' },
                  ] as Array<{ id: DxfLayoutMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChangeSettings((prev) => ({ ...prev, layoutMode: opt.id }))
                    }
                    className={`py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      settings.layoutMode === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <NumberSlider
              label="Altura de texto"
              value={settings.textHeight}
              min={1.0}
              max={6.0}
              step={0.1}
              onChange={(v) => onChangeSettings((prev) => ({ ...prev, textHeight: v }))}
            />
            <NumberSlider
              label="Espacio borde horizontal"
              value={settings.paddingX}
              min={0.2}
              max={8.0}
              step={0.2}
              onChange={(v) => onChangeSettings((prev) => ({ ...prev, paddingX: v }))}
            />
            <NumberSlider
              label="Espacio borde vertical"
              value={settings.paddingY}
              min={0.2}
              max={6.0}
              step={0.2}
              onChange={(v) => onChangeSettings((prev) => ({ ...prev, paddingY: v }))}
            />
            <NumberSlider
              label="Alto de fila base"
              value={settings.rowHeight}
              min={3.0}
              max={16.0}
              step={0.2}
              onChange={(v) => onChangeSettings((prev) => ({ ...prev, rowHeight: v }))}
            />
            <NumberSlider
              label="Alto de fila título"
              value={settings.headerRowHeight}
              min={3.5}
              max={18.0}
              step={0.2}
              onChange={(v) => onChangeSettings((prev) => ({ ...prev, headerRowHeight: v }))}
            />
            <NumberSlider
              label="Separación entre tablas"
              value={settings.tableGap}
              min={4}
              max={50}
              step={1}
              onChange={(v) => onChangeSettings((prev) => ({ ...prev, tableGap: v }))}
            />
          </section>

          {/* 3. Selected Table Column Widths & Individual Row Heights */}
          {selectedTable && (
            <section className="space-y-3.5 pt-4 border-t border-slate-200">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-xs font-semibold text-slate-900 truncate">
                    Columnas: {selectedTable.spec.shortName}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    También puedes arrastrar las líneas celestes sobre la vista previa.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleAutoFitTable(selectedTable)}
                  className="px-2 py-1 text-[11px] font-medium rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Autoajustar
                </button>
              </div>

              <div className="space-y-2.5">
                {selectedTable.colWidths.map((w, colIdx) => (
                  <NumberSlider
                    key={`${selectedTable.spec.id}-col-${colIdx}`}
                    label={selectedTable.spec.colLabels[colIdx] || `Columna ${colIdx + 1}`}
                    value={w}
                    min={6}
                    max={120}
                    step={0.5}
                    onChange={(nextW) => updateColumnWidth(selectedTable, colIdx, nextW)}
                  />
                ))}
              </div>

              {/* Per-Row Heights Toggle */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRowsPanel((v) => !v)}
                    className="text-xs font-semibold text-slate-800 hover:text-slate-950"
                  >
                    {showRowsPanel ? 'Ocultar' : 'Ajustar'} alto por fila ({selectedTable.rowHeights.length})
                  </button>
                  {settings.tableOverrides[selectedTable.spec.id]?.rowHeights && (
                    <button
                      type="button"
                      onClick={() => resetTableRowHeights(selectedTable.spec.id)}
                      className="text-[11px] text-slate-500 hover:text-slate-900"
                    >
                      Igualar filas
                    </button>
                  )}
                </div>

                {showRowsPanel && (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1 clean-scroll">
                    {selectedTable.rowHeights.map((h, rIdx) => (
                      <div
                        key={`${selectedTable.spec.id}-row-${rIdx}`}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-slate-600 truncate">
                          {rIdx + 1}. {selectedTable.spec.rows[rIdx]?.label || `Fila ${rIdx + 1}`}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            value={Number(h.toFixed(1))}
                            min={3}
                            max={35}
                            step={0.5}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              if (Number.isFinite(val)) {
                                updateRowHeight(selectedTable, rIdx, val);
                              }
                            }}
                            className="w-16 px-1.5 py-0.5 text-right text-xs font-mono tabular-nums bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-slate-900"
                          />
                          <span className="text-[11px] text-slate-400 font-mono">u</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      </aside>

      {/* Right Dominant AutoCAD Model Space Preview */}
      <section className="flex-1 min-w-0 flex flex-col bg-[#14181F] min-h-[540px]">
        {/* CAD Preview Toolbar */}
        <div className="bg-[#1B212B] border-b border-slate-800 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-200">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-slate-300">
            <span className="font-semibold text-white">Vista previa DXF</span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="font-mono tabular-nums">
              {scene.enabledTables.length} {scene.enabledTables.length === 1 ? 'tabla' : 'tablas'}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="font-mono tabular-nums">
              {scene.lines.length} líneas (Color 8)
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="font-mono tabular-nums">
              {scene.texts.length} textos (Blanco)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              title="Mostrar u ocultar grilla CAD de referencia"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap ${
                showGrid
                  ? 'border-slate-600 bg-slate-800 text-white'
                  : 'border-slate-700 bg-transparent text-slate-400 hover:text-white'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              Grilla
            </button>

            <div className="inline-flex items-center border border-slate-700 rounded bg-[#14181F]">
              <button
                type="button"
                onClick={() => zoomAroundCenter(1 / 1.2)}
                aria-label="Alejar vista previa DXF"
                className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-mono tabular-nums text-[11px] text-slate-200 min-w-[46px] text-center">
                {zoomPercent}%
              </span>
              <button
                type="button"
                onClick={() => zoomAroundCenter(1.2)}
                aria-label="Acercar vista previa DXF"
                className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => fitViewToBounds()}
              title="Encuadrar todas las tablas en pantalla"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-700 bg-transparent text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              Encuadrar
            </button>

            {selectedTable && selectedTable.enabled && (
              <button
                type="button"
                onClick={() =>
                  fitViewToBounds({
                    minX: selectedTable.x,
                    maxX: selectedTable.x + selectedTable.width,
                    minY: selectedTable.yTop - selectedTable.height,
                    maxY: selectedTable.yTop,
                  })
                }
                title="Enfocar solo la tabla seleccionada"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-700 bg-transparent text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Enfocar tabla
              </button>
            )}

            <button
              type="button"
              disabled={scene.enabledTables.length === 0}
              onClick={handleDownloadAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded text-xs font-semibold bg-[#B91C1C] text-white hover:bg-[#991B1B] disabled:bg-slate-700 disabled:text-slate-400 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar DXF ({scene.enabledTables.length})
            </button>
          </div>
        </div>

        {/* Interactive CAD SVG Viewport */}
        <div
          ref={viewportRef}
          onWheel={handleWheelZoom}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            setIsPanning(true);
            panStartRef.current = {
              mx: e.clientX,
              my: e.clientY,
              px: pan.x,
              py: pan.y,
            };
          }}
          className={`relative flex-1 overflow-hidden select-none ${
            isPanning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {scene.enabledTables.length === 0 ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 text-slate-400 text-sm gap-3">
              <p>Activa al menos una tabla en el panel izquierdo para generar el archivo DXF.</p>
              <button
                type="button"
                onClick={handleEnableAll}
                className="px-3.5 py-1.5 rounded text-xs font-semibold bg-white text-slate-900 hover:bg-slate-200"
              >
                Activar todas las tablas
              </button>
            </div>
          ) : (
            <svg className="w-full h-full block" role="img" aria-label="Previsualización CAD del archivo DXF">
              {showGrid && (
                <defs>
                  <pattern
                    id="cad-grid-minor"
                    width={10 * scale}
                    height={10 * scale}
                    patternUnits="userSpaceOnUse"
                    patternTransform={`translate(${pan.x % (10 * scale)}, ${pan.y % (10 * scale)})`}
                  >
                    <path
                      d={`M ${10 * scale} 0 L 0 0 0 ${10 * scale}`}
                      fill="none"
                      stroke="#1F2733"
                      strokeWidth="1"
                    />
                  </pattern>
                  <pattern
                    id="cad-grid-major"
                    width={50 * scale}
                    height={50 * scale}
                    patternUnits="userSpaceOnUse"
                    patternTransform={`translate(${pan.x % (50 * scale)}, ${pan.y % (50 * scale)})`}
                  >
                    <rect width={50 * scale} height={50 * scale} fill="url(#cad-grid-minor)" />
                    <path
                      d={`M ${50 * scale} 0 L 0 0 0 ${50 * scale}`}
                      fill="none"
                      stroke="#273142"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>
              )}

              {showGrid && <rect width="100%" height="100%" fill="url(#cad-grid-major)" />}

              {/* Transform group: SVG (x, -y) scaled & panned */}
              <g transform={`translate(${pan.x}, ${pan.y}) scale(${scale})`}>
                {/* Origin axes indicator (non-exported subtle CAD UCS reference) */}
                {showGrid && (
                  <g opacity={0.45}>
                    <line x1={-6} y1={0} x2={12} y2={0} stroke="#EF4444" strokeWidth={1 / scale} />
                    <line x1={0} y1={6} x2={0} y2={-12} stroke="#22C55E" strokeWidth={1 / scale} />
                  </g>
                )}

                {/* Clickable hit area + non-exported table label & selection outline */}
                {scene.enabledTables.map((t) => {
                  const isSel = selectedTable?.spec.id === t.spec.id;
                  const topY = -t.yTop;
                  return (
                    <g key={`box-${t.spec.id}`}>
                      <rect
                        x={t.x}
                        y={topY}
                        width={t.width}
                        height={t.height}
                        fill="transparent"
                        className="cursor-pointer"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedTableId(t.spec.id);
                        }}
                      />
                      {/* Subtle label above table in preview only */}
                      <text
                        x={t.x}
                        y={topY - 2.2}
                        fill={isSel ? '#38BDF8' : '#64748B'}
                        fontSize={Math.max(1.8, 10 / scale)}
                        fontFamily="IBM Plex Mono, monospace"
                        style={{ pointerEvents: 'none' }}
                      >
                        {t.spec.shortName} ({t.width.toFixed(1)} × {t.height.toFixed(1)})
                      </text>
                      {isSel && (
                        <rect
                          x={t.x - 1.2}
                          y={topY - 1.2}
                          width={t.width + 2.4}
                          height={t.height + 2.4}
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth={1.2 / scale}
                          strokeDasharray={`${4 / scale} ${3 / scale}`}
                          style={{ pointerEvents: 'none' }}
                        />
                      )}
                    </g>
                  );
                })}

                {/* Exact DXF LINE entities: ACI Color 8 = #808080 */}
                <g stroke="#808080" strokeWidth={Math.max(0.28, 1.15 / scale)} strokeLinecap="square">
                  {scene.lines.map((l, idx) => (
                    <line
                      key={idx}
                      x1={l.x1}
                      y1={-l.y1}
                      x2={l.x2}
                      y2={-l.y2}
                    />
                  ))}
                </g>

                {/* Exact DXF TEXT entities: ACI Color 7 = #FFFFFF, middle-center */}
                <g fill="#FFFFFF" style={{ pointerEvents: 'none' }}>
                  {scene.texts.map((t, idx) => (
                    <text
                      key={idx}
                      x={t.x}
                      y={-t.y}
                      fontSize={t.height * 1.18}
                      fontFamily="Arial, Helvetica, sans-serif"
                      fontWeight={t.bold ? 600 : 400}
                      textAnchor="middle"
                      dominantBaseline="central"
                      transform={
                        t.widthFactor !== 1
                          ? `translate(${t.x}, ${-t.y}) scale(${t.widthFactor}, 1) translate(${-t.x}, ${t.y})`
                          : undefined
                      }
                    >
                      {t.text}
                    </text>
                  ))}
                </g>

                {/* Interactive Column & Row Resize Handles on the Selected Table (preview only) */}
                {selectedTable && selectedTable.enabled && (() => {
                  const topY = -selectedTable.yTop;
                  const handles: React.ReactNode[] = [];
                  let accX = selectedTable.x;
                  for (let c = 0; c < selectedTable.colWidths.length; c++) {
                    accX += selectedTable.colWidths[c];
                    const colIndex = c;
                    const startW = selectedTable.colWidths[c];
                    handles.push(
                      <line
                        key={`col-handle-${c}`}
                        x1={accX}
                        y1={topY}
                        x2={accX}
                        y2={topY + selectedTable.height}
                        stroke={
                          colDrag?.tableId === selectedTable.spec.id && colDrag.colIndex === colIndex
                            ? '#38BDF8'
                            : 'rgba(56, 189, 248, 0.01)'
                        }
                        strokeWidth={Math.max(1.6, 8 / scale)}
                        className="cursor-col-resize hover:stroke-sky-400/50"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setColDrag({
                            tableId: selectedTable.spec.id,
                            colIndex,
                            startClientX: e.clientX,
                            startWidth: startW,
                          });
                        }}
                      />
                    );
                  }

                  let accY = topY;
                  for (let r = 0; r < selectedTable.rowHeights.length; r++) {
                    accY += selectedTable.rowHeights[r];
                    const rowIndex = r;
                    const startH = selectedTable.rowHeights[r];
                    handles.push(
                      <line
                        key={`row-handle-${r}`}
                        x1={selectedTable.x}
                        y1={accY}
                        x2={selectedTable.x + selectedTable.width}
                        y2={accY}
                        stroke={
                          rowDrag?.tableId === selectedTable.spec.id && rowDrag.rowIndex === rowIndex
                            ? '#38BDF8'
                            : 'rgba(56, 189, 248, 0.01)'
                        }
                        strokeWidth={Math.max(1.2, 6 / scale)}
                        className="cursor-row-resize hover:stroke-sky-400/45"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setRowDrag({
                            tableId: selectedTable.spec.id,
                            rowIndex,
                            startClientY: e.clientY,
                            startHeight: startH,
                          });
                        }}
                      />
                    );
                  }
                  return handles;
                })()}
              </g>
            </svg>
          )}

          {/* Subtle bottom-left CAD hint */}
          <div className="pointer-events-none absolute bottom-3 left-3 px-2.5 py-1 rounded bg-[#1B212B]/90 border border-slate-800 text-[11px] text-slate-400">
            Rueda: zoom · Arrastrar fondo: mover · Arrastrar bordes de la tabla seleccionada: ajustar ancho/alto
          </div>
        </div>
      </section>
    </div>
  );
}
