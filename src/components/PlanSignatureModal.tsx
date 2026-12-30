import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Loader2,
  Move,
  PenTool,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { UploadedPdfFile } from '../lib/carpetaIngreso';
import {
  getSignatureAspectRatio,
  stampSignaturesOntoPdf,
  type PdfSignaturePlacement,
  type PdfStampInput,
} from '../lib/pdfSignatureStamper';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PlanSignatureModalProps {
  open: boolean;
  fileTitle: string;
  uploadedFile: UploadedPdfFile;
  firmaProyectista: string | null;
  firmaPropietario: string | null;
  proyectistaNombre: string;
  propietarioNombre: string;
  onClose: () => void;
  onApplySignedPdf: (
    signedBlob: Blob,
    originalBlob: Blob,
    signedWith: { proyectista: boolean; propietario: boolean }
  ) => void;
  onRevertOriginal: () => void;
  onGoToSignaturesSetup: () => void;
}

type DragAction =
  | {
      kind: 'move';
      id: 'proyectista' | 'propietario';
      startX: number;
      startY: number;
      origXPct: number;
      origYPct: number;
    }
  | {
      kind: 'resize';
      id: 'proyectista' | 'propietario';
      startX: number;
      origWPct: number;
    };

export function PlanSignatureModal({
  open,
  fileTitle,
  uploadedFile,
  firmaProyectista,
  firmaPropietario,
  proyectistaNombre,
  propietarioNombre,
  onClose,
  onApplySignedPdf,
  onRevertOriginal,
  onGoToSignaturesSetup,
}: PlanSignatureModalProps) {
  const basePdfBlob = uploadedFile.originalBlob ?? uploadedFile.blob;
  const hasAnySignature = Boolean(firmaProyectista || firmaPropietario);

  const [numPages, setNumPages] = useState(1);
  const [pageIndex, setPageIndex] = useState(0);
  const [pdfReadySeq, setPdfReadySeq] = useState(0);
  const [pageSizePts, setPageSizePts] = useState<{ w: number; h: number }>({ w: 842, h: 595 });
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
  const [applying, setApplying] = useState(false);
  const [selectedId, setSelectedId] = useState<'proyectista' | 'propietario' | null>(null);

  const [aspects, setAspects] = useState<{ proyectista: number; propietario: number }>({
    proyectista: 2.8,
    propietario: 2.8,
  });

  const [stamps, setStamps] = useState<Record<'proyectista' | 'propietario', PdfSignaturePlacement>>({
    proyectista: {
      id: 'proyectista',
      enabled: Boolean(firmaProyectista),
      pageIndex: 0,
      xPct: 0.72,
      yPct: 0.84,
      wPct: 0.11,
      hPct: 0.055,
    },
    propietario: {
      id: 'propietario',
      enabled: Boolean(firmaPropietario),
      pageIndex: 0,
      xPct: 0.85,
      yPct: 0.84,
      wPct: 0.11,
      hPct: 0.055,
    },
  });

  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragAction | null>(null);

  // Measure real aspect ratios of uploaded signature images
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      const [arProy, arProp] = await Promise.all([
        firmaProyectista ? getSignatureAspectRatio(firmaProyectista) : Promise.resolve(2.8),
        firmaPropietario ? getSignatureAspectRatio(firmaPropietario) : Promise.resolve(2.8),
      ]);
      if (cancelled) return;
      setAspects({ proyectista: arProy, propietario: arProp });
    })();
    return () => {
      cancelled = true;
    };
  }, [open, firmaProyectista, firmaPropietario]);

  // Keep stamp box strictly locked to each signature's exact natural aspect ratio
  const pageAspect = pageSizePts.w > 0 && pageSizePts.h > 0 ? pageSizePts.w / pageSizePts.h : 1.414;
  const computeLockedBox = (wPctDesired: number, sigAspect: number) => {
    const ar = Math.max(0.2, sigAspect);
    let wPct = Math.max(0.02, Math.min(0.45, wPctDesired));
    let hPct = (wPct * pageAspect) / ar;
    if (hPct > 0.45) {
      hPct = 0.45;
      wPct = (hPct * ar) / pageAspect;
    }
    return { wPct, hPct };
  };

  useEffect(() => {
    setStamps((prev) => {
      const boxProy = computeLockedBox(prev.proyectista.wPct, aspects.proyectista);
      const boxProp = computeLockedBox(prev.propietario.wPct, aspects.propietario);
      return {
        proyectista: {
          ...prev.proyectista,
          enabled: prev.proyectista.enabled && Boolean(firmaProyectista),
          wPct: boxProy.wPct,
          hPct: boxProy.hPct,
          xPct: Math.min(prev.proyectista.xPct, Math.max(0, 1 - boxProy.wPct)),
          yPct: Math.min(prev.proyectista.yPct, Math.max(0, 1 - boxProy.hPct)),
        },
        propietario: {
          ...prev.propietario,
          enabled: prev.propietario.enabled && Boolean(firmaPropietario),
          wPct: boxProp.wPct,
          hPct: boxProp.hPct,
          xPct: Math.min(prev.propietario.xPct, Math.max(0, 1 - boxProp.wPct)),
          yPct: Math.min(prev.propietario.yPct, Math.max(0, 1 - boxProp.hPct)),
        },
      };
    });
  }, [pageAspect, aspects, firmaProyectista, firmaPropietario]);

  // Load PDF document via pdfjs-dist
  useEffect(() => {
    if (!open || !hasAnySignature) return;
    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    setLoadingPdf(true);
    setRenderError(null);

    void (async () => {
      try {
        const buffer = await basePdfBlob.arrayBuffer();
        if (cancelled) return;
        loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        const pdfDoc = await loadingTask.promise;
        if (cancelled) {
          void loadingTask.destroy();
          return;
        }
        pdfDocRef.current = pdfDoc;
        setNumPages(pdfDoc.numPages);
        setPageIndex(0);
        setPdfReadySeq((n) => n + 1);
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setRenderError('No se pudo renderizar la vista previa de este PDF.');
          setLoadingPdf(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      pdfDocRef.current = null;
      if (loadingTask) {
        void loadingTask.destroy();
      }
    };
  }, [open, basePdfBlob, hasAnySignature]);

  // Render active page onto high-DPI canvas
  useEffect(() => {
    if (!open || !hasAnySignature) return;
    const pdfDoc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!pdfDoc || !canvas) return;

    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;
    setLoadingPdf(true);

    void (async () => {
      try {
        const page = await pdfDoc.getPage(pageIndex + 1);
        if (cancelled) return;
        const baseViewport = page.getViewport({ scale: 1 });
        setPageSizePts({ w: baseViewport.width, h: baseViewport.height });

        // Render high-res backing canvas (max 2800px on longest side so A1 CAD sheets stay super crisp)
        const maxCanvasDim = 2800;
        const longest = Math.max(baseViewport.width, baseViewport.height);
        const renderScale = Math.min(3, Math.max(1.25, maxCanvasDim / longest));
        const renderViewport = page.getViewport({ scale: renderScale });

        canvas.width = Math.round(renderViewport.width);
        canvas.height = Math.round(renderViewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({
          canvasContext: ctx,
          viewport: renderViewport,
          canvas,
        });
        await renderTask.promise;
        if (!cancelled) {
          setLoadingPdf(false);
        }
      } catch (err) {
        if (!cancelled) {
          // Ignore RenderingCancelledException
          const name = (err as { name?: string })?.name;
          if (name !== 'RenderingCancelledException') {
            console.error(err);
            setRenderError('No se pudo dibujar la página del plano.');
            setLoadingPdf(false);
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [open, pageIndex, pdfReadySeq, hasAnySignature]);

  // Display size in CSS pixels at zoom = 1
  const baseDisplaySize = useMemo(() => {
    const maxW = 820;
    const maxH = 540;
    const ratio = Math.min(maxW / pageSizePts.w, maxH / pageSizePts.h);
    return {
      w: Math.round(pageSizePts.w * ratio),
      h: Math.round(pageSizePts.h * ratio),
    };
  }, [pageSizePts]);

  const stageW = Math.round(baseDisplaySize.w * zoom);
  const stageH = Math.round(baseDisplaySize.h * zoom);

  // Sync pageIndex on stamps when switching pages
  const handleChangePage = (nextPage: number) => {
    const clamped = Math.max(0, Math.min(numPages - 1, nextPage));
    setPageIndex(clamped);
    setStamps((prev) => ({
      proyectista: { ...prev.proyectista, pageIndex: clamped },
      propietario: { ...prev.propietario, pageIndex: clamped },
    }));
  };

  const handleZoomToTitleBlock = () => {
    setZoom(2.2);
    window.setTimeout(() => {
      const scroller = scrollContainerRef.current;
      if (!scroller) return;
      scroller.scrollTo({
        left: scroller.scrollWidth,
        top: scroller.scrollHeight,
        behavior: 'smooth',
      });
    }, 40);
  };

  const updateStampWidth = (id: 'proyectista' | 'propietario', nextWPct: number) => {
    const locked = computeLockedBox(nextWPct, aspects[id]);
    setStamps((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        wPct: locked.wPct,
        hPct: locked.hPct,
        xPct: Math.min(prev[id].xPct, Math.max(0, 1 - locked.wPct)),
        yPct: Math.min(prev[id].yPct, Math.max(0, 1 - locked.hPct)),
      },
    }));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    if (drag.kind === 'move') {
      const dxPct = (e.clientX - drag.startX) / rect.width;
      const dyPct = (e.clientY - drag.startY) / rect.height;
      setStamps((prev) => {
        const cur = prev[drag.id];
        const nextX = Math.max(0, Math.min(1 - cur.wPct, drag.origXPct + dxPct));
        const nextY = Math.max(0, Math.min(1 - cur.hPct, drag.origYPct + dyPct));
        return {
          ...prev,
          [drag.id]: { ...cur, xPct: nextX, yPct: nextY },
        };
      });
    } else if (drag.kind === 'resize') {
      const dxPct = (e.clientX - drag.startX) / rect.width;
      updateStampWidth(drag.id, drag.origWPct + dxPct);
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleApply = async () => {
    const stampInputs: PdfStampInput[] = [];
    if (stamps.proyectista.enabled && firmaProyectista) {
      stampInputs.push({
        ...stamps.proyectista,
        dataUrl: firmaProyectista,
        removeWhiteBg,
      });
    }
    if (stamps.propietario.enabled && firmaPropietario) {
      stampInputs.push({
        ...stamps.propietario,
        dataUrl: firmaPropietario,
        removeWhiteBg,
      });
    }

    if (stampInputs.length === 0) {
      setRenderError('Activa al menos una firma para estampar en el plano.');
      return;
    }

    setApplying(true);
    setRenderError(null);
    try {
      const signedBlob = await stampSignaturesOntoPdf(basePdfBlob, stampInputs);
      onApplySignedPdf(signedBlob, basePdfBlob, {
        proyectista: Boolean(stamps.proyectista.enabled && firmaProyectista),
        propietario: Boolean(stamps.propietario.enabled && firmaPropietario),
      });
      onClose();
    } catch (err) {
      console.error(err);
      setRenderError('No se pudieron estampar las firmas sobre este PDF.');
    } finally {
      setApplying(false);
    }
  };

  if (!open) return null;

  const activeCount =
    (stamps.proyectista.enabled && firmaProyectista ? 1 : 0) +
    (stamps.propietario.enabled && firmaPropietario ? 1 : 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-3 lg:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !applying) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-signature-title"
    >
      <div className="bg-white rounded-lg shadow-2xl border border-slate-200 w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <PenTool className="w-4 h-4 text-[#B91C1C] shrink-0" />
            <div className="min-w-0">
              <h2
                id="plan-signature-title"
                className="text-sm font-semibold text-slate-900 truncate"
              >
                Colocar firmas en plano · <span className="font-mono">{fileTitle}</span>
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasAnySignature && (
              <>
                {numPages > 1 && (
                  <div className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-slate-50 text-xs">
                    <button
                      type="button"
                      disabled={pageIndex === 0}
                      onClick={() => handleChangePage(pageIndex - 1)}
                      className="p-0.5 text-slate-600 hover:text-slate-900 disabled:opacity-30"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="font-mono tabular-nums text-slate-700 px-1">
                      Pág. {pageIndex + 1}/{numPages}
                    </span>
                    <button
                      type="button"
                      disabled={pageIndex >= numPages - 1}
                      onClick={() => handleChangePage(pageIndex + 1)}
                      className="p-0.5 text-slate-600 hover:text-slate-900 disabled:opacity-30"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleZoomToTitleBlock}
                  title="Acercar directamente a la esquina inferior derecha (viñeta)"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                >
                  <Crosshair className="w-3.5 h-3.5 text-[#B91C1C]" />
                  Ir a viñeta
                </button>

                <div className="inline-flex items-center gap-1 px-1.5 py-1 rounded border border-slate-200 bg-slate-50 text-xs">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                    aria-label="Alejar plano"
                    className="p-1 rounded hover:bg-slate-200/70 text-slate-700"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono tabular-nums w-11 text-center text-slate-700">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
                    aria-label="Acercar plano"
                    className="p-1 rounded hover:bg-slate-200/70 text-slate-700"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </>
            )}

            <button
              type="button"
              disabled={applying}
              onClick={onClose}
              aria-label="Cerrar editor de firmas"
              className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!hasAnySignature ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50 space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="text-sm font-semibold text-slate-900">
                Aún no has cargado ninguna firma digital
              </h3>
              <p className="text-xs text-slate-600">
                Sube primero la firma del proyectista y/o la firma del propietario en{' '}
                <strong>Datos → Proyectista y formato gráfico</strong> para poder ubicarlas sobre
                el plano.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToSignaturesSetup();
                }}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800"
              >
                Ir a subir firmas
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col lg:flex-row min-h-0">
            {/* Left Canvas Stage */}
            <div
              ref={scrollContainerRef}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="flex-1 bg-[#1E232B] overflow-auto p-6 flex items-start justify-center relative select-none"
            >
              {renderError && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-2 rounded bg-red-600 text-white text-xs shadow-lg flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{renderError}</span>
                </div>
              )}

              <div
                ref={stageRef}
                style={{ width: `${stageW}px`, height: `${stageH}px` }}
                className="relative bg-white shadow-2xl shrink-0"
                onPointerDown={() => setSelectedId(null)}
              >
                <canvas
                  ref={canvasRef}
                  className="w-full h-full block pointer-events-none"
                />

                {loadingPdf && (
                  <div className="absolute inset-0 bg-white/80 flex flex-col items-center justify-center gap-2 text-xs text-slate-600">
                    <Loader2 className="w-5 h-5 animate-spin text-slate-800" />
                    Cargando vista previa del plano…
                  </div>
                )}

                {/* Draggable Signature Overlays */}
                {!loadingPdf &&
                  (['proyectista', 'propietario'] as const).map((role) => {
                    const dataUrl =
                      role === 'proyectista' ? firmaProyectista : firmaPropietario;
                    const stamp = stamps[role];
                    if (!dataUrl || !stamp.enabled || stamp.pageIndex !== pageIndex) {
                      return null;
                    }
                    const isSelected = selectedId === role;
                    const accentBorder =
                      role === 'proyectista' ? 'border-[#1D4ED8]' : 'border-[#B91C1C]';
                    const accentBg =
                      role === 'proyectista' ? 'bg-[#1D4ED8]' : 'bg-[#B91C1C]';

                    return (
                      <div
                        key={role}
                        style={{
                          left: `${stamp.xPct * 100}%`,
                          top: `${stamp.yPct * 100}%`,
                          width: `${stamp.wPct * 100}%`,
                          height: `${stamp.hPct * 100}%`,
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedId(role);
                          dragRef.current = {
                            kind: 'move',
                            id: role,
                            startX: e.clientX,
                            startY: e.clientY,
                            origXPct: stamp.xPct,
                            origYPct: stamp.yPct,
                          };
                        }}
                        className={`absolute cursor-move border border-dashed ${accentBorder} ${
                          isSelected ? 'ring-2 ring-offset-1 ring-slate-900/30' : ''
                        } bg-transparent group`}
                      >
                        <span
                          className={`absolute -top-5 left-0 px-1.5 py-0.5 text-[10px] font-semibold text-white rounded-t whitespace-nowrap pointer-events-none ${accentBg}`}
                        >
                          {role === 'proyectista' ? 'Proyectista' : 'Propietario'}
                        </span>
                        <img
                          src={dataUrl}
                          alt={`Firma ${role}`}
                          draggable={false}
                          className={`w-full h-full object-contain pointer-events-none ${
                            removeWhiteBg ? 'mix-blend-multiply' : ''
                          }`}
                        />
                        {/* Resize corner handle */}
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            setSelectedId(role);
                            dragRef.current = {
                              kind: 'resize',
                              id: role,
                              startX: e.clientX,
                              origWPct: stamp.wPct,
                            };
                          }}
                          title="Arrastra para cambiar el tamaño"
                          className={`absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 rounded-sm border border-white cursor-nwse-resize shadow ${accentBg}`}
                        />
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Right Controls Panel */}
            <aside className="w-full lg:w-72 border-t lg:border-t-0 lg:border-l border-slate-200 bg-white flex flex-col shrink-0">
              <div className="p-4 space-y-4 overflow-y-auto flex-1">
                <div className="flex items-start gap-2 text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-md p-2.5">
                  <Move className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                  <span>
                    Arrastra cada firma sobre la viñeta del plano y ajusta su tamaño desde la esquina
                    inferior derecha o con el deslizador.
                  </span>
                </div>

                {/* Proyectista control */}
                <div className="p-3 rounded-md border border-slate-200 space-y-2.5">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        disabled={!firmaProyectista}
                        checked={stamps.proyectista.enabled && Boolean(firmaProyectista)}
                        onChange={(e) =>
                          setStamps((prev) => ({
                            ...prev,
                            proyectista: {
                              ...prev.proyectista,
                              enabled: e.target.checked,
                              pageIndex,
                            },
                          }))
                        }
                        className="rounded border-slate-300 accent-[#1D4ED8]"
                      />
                      Firma Proyectista
                    </span>
                    <span className="w-2.5 h-2.5 rounded-full bg-[#1D4ED8]" />
                  </label>
                  {firmaProyectista ? (
                    <>
                      <div className="text-[11px] text-slate-500 truncate">
                        {proyectistaNombre || 'Proyectista'}
                      </div>
                      <img
                        src={firmaProyectista}
                        alt="Miniatura firma proyectista"
                        className="h-9 object-contain border border-slate-100 rounded px-2 py-0.5 bg-slate-50 w-full"
                      />
                      {stamps.proyectista.enabled && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-slate-600">
                            <span>Tamaño</span>
                            <span className="font-mono tabular-nums">
                              {(stamps.proyectista.wPct * 100).toFixed(1)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={2}
                            max={35}
                            step={0.2}
                            value={Number((stamps.proyectista.wPct * 100).toFixed(1))}
                            onChange={(e) =>
                              updateStampWidth('proyectista', Number(e.target.value) / 100)
                            }
                            className="w-full h-1.5 accent-[#1D4ED8]"
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-[11px] text-slate-400">
                      No cargada en Datos → Proyectista y formato gráfico.
                    </div>
                  )}
                </div>

                {/* Propietario control */}
                <div className="p-3 rounded-md border border-slate-200 space-y-2.5">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                      <input
                        type="checkbox"
                        disabled={!firmaPropietario}
                        checked={stamps.propietario.enabled && Boolean(firmaPropietario)}
                        onChange={(e) =>
                          setStamps((prev) => ({
                            ...prev,
                            propietario: {
                              ...prev.propietario,
                              enabled: e.target.checked,
                              pageIndex,
                            },
                          }))
                        }
                        className="rounded border-slate-300 accent-[#B91C1C]"
                      />
                      Firma Propietario
                    </span>
                    <span className="w-2.5 h-2.5 rounded-full bg-[#B91C1C]" />
                  </label>
                  {firmaPropietario ? (
                    <>
                      <div className="text-[11px] text-slate-500 truncate">
                        {propietarioNombre || 'Propietario'}
                      </div>
                      <img
                        src={firmaPropietario}
                        alt="Miniatura firma propietario"
                        className="h-9 object-contain border border-slate-100 rounded px-2 py-0.5 bg-slate-50 w-full"
                      />
                      {stamps.propietario.enabled && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-slate-600">
                            <span>Tamaño</span>
                            <span className="font-mono tabular-nums">
                              {(stamps.propietario.wPct * 100).toFixed(1)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={2}
                            max={35}
                            step={0.2}
                            value={Number((stamps.propietario.wPct * 100).toFixed(1))}
                            onChange={(e) =>
                              updateStampWidth('propietario', Number(e.target.value) / 100)
                            }
                            className="w-full h-1.5 accent-[#B91C1C]"
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-[11px] text-slate-400">
                      No cargada en Datos → Proyectista y formato gráfico.
                    </div>
                  )}
                </div>

                {/* Transparency toggle */}
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={removeWhiteBg}
                    onChange={(e) => setRemoveWhiteBg(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 accent-slate-900"
                  />
                  <span>
                    Quitar fondo blanco de las firmas para que no tapen las líneas de la viñeta
                  </span>
                </label>

                {uploadedFile.originalBlob && (
                  <button
                    type="button"
                    disabled={applying}
                    onClick={() => {
                      onRevertOriginal();
                      onClose();
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restaurar plano sin firmas
                  </button>
                )}
              </div>

              {/* Footer Actions */}
              <div className="p-4 border-t border-slate-200 bg-slate-50 space-y-2">
                <button
                  type="button"
                  disabled={applying || activeCount === 0}
                  onClick={() => void handleApply()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-[#B91C1C] text-white hover:bg-[#991B1B] disabled:bg-slate-300 disabled:text-slate-500 transition-colors"
                >
                  {applying ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Aplicando firmas al PDF…
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Aplicar {activeCount === 2 ? 'ambas firmas' : 'firma'} al plano
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={applying}
                  onClick={onClose}
                  className="w-full px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
