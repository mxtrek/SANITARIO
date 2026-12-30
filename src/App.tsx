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
import { CarpetaIngresoWorkspace } from './components/CarpetaIngresoWorkspace';
import { ConfigModal } from './components/ConfigModal';
import { DxfTablesWorkspace } from './components/DxfTablesWorkspace';
import { EettPreview } from './components/EettPreview';
import { MemoriaPreview } from './components/MemoriaPreview';
import { PendientesWorkspace } from './components/PendientesWorkspace';
import { SaveLoadModal } from './components/SaveLoadModal';
import { StepCalculos } from './components/steps/StepCalculos';
import { StepEett } from './components/steps/StepEett';
import { StepIdentificacion } from './components/steps/StepIdentificacion';
import { StepRevision } from './components/steps/StepRevision';
import { StepSolucion } from './components/steps/StepSolucion';
import { StepTabla2 } from './components/steps/StepTabla2';
import { calculateProject } from './lib/calculations';
import {
  clearStoredPdfs,
  deleteStoredPdf,
  loadStoredPdfs,
  replaceAllStoredPdfs,
  saveStoredPdf,
  type CarpetaIngresoConfig,
  type UploadedPdfFile,
} from './lib/carpetaIngreso';
import { createBlankProject, createDefaultEettConfig, createExampleProject } from './lib/defaults';
import { getDocFontSpec } from './lib/docFonts';
import { hydrateDxfSettings, type DxfExportSettings } from './lib/dxfExport';
import { generateEettPdf } from './lib/eettPdfExport';
import { generateEettWord } from './lib/eettWordExport';
import { generateMemoriaPdf } from './lib/pdfExport';
import {
  hydratePendientesState,
  loadLegacyPendientesState,
  type PendientesSheetState,
} from './lib/pendientesCalc';
import {
  getSuggestedProjectName,
  hydrateProjectData,
  saveProjectToBrowser,
} from './lib/projectStorage';
import { generateMemoriaWord } from './lib/wordExport';
import type { DocumentoActivo, ProjectData } from './lib/types';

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
  { id: 4, label: 'EETT' },
  { id: 5, label: 'Revisión' },
];

function loadInitialProject(): ProjectData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.artefactos)) {
        const base = createExampleProject();
        const merged = hydrateProjectData(parsed);
        if (
          merged.tipografia === 'arial' &&
          !localStorage.getItem('memoria_sanitaria_narrow_default_v1')
        ) {
          merged.tipografia = 'narrow';
          localStorage.setItem('memoria_sanitaria_narrow_default_v1', '1');
        }
        merged.eett = createDefaultEettConfig(
          parsed.eett && typeof parsed.eett === 'object'
            ? (parsed.eett as Partial<ProjectData['eett']>)
            : {
                solucionCamarasInspeccion: merged.camarasPrefabs ? 'prefab_hormigon' : 'in_situ',
                solucionDesgrasadoras: merged.camarasPrefabs ? 'prefab_infraplast' : 'in_situ',
                incluirCloradoraDecloradora: merged.incluirCamaraContacto,
              }
        );
        merged.pendientes = parsed.pendientes
          ? hydratePendientesState(parsed.pendientes, base.pendientes)
          : loadLegacyPendientesState() ?? base.pendientes;
        merged.dxfSettings = hydrateDxfSettings(parsed.dxfSettings);
        return merged;
      }
    }
  } catch {
    // fallback to example
  }
  const example = createExampleProject();
  const legacyPendientes = loadLegacyPendientesState();
  return legacyPendientes ? { ...example, pendientes: legacyPendientes } : example;
}

export default function App() {
  const [project, setProject] = useState<ProjectData>(loadInitialProject);
  const [step, setStep] = useState<number>(0);
  const [activeDoc, setActiveDoc] = useState<DocumentoActivo>('memoria');
  const [activeSection, setActiveSection] = useState<
    'documentos' | 'pendientes' | 'dxf' | 'carpeta'
  >('documentos');
  const [uploadedPdfs, setUploadedPdfs] = useState<Record<string, UploadedPdfFile>>({});
  const [exportingMemoriaPdf, setExportingMemoriaPdf] = useState(false);
  const [exportingMemoriaWord, setExportingMemoriaWord] = useState(false);
  const [exportingEettPdf, setExportingEettPdf] = useState(false);
  const [exportingEettWord, setExportingEettWord] = useState(false);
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
  const canExportMemoria = project.artefactosValidados && calc.totalArtefactos > 0;
  const isPendientes = activeSection === 'pendientes';
  const isDxf = activeSection === 'dxf';
  const isCarpeta = activeSection === 'carpeta';
  const isDocumentos = activeSection === 'documentos';
  const isEettDoc = activeDoc === 'eett';

  useEffect(() => {
    void loadStoredPdfs().then((stored) => {
      if (Object.keys(stored).length > 0) {
        setUploadedPdfs(stored);
      }
    });
  }, []);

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

  const handleGoToStep = (nextStep: number) => {
    setStep(nextStep);
    if (nextStep === 4) {
      setActiveDoc('eett');
    }
  };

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

  const handleLoadFullBackup = (
    loaded: ProjectData,
    restoredFiles: Record<string, UploadedPdfFile>,
    message: string
  ) => {
    setProject(loaded);
    setUploadedPdfs(restoredFiles);
    void replaceAllStoredPdfs(restoredFiles);
    setActiveProjectName(null);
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

  const handlePendientesChange = (
    next: PendientesSheetState | ((prev: PendientesSheetState) => PendientesSheetState)
  ) => {
    setProject((prev) => ({
      ...prev,
      pendientes: typeof next === 'function' ? next(prev.pendientes) : next,
    }));
  };

  const handleDxfSettingsChange = (
    next: DxfExportSettings | ((prev: DxfExportSettings) => DxfExportSettings)
  ) => {
    setProject((prev) => ({
      ...prev,
      dxfSettings: typeof next === 'function' ? next(prev.dxfSettings) : next,
    }));
  };

  const handleCarpetaIngresoChange = (
    next: CarpetaIngresoConfig | ((prev: CarpetaIngresoConfig) => CarpetaIngresoConfig)
  ) => {
    setProject((prev) => ({
      ...prev,
      carpetaIngreso: typeof next === 'function' ? next(prev.carpetaIngreso) : next,
    }));
  };

  const handleUploadCarpetaPdf = (itemId: string, file: File) => {
    const uploaded: UploadedPdfFile = {
      fileName: file.name,
      size: file.size,
      lastModified: file.lastModified,
      blob: file,
    };
    setUploadedPdfs((prev) => ({ ...prev, [itemId]: uploaded }));
    void saveStoredPdf(itemId, uploaded);
  };

  const handleUploadManyCarpetaPdfs = (entries: Record<string, File>) => {
    const mapped: Record<string, UploadedPdfFile> = {};
    for (const [itemId, file] of Object.entries(entries)) {
      const uploaded: UploadedPdfFile = {
        fileName: file.name,
        size: file.size,
        lastModified: file.lastModified,
        blob: file,
      };
      mapped[itemId] = uploaded;
      void saveStoredPdf(itemId, uploaded);
    }
    setUploadedPdfs((prev) => ({ ...prev, ...mapped }));
  };

  const handleUpdateCarpetaPdf = (itemId: string, nextFile: UploadedPdfFile) => {
    setUploadedPdfs((prev) => ({ ...prev, [itemId]: nextFile }));
    void saveStoredPdf(itemId, nextFile);
  };

  const handleRemoveCarpetaPdf = (itemId: string) => {
    setUploadedPdfs((prev) => {
      const next = { ...prev };
      delete next[itemId];
      return next;
    });
    void deleteStoredPdf(itemId);
  };

  const handleDownloadMemoriaPdf = async () => {
    if (!canExportMemoria) {
      setStep(2);
      setMobileView('form');
      return;
    }
    setExportError(null);
    setExportingMemoriaPdf(true);
    try {
      await generateMemoriaPdf(project);
    } catch (err) {
      console.error(err);
      setExportError('No se pudo generar el PDF de la Memoria. Intenta nuevamente.');
    } finally {
      setExportingMemoriaPdf(false);
    }
  };

  const handleDownloadMemoriaWord = async () => {
    if (!canExportMemoria) {
      setStep(2);
      setMobileView('form');
      return;
    }
    setExportError(null);
    setExportingMemoriaWord(true);
    try {
      await generateMemoriaWord(project);
    } catch (err) {
      console.error(err);
      setExportError('No se pudo generar el Word (.docx) de la Memoria. Intenta nuevamente.');
    } finally {
      setExportingMemoriaWord(false);
    }
  };

  const handleDownloadEettPdf = async () => {
    setExportError(null);
    setExportingEettPdf(true);
    try {
      await generateEettPdf(project);
    } catch (err) {
      console.error(err);
      setExportError('No se pudo generar el PDF de las Especificaciones Técnicas. Intenta nuevamente.');
    } finally {
      setExportingEettPdf(false);
    }
  };

  const handleDownloadEettWord = async () => {
    setExportError(null);
    setExportingEettWord(true);
    try {
      await generateEettWord(project);
    } catch (err) {
      console.error(err);
      setExportError('No se pudo generar el Word (.docx) de las Especificaciones Técnicas.');
    } finally {
      setExportingEettWord(false);
    }
  };

  const handleActivePdfDownload = () => {
    if (isEettDoc) {
      void handleDownloadEettPdf();
    } else {
      void handleDownloadMemoriaPdf();
    }
  };

  const handleActiveWordDownload = () => {
    if (isEettDoc) {
      void handleDownloadEettWord();
    } else {
      void handleDownloadMemoriaWord();
    }
  };

  const handleNewBlank = () => {
    setProject(createBlankProject());
    setUploadedPdfs({});
    void clearStoredPdfs();
    setActiveProjectName(null);
    setStep(0);
    setExportError(null);
  };

  const activePdfBusy = isEettDoc ? exportingEettPdf : exportingMemoriaPdf;
  const activeWordBusy = isEettDoc ? exportingEettWord : exportingMemoriaWord;
  const activeCanExport = isEettDoc ? true : canExportMemoria;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F8] text-slate-900">
      {/* Clean 3-zone Top Bar */}
      <header className="no-print sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-6">
        {/* Zone 1: Brand wordmark + Project Name */}
        <div className="flex items-center gap-2.5 min-w-0 shrink">
          <a
            href="#inicio"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('documentos');
              setStep(0);
            }}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Proyecto Sanitario
          </a>
          <span aria-hidden="true" className="hidden sm:inline text-slate-300 shrink-0">
            /
          </span>
          <span
            title={`${project.identificacionLote || 'Nuevo proyecto'}${
              project.comuna ? ` · ${project.comuna}` : ''
            }`}
            className="hidden sm:inline text-xs font-medium text-slate-600 truncate max-w-[180px] lg:max-w-[260px]"
          >
            {project.identificacionLote || 'Nuevo proyecto'}
            {project.comuna ? ` · ${project.comuna}` : ''}
          </span>
        </div>

        {/* Zone 2: Single-line step nav links */}
        {isDocumentos && (
          <nav className="hidden md:flex items-center gap-4 lg:gap-5 text-sm font-medium">
            {STEPS.map((s) => {
              const active = step === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleGoToStep(s.id)}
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
        )}

        {/* Zone 3: Active document PDF & Word downloads + config */}
        <div className="flex items-center gap-2 shrink-0">
          {isDocumentos ? (
            <>
              <button
                type="button"
                disabled={activePdfBusy}
                onClick={handleActivePdfDownload}
                title={
                  isEettDoc
                    ? 'Descargar Especificaciones Técnicas en PDF'
                    : canExportMemoria
                    ? 'Descargar Memoria de Cálculo en PDF'
                    : 'Valida manualmente la Tabla N°2 en Artefactos para habilitar la descarga'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCanExport
                    ? 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
                    : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                {activePdfBusy ? 'Generando…' : isEettDoc ? 'PDF EETT' : 'PDF Memoria'}
              </button>
              <button
                type="button"
                disabled={activeWordBusy}
                onClick={handleActiveWordDownload}
                title={
                  isEettDoc
                    ? 'Descargar Especificaciones Técnicas en Word (.docx)'
                    : canExportMemoria
                    ? 'Descargar Memoria de Cálculo en Word (.docx)'
                    : 'Valida manualmente la Tabla N°2 en Artefactos para habilitar la descarga'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeCanExport
                    ? 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                    : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                }`}
              >
                <FileDown className="w-3.5 h-3.5" />
                {activeWordBusy ? 'Generando…' : isEettDoc ? 'Word EETT' : 'Word Memoria'}
              </button>
              <button
                type="button"
                onClick={() => setConfigOpen(true)}
                title="Configurar tamaño de hoja y tipografía de los documentos"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Configuración</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setActiveSection('documentos')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Volver a documentos
            </button>
          )}
        </div>
      </header>

      {/* Secondary workspace toolbar: Section switcher + quick save */}
      <div className="no-print bg-white border-b border-slate-200 px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 text-slate-600 min-w-0">
          {/* Segmented Section Switcher: Memoria | EETT | Pendientes de Cámaras | Tablas DXF */}
          <div
            role="tablist"
            aria-label="Sección activa"
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md shrink-0 overflow-x-auto max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={isDocumentos && activeDoc === 'memoria'}
              onClick={() => {
                setActiveSection('documentos');
                setActiveDoc('memoria');
              }}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                isDocumentos && activeDoc === 'memoria'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Memoria de Cálculo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isDocumentos && activeDoc === 'eett'}
              onClick={() => {
                setActiveSection('documentos');
                setActiveDoc('eett');
              }}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                isDocumentos && activeDoc === 'eett'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Especificaciones Técnicas
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isPendientes}
              onClick={() => setActiveSection('pendientes')}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                isPendientes
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pendientes de Cámaras
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isDxf}
              onClick={() => setActiveSection('dxf')}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                isDxf
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tablas DXF
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isCarpeta}
              onClick={() => setActiveSection('carpeta')}
              className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                isCarpeta
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Carpeta de Ingreso
            </button>
          </div>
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
            title="Guardar avances del proyecto al instante (Ctrl+S)"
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
            title="Ver proyectos guardados, exportar o importar archivo JSON compartido"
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
          {isDocumentos && (
            <button
              type="button"
              onClick={() => setMobileView((v) => (v === 'form' ? 'preview' : 'form'))}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 bg-slate-50 text-slate-800 font-medium whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              {mobileView === 'form' ? 'Ver documento' : 'Editar'}
            </button>
          )}
        </div>
      </div>

      {/* Mobile step switcher */}
      {isDocumentos && (
        <div className="no-print md:hidden bg-white border-b border-slate-200 px-3 py-1.5 flex items-center gap-1 overflow-x-auto">
          {STEPS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                handleGoToStep(s.id);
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
      )}

      {exportError && (
        <div className="no-print bg-red-50 border-b border-red-200 px-6 py-2 text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{exportError}</span>
        </div>
      )}

      {/* Main Workspace: Full-width Pendientes | Full-width DXF Studio | Split Document Workspace */}
      {isPendientes ? (
        <main className="flex-1 flex flex-col min-h-0 bg-[#F4F6F8]">
          <PendientesWorkspace
            state={project.pendientes}
            onChange={handlePendientesChange}
          />
        </main>
      ) : isDxf ? (
        <main className="flex-1 flex flex-col min-h-0 bg-[#14181F]">
          <DxfTablesWorkspace
            project={project}
            settings={project.dxfSettings}
            onChangeSettings={handleDxfSettingsChange}
          />
        </main>
      ) : isCarpeta ? (
        <main className="flex-1 flex flex-col min-h-0 bg-[#F4F6F8]">
          <CarpetaIngresoWorkspace
            project={project}
            config={project.carpetaIngreso}
            uploadedFiles={uploadedPdfs}
            canExportMemoria={canExportMemoria}
            onChangeConfig={handleCarpetaIngresoChange}
            onUploadFile={handleUploadCarpetaPdf}
            onUploadManyFiles={handleUploadManyCarpetaPdfs}
            onUpdateUploadedFile={handleUpdateCarpetaPdf}
            onRemoveFile={handleRemoveCarpetaPdf}
            onGoToSignaturesSetup={() => {
              setActiveSection('documentos');
              setStep(0);
              setMobileView('form');
            }}
          />
        </main>
      ) : (
      <main
        ref={mainRef}
        className={`flex-1 flex flex-col lg:flex-row min-h-0 ${isDragging ? 'select-none' : ''}`}
      >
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
                {step === 4 && <StepEett project={project} onChange={handlePatch} />}
                {step === 5 && (
                  <StepRevision
                    project={project}
                    activeDoc={activeDoc}
                    onChange={handlePatch}
                    onSelectDoc={(doc) => {
                      setActiveDoc(doc);
                      setMobileView('preview');
                    }}
                    onDownloadMemoriaPdf={handleDownloadMemoriaPdf}
                    onDownloadMemoriaWord={handleDownloadMemoriaWord}
                    onDownloadEettPdf={handleDownloadEettPdf}
                    onDownloadEettWord={handleDownloadEettWord}
                    exportingMemoriaPdf={exportingMemoriaPdf}
                    exportingMemoriaWord={exportingMemoriaWord}
                    exportingEettPdf={exportingEettPdf}
                    exportingEettWord={exportingEettWord}
                    onGoToStep={handleGoToStep}
                  />
                )}

                {/* Prev / Next Footer */}
                <div className="pt-6 border-t border-slate-200 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    disabled={step === 0}
                    onClick={() => handleGoToStep(Math.max(0, step - 1))}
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
                      onClick={() => handleGoToStep(Math.min(STEPS.length - 1, step + 1))}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      Siguiente
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={activePdfBusy || !activeCanExport}
                        onClick={handleActivePdfDownload}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold rounded-md bg-[#B91C1C] text-white hover:bg-[#991B1B] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="w-4 h-4" />
                        {isEettDoc ? 'PDF EETT' : 'PDF Memoria'}
                      </button>
                      <button
                        type="button"
                        disabled={activeWordBusy || !activeCanExport}
                        onClick={handleActiveWordDownload}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold rounded-md bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                      >
                        <FileDown className="w-4 h-4" />
                        {isEettDoc ? 'Word EETT' : 'Word Memoria'}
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
                  {isEettDoc ? 'Especificaciones Técnicas' : 'Memoria de Cálculo'} ({project.formatoPapel === 'a4' ? 'A4' : 'Carta'} ·{' '}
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
                {isEettDoc ? (
                  <EettPreview project={project} zoom={zoom} />
                ) : (
                  <MemoriaPreview project={project} zoom={zoom} />
                )}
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
      )}

      <SaveLoadModal
        open={saveModalOpen}
        project={project}
        uploadedFiles={uploadedPdfs}
        activeProjectName={activeProjectName}
        onClose={() => setSaveModalOpen(false)}
        onLoadProject={handleLoadProject}
        onLoadBackup={handleLoadFullBackup}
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
