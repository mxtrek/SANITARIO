import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileDown,
  FilePlus2,
  FolderOpen,
  GripVertical,
  Save,
  Settings,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ConfigModal } from './components/ConfigModal';
import { MemoriaPreview } from './components/MemoriaPreview';
import { SaveLoadModal } from './components/SaveLoadModal';
import { StepCalculos } from './components/steps/StepCalculos';
import { StepIdentificacion } from './components/steps/StepIdentificacion';
import { StepRevision } from './components/steps/StepRevision';
import { StepSolucion } from './components/steps/StepSolucion';
import { StepTabla2 } from './components/steps/StepTabla2';
import { calculateProject } from './lib/calculations';
import { createBlankProject, createExampleProject } from './lib/defaults';
import { getDocFontSpec, isValidTipografia } from './lib/docFonts';
import { generateMemoriaPdf } from './lib/pdfExport';
import { getSuggestedProjectName, saveProjectToBrowser } from './lib/projectStorage';
import { generateMemoriaWord } from './lib/wordExport';
import type { ProjectData } from './lib/types';

const STORAGE_KEY = 'memoria_alcantarillado_draft_v1';
const LAYOUT_STORAGE_KEY = 'memoria_alcantarillado_layout_v1';

function loadInitialLayout(): { leftPercent: number; swapped: boolean } {
  try {
    const raw = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { leftPercent?: unknown; swapped?: unknown };
      const lp =
        typeof parsed.leftPercent === 'number' &&
        parsed.leftPercent >= 25 &&
        parsed.leftPercent <= 75
          ? parsed.leftPercent
          : 50;
      const sw = typeof parsed.swapped === 'boolean' ? parsed.swapped : false;
      return { leftPercent: lp, swapped: sw };
    }
  } catch {
    // fallback
  }
  return { leftPercent: 50, swapped: false };
}

const STEPS = [
  { id: 0, label: 'Datos' },
  { id: 1, label: 'Elementos del sistema' },
  { id: 2, label: 'Artefactos' },
  { id: 3, label: 'Cálculos' },
  { id: 4, label: 'Revisión' },
];

function loadInitialProject(): ProjectData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectData;
      if (parsed && Array.isArray(parsed.artefactos)) {
        const base = createExampleProject();
        const merged = { ...base, ...parsed };
        if (Array.isArray(merged.desgrasadoras)) {
          merged.desgrasadoras = merged.desgrasadoras.map((dg, idx) => ({
            ...base.desgrasadoras[0],
            ...dg,
            numero: typeof dg.numero === 'number' ? dg.numero : idx + 1,
            modoVolumen: 'rectangular',
            ancho: typeof dg.ancho === 'number' && dg.ancho > 0 ? dg.ancho : idx === 0 ? 0.8 : 0.6,
            largo: typeof dg.largo === 'number' && dg.largo > 0 ? dg.largo : idx === 0 ? 1.5 : 1.2,
            profLiquido:
              typeof dg.profLiquido === 'number' && dg.profLiquido > 0
                ? dg.profLiquido
                : idx === 0
                ? 0.8
                : 0.7,
          }));
        }
        if (merged.cortadoraJabon) {
          merged.cortadoraJabon = {
            ...base.cortadoraJabon,
            ...merged.cortadoraJabon,
            modoVolumen: 'rectangular',
            ancho:
              typeof merged.cortadoraJabon.ancho === 'number' && merged.cortadoraJabon.ancho > 0
                ? merged.cortadoraJabon.ancho
                : base.cortadoraJabon.ancho,
            largo:
              typeof merged.cortadoraJabon.largo === 'number' && merged.cortadoraJabon.largo > 0
                ? merged.cortadoraJabon.largo
                : base.cortadoraJabon.largo,
            profLiquido:
              typeof merged.cortadoraJabon.profLiquido === 'number' &&
              merged.cortadoraJabon.profLiquido > 0
                ? merged.cortadoraJabon.profLiquido
                : base.cortadoraJabon.profLiquido,
          };
        }
        if (!isValidTipografia(merged.tipografia)) {
          merged.tipografia = 'arial';
        }
        return merged;
      }
    }
  } catch {
    // fallback to example
  }
  return createExampleProject();
}

export default function App() {
  const [project, setProject] = useState<ProjectData>(loadInitialProject);
  const [step, setStep] = useState<number>(0);
  const [exporting, setExporting] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'form' | 'preview'>('form');
  const [zoom, setZoom] = useState(0.68);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [activeProjectName, setActiveProjectName] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [layout, setLayout] = useState(loadInitialLayout);
  const [isDragging, setIsDragging] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);
  const quickSaveRef = useRef<() => void>(() => {});

  const calc = calculateProject(project);
  const canExport = project.artefactosValidados && calc.totalArtefactos > 0;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // ignore quota exceeded (e.g. very large logo data URL)
    }
  }, [project]);

  useEffect(() => {
    if (!statusMessage) return;
    const t = window.setTimeout(() => setStatusMessage(null), 4000);
    return () => window.clearTimeout(t);
  }, [statusMessage]);

  useEffect(() => {
    if (!justSaved) return;
    const t = window.setTimeout(() => setJustSaved(false), 2000);
    return () => window.clearTimeout(t);
  }, [justSaved]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        quickSaveRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.style.setProperty('--left-pane', `${layout.leftPercent}%`);
    }
    try {
      localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(layout));
    } catch {
      // ignore
    }
  }, [layout]);

  useEffect(() => {
    if (!isDragging) return;
    document.body.style.cursor = 'col-resize';
    const onPointerMove = (e: PointerEvent) => {
      if (!mainRef.current) return;
      const rect = mainRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.max(25, Math.min(75, Math.round(rawPct * 10) / 10));
      setLayout((prev) => ({ ...prev, leftPercent: clamped }));
    };
    const onPointerUp = () => {
      setIsDragging(false);
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [isDragging]);

  const handleSwapPanels = () => {
    setLayout((prev) => ({
      swapped: !prev.swapped,
      leftPercent: Math.max(25, Math.min(75, Math.round((100 - prev.leftPercent) * 10) / 10)),
    }));
  };

  const handleDividerKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setLayout((prev) => ({ ...prev, leftPercent: Math.max(25, prev.leftPercent - 2) }));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setLayout((prev) => ({ ...prev, leftPercent: Math.min(75, prev.leftPercent + 2) }));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setLayout((prev) => ({ ...prev, leftPercent: 50 }));
    }
  };

  const handleLoadProject = (loaded: ProjectData, message: string, projectName?: string) => {
    setProject(loaded);
    setActiveProjectName(projectName ?? null);
    setStep(0);
    setExportError(null);
    setStatusMessage(message);
  };

  const handleQuickSave = () => {
    const targetName = activeProjectName?.trim() || getSuggestedProjectName(project);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // handled below if browser storage is full
    }
    const res = saveProjectToBrowser(targetName, project);
    if (!res.ok) {
      setExportError(res.error);
      return;
    }
    setExportError(null);
    setActiveProjectName(res.saved.name);
    setJustSaved(true);
    setStatusMessage(`Avances guardados en "${res.saved.name}"`);
  };
  quickSaveRef.current = handleQuickSave;

  const handlePatch = (patch: Partial<ProjectData>) => {
    setProject((prev) => ({ ...prev, ...patch }));
  };

  const handleDownloadPdf = async () => {
    if (!canExport) {
      setStep(2);
      setMobileView('form');
      return;
    }
    setExportError(null);
    setExporting(true);
    try {
      await generateMemoriaPdf(project);
    } catch (err) {
      console.error(err);
      setExportError('No se pudo generar el archivo PDF. Intenta nuevamente.');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadWord = async () => {
    if (!canExport) {
      setStep(2);
      setMobileView('form');
      return;
    }
    setExportError(null);
    setExportingWord(true);
    try {
      await generateMemoriaWord(project);
    } catch (err) {
      console.error(err);
      setExportError('No se pudo generar el archivo Word (.docx). Intenta nuevamente.');
    } finally {
      setExportingWord(false);
    }
  };

  const handleNewBlank = () => {
    setProject(createBlankProject());
    setActiveProjectName(null);
    setStep(0);
    setExportError(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F8] text-slate-900">
      {/* Clean 3-zone Top Bar */}
      <header className="no-print sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark */}
        <a
          href="#inicio"
          onClick={(e) => {
            e.preventDefault();
            setStep(0);
          }}
          className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Memoria Sanitaria
        </a>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-4 lg:gap-6 text-sm font-medium">
          {STEPS.map((s) => {
            const active = step === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#B91C1C] text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: PDF & Word download actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exporting}
            onClick={handleDownloadPdf}
            title={
              canExport
                ? 'Descargar memoria de cálculo en PDF'
                : 'Valida manualmente la Tabla N°2 en el paso 3 para habilitar la descarga'
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              canExport
                ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Generando…' : 'Descargar PDF'}
          </button>
          <button
            type="button"
            disabled={exportingWord}
            onClick={handleDownloadWord}
            title={
              canExport
                ? 'Descargar memoria de cálculo en Word (.docx)'
                : 'Valida manualmente la Tabla N°2 en el paso 3 para habilitar la descarga'
            }
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              canExport
                ? 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
            }`}
          >
            <FileDown className="w-3.5 h-3.5" />
            {exportingWord ? 'Generando…' : 'Descargar Word'}
          </button>
          <button
            type="button"
            onClick={() => setConfigOpen(true)}
            title="Configurar tamaño de hoja y tipografía del documento"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Configuración</span>
          </button>
        </div>
      </header>

      {/* Secondary workspace toolbar (quick presets + mobile switch + validation indicator) */}
      <div className="no-print bg-white border-b border-slate-200 px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 text-slate-600 min-w-0">
          <span className="truncate font-medium text-slate-800">
            {project.identificacionLote || 'Nuevo proyecto'}
            {project.comuna ? ` · ${project.comuna}` : ''}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            /
          </span>
          <span className="font-mono tabular-nums whitespace-nowrap">
            {calc.totalUEH} U.E.H.
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span
            className={`whitespace-nowrap font-medium ${
              canExport ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {canExport ? 'Tabla 2 validada' : 'Falta validar Tabla 2'}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {statusMessage && (
            <span className="hidden sm:inline text-emerald-700 font-medium whitespace-nowrap">
              {statusMessage}
            </span>
          )}
          <button
            type="button"
            onClick={handleQuickSave}
            title="Guardar avances al instante (Ctrl+S)"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded font-semibold transition-colors whitespace-nowrap ${
              justSaved
                ? 'bg-emerald-600 text-white border border-emerald-600'
                : 'bg-slate-900 text-white border border-slate-900 hover:bg-slate-800'
            }`}
          >
            {justSaved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            {justSaved ? 'Guardado' : 'Guardar rápido'}
          </button>
          <button
            type="button"
            onClick={() => setSaveModalOpen(true)}
            title="Ver proyectos guardados, exportar o importar archivo JSON"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-slate-300 bg-white text-slate-900 font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Proyectos / JSON
          </button>
          <button
            type="button"
            onClick={handleNewBlank}
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            En blanco
          </button>

          {/* Mobile form / preview toggle */}
          <button
            type="button"
            onClick={() => setMobileView((v) => (v === 'form' ? 'preview' : 'form'))}
            className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 bg-slate-50 text-slate-800 font-medium whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            {mobileView === 'form' ? 'Ver PDF' : 'Editar'}
          </button>
        </div>
      </div>

      {/* Mobile step switcher */}
      <div className="no-print md:hidden bg-white border-b border-slate-200 px-3 py-1.5 flex items-center gap-1 overflow-x-auto">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              setStep(s.id);
              setMobileView('form');
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap shrink-0 ${
              step === s.id
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {s.id + 1}. {s.label}
          </button>
        ))}
      </div>

      {exportError && (
        <div className="no-print bg-red-50 border-b border-red-200 px-6 py-2 text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{exportError}</span>
        </div>
      )}

      {/* Main Split Workspace */}
      <main
        ref={mainRef}
        className={`flex-1 flex flex-col lg:flex-row min-h-0 ${isDragging ? 'select-none' : ''}`}
      >
        {/* Pane A or B depending on swap */}
        {(() => {
          const formSection = (
            <section
              key="form-pane"
              className={`no-print ${
                layout.swapped ? 'lg:flex-1 lg:min-w-0' : 'split-left-pane'
              } bg-[#F8F9FB] overflow-y-auto clean-scroll lg:h-[calc(100vh-96px)] ${
                mobileView === 'preview' ? 'hidden lg:block' : 'block'
              }`}
            >
              <div className="max-w-3xl mx-auto px-5 sm:px-8 py-7 space-y-8">
                {step === 0 && <StepIdentificacion project={project} onChange={handlePatch} />}
                {step === 1 && <StepSolucion project={project} onChange={handlePatch} />}
                {step === 2 && <StepTabla2 project={project} onChange={handlePatch} />}
                {step === 3 && <StepCalculos project={project} onChange={handlePatch} />}
                {step === 4 && (
                  <StepRevision
                    project={project}
                    onChange={handlePatch}
                    onDownloadPdf={handleDownloadPdf}
                    onDownloadWord={handleDownloadWord}
                    exporting={exporting}
                    exportingWord={exportingWord}
                    onGoToStep={(s) => setStep(s)}
                  />
                )}

                {/* Prev / Next Footer */}
                <div className="pt-6 border-t border-slate-200 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    disabled={step === 0}
                    onClick={() => setStep((s) => Math.max(0, s - 1))}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Anterior
                  </button>

                  <span className="text-xs text-slate-500 font-mono tabular-nums">
                    Paso {step + 1} de {STEPS.length}
                  </span>

                  {step < STEPS.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      Siguiente
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!canExport || exporting}
                        onClick={handleDownloadPdf}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold rounded-md bg-[#B91C1C] text-white hover:bg-[#991B1B] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="w-4 h-4" />
                        Descargar PDF
                      </button>
                      <button
                        type="button"
                        disabled={!canExport || exportingWord}
                        onClick={handleDownloadWord}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold rounded-md bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                      >
                        <FileDown className="w-4 h-4" />
                        Descargar Word
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>
          );

          const previewSection = (
            <section
              key="preview-pane"
              className={`${
                layout.swapped ? 'split-left-pane' : 'lg:flex-1 lg:min-w-0'
              } bg-[#E6EAF0] overflow-y-auto overflow-x-auto clean-scroll lg:h-[calc(100vh-96px)] print-only-container ${
                mobileView === 'form' ? 'hidden lg:block' : 'block'
              }`}
            >
              <div className="no-print sticky top-0 z-10 bg-[#E6EAF0]/95 backdrop-blur-sm border-b border-slate-300/70 px-4 py-2 flex items-center justify-between gap-3 text-xs text-slate-700">
                <span className="font-medium truncate">
                  Vista previa fiel ({project.formatoPapel === 'a4' ? 'A4' : 'Carta'} ·{' '}
                  {getDocFontSpec(project.tipografia).label})
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleSwapPanels}
                    title="Intercambiar panel izquierdo y derecho"
                    className="hidden lg:inline-flex items-center gap-1 px-2 py-1 rounded text-slate-700 hover:bg-slate-300/60 transition-colors whitespace-nowrap"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Intercambiar
                  </button>
                  <span aria-hidden="true" className="hidden lg:inline text-slate-400">
                    |
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
                    aria-label="Alejar vista previa"
                    className="p-1 rounded hover:bg-slate-300/60"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono tabular-nums w-10 text-center">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.0, Number((z + 0.1).toFixed(2))))}
                    aria-label="Acercar vista previa"
                    className="p-1 rounded hover:bg-slate-300/60"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="py-5 px-2">
                <MemoriaPreview project={project} zoom={zoom} />
              </div>
            </section>
          );

          const divider = (
            <div
              key="split-divider"
              role="separator"
              aria-orientation="vertical"
              aria-label="Ajustar ancho de paneles izquierdo y derecho (doble clic para centrar)"
              aria-valuemin={25}
              aria-valuemax={75}
              aria-valuenow={Math.round(layout.leftPercent)}
              tabIndex={0}
              title="Arrastra para redimensionar los paneles · Doble clic para restablecer 50/50"
              onPointerDown={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDoubleClick={() => setLayout((prev) => ({ ...prev, leftPercent: 50 }))}
              onKeyDown={handleDividerKeyDown}
              className={`no-print hidden lg:flex w-2.5 shrink-0 items-center justify-center cursor-col-resize border-x border-slate-200 transition-colors focus:outline-none focus-visible:bg-slate-300 ${
                isDragging
                  ? 'bg-slate-300 text-slate-800'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700'
              }`}
            >
              <GripVertical className="w-3.5 h-3.5 pointer-events-none" />
            </div>
          );

          return layout.swapped
            ? [previewSection, divider, formSection]
            : [formSection, divider, previewSection];
        })()}
      </main>

      <SaveLoadModal
        open={saveModalOpen}
        project={project}
        activeProjectName={activeProjectName}
        onClose={() => setSaveModalOpen(false)}
        onLoadProject={handleLoadProject}
        onSavedProjectName={(name) => setActiveProjectName(name)}
        onNotify={(msg) => setStatusMessage(msg)}
      />

      <ConfigModal
        open={configOpen}
        formatoPapel={project.formatoPapel}
        tipografia={project.tipografia}
        onChange={handlePatch}
        onClose={() => setConfigOpen(false)}
      />
    </div>
  );
}
