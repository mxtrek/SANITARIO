import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Eye,
  FileArchive,
  FileCheck2,
  FileText,
  Folder,
  FolderUp,
  Loader2,
  PenTool,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CARPETA_PRESETS,
  computeCarpetaOutputNames,
  createDefaultCarpetaItems,
  downloadCarpetaIngresoZip,
  formatFileSize,
  matchPdfsToCarpetaItems,
  sanitizeCodeSuffix,
  sanitizeFileSegment,
  sanitizeFolderName,
  suggestCodeFromProject,
  triggerBlobDownload,
  type CarpetaIngresoConfig,
  type CarpetaIngresoItem,
  type UploadedPdfFile,
} from '../lib/carpetaIngreso';
import { generateEettPdfBlob } from '../lib/eettPdfExport';
import { generateMemoriaPdfBlob } from '../lib/pdfExport';
import { exportFullProjectBackupZip } from '../lib/projectStorage';
import type { ProjectData } from '../lib/types';
import { PlanSignatureModal } from './PlanSignatureModal';

interface CarpetaIngresoWorkspaceProps {
  project: ProjectData;
  config: CarpetaIngresoConfig;
  uploadedFiles: Record<string, UploadedPdfFile>;
  canExportMemoria: boolean;
  onChangeConfig: (
    next: CarpetaIngresoConfig | ((prev: CarpetaIngresoConfig) => CarpetaIngresoConfig)
  ) => void;
  onUploadFile: (itemId: string, file: File) => void;
  onUploadManyFiles: (entries: Record<string, File>) => void;
  onUpdateUploadedFile: (itemId: string, nextFile: UploadedPdfFile) => void;
  onRemoveFile: (itemId: string) => void;
  onGoToSignaturesSetup: () => void;
}

interface PreviewModalState {
  title: string;
  url: string;
  blob: Blob;
}

export function CarpetaIngresoWorkspace({
  project,
  config,
  uploadedFiles,
  canExportMemoria,
  onChangeConfig,
  onUploadFile,
  onUploadManyFiles,
  onUpdateUploadedFile,
  onRemoveFile,
  onGoToSignaturesSetup,
}: CarpetaIngresoWorkspaceProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [showAddRow, setShowAddRow] = useState(false);
  const [newDocName, setNewDocName] = useState('');
  const [newDocUseCode, setNewDocUseCode] = useState(true);
  const [buildingZip, setBuildingZip] = useState(false);
  const [buildingBackup, setBuildingBackup] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [unmatchedFiles, setUnmatchedFiles] = useState<File[]>([]);
  const [signingItemId, setSigningItemId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [previewModal, setPreviewModal] = useState<PreviewModalState | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = folderInputRef.current;
    if (!el) return;
    el.setAttribute('webkitdirectory', '');
    el.setAttribute('directory', '');
  }, []);

  useEffect(() => {
    return () => {
      if (previewModal?.url) {
        URL.revokeObjectURL(previewModal.url);
      }
    };
  }, [previewModal]);

  const computedNames = useMemo(() => computeCarpetaOutputNames(config), [config]);
  const cleanFolderName = sanitizeFolderName(config.folderName);
  const cleanCode = sanitizeCodeSuffix(config.codigoSufijo);
  const suggestedCode = useMemo(() => suggestCodeFromProject(project), [project]);

  const stats = useMemo(() => {
    let includedTotal = 0;
    let readyCount = 0;
    let missingUploads = 0;

    for (const item of config.items) {
      if (!item.included) continue;
      includedTotal += 1;
      if (item.source === 'app_eett' || item.source === 'app_memoria') {
        readyCount += 1;
      } else if (uploadedFiles[item.id]) {
        readyCount += 1;
      } else {
        missingUploads += 1;
      }
    }
    return { includedTotal, readyCount, missingUploads };
  }, [config.items, uploadedFiles]);

  const updateItem = (id: string, patch: Partial<CarpetaIngresoItem>) => {
    onChangeConfig((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    onChangeConfig((prev) => {
      if (target < 0 || target >= prev.items.length) return prev;
      const next = [...prev.items];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...prev, items: next };
    });
  };

  const removeItemRow = (item: CarpetaIngresoItem) => {
    if (item.source !== 'upload') return;
    onRemoveFile(item.id);
    onChangeConfig((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.id !== item.id),
    }));
  };

  const handleAddDocument = (baseNameRaw: string, includeProjectCode: boolean) => {
    const trimmed = baseNameRaw.trim().toUpperCase();
    if (!trimmed) return;
    const id = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onChangeConfig((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id,
          source: 'upload',
          baseName: trimmed,
          includeProjectCode,
          included: true,
        },
      ],
    }));
    setNewDocName('');
    setNewDocUseCode(true);
    setShowAddRow(false);
  };

  const handleResetDefaultList = () => {
    onChangeConfig((prev) => ({
      ...prev,
      items: createDefaultCarpetaItems(),
    }));
    setEditingId(null);
    setFeedback({
      type: 'success',
      text: 'Lista base restablecida con el orden estándar de ingreso.',
    });
  };

  const acceptPdfFile = (itemId: string, file: File | undefined | null) => {
    if (!file) return;
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setFeedback({
        type: 'error',
        text: `El archivo "${file.name}" no es un PDF. Sube únicamente archivos .pdf.`,
      });
      return;
    }
    setFeedback(null);
    onUploadFile(itemId, file);
  };

  const handleFolderSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (fileList.length === 0) return;

    const { matched, unmatched } = matchPdfsToCarpetaItems(fileList, config.items);
    const matchedCount = Object.keys(matched).length;

    if (matchedCount === 0 && unmatched.length === 0) {
      setFeedback({
        type: 'warning',
        text: 'No se encontraron archivos PDF dentro de la carpeta seleccionada.',
      });
      return;
    }

    if (matchedCount > 0) {
      onUploadManyFiles(matched);
    }
    setUnmatchedFiles(unmatched);

    if (matchedCount > 0 && unmatched.length === 0) {
      setFeedback({
        type: 'success',
        text: `Se importaron y asignaron ${matchedCount} ${
          matchedCount === 1 ? 'PDF' : 'PDFs'
        } automáticamente desde la carpeta.`,
      });
    } else if (matchedCount > 0 && unmatched.length > 0) {
      setFeedback({
        type: 'warning',
        text: `Se asignaron ${matchedCount} ${
          matchedCount === 1 ? 'PDF' : 'PDFs'
        } automáticamente. Quedaron ${unmatched.length} sin asignar (puedes asignarlos abajo).`,
      });
    } else {
      setFeedback({
        type: 'warning',
        text: `Se encontraron ${unmatched.length} PDF en la carpeta, pero ningún nombre coincidió automáticamente. Asígnalos abajo en un clic.`,
      });
    }
  };

  const handleAssignUnmatched = (fileIdx: number, targetItemId: string) => {
    const file = unmatchedFiles[fileIdx];
    if (!file || !targetItemId) return;
    onUploadFile(targetItemId, file);
    setUnmatchedFiles((prev) => prev.filter((_, idx) => idx !== fileIdx));
  };

  const handleAddUnmatchedAsNewRow = (fileIdx: number) => {
    const file = unmatchedFiles[fileIdx];
    if (!file) return;
    const rawBase = file.name.replace(/\.pdf$/i, '').replace(/^\d+[_\s-]+/, '');
    const cleanBase = sanitizeFileSegment(rawBase).toUpperCase() || 'DOCUMENTO_ADICIONAL';
    const id = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    onChangeConfig((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id,
          source: 'upload',
          baseName: cleanBase,
          includeProjectCode: true,
          included: true,
        },
      ],
    }));
    onUploadFile(id, file);
    setUnmatchedFiles((prev) => prev.filter((_, idx) => idx !== fileIdx));
  };

  const handleExportFullBackup = async () => {
    setBuildingBackup(true);
    setFeedback(null);
    try {
      const res = await exportFullProjectBackupZip(project, uploadedFiles);
      setFeedback({
        type: 'success',
        text: `Respaldo completo "${res.zipFileName}" descargado (proyecto + ${res.pdfCount} ${
          res.pdfCount === 1 ? 'PDF' : 'PDFs'
        }). Puedes restaurarlo desde Proyectos / JSON.`,
      });
    } catch (err) {
      console.error(err);
      setFeedback({
        type: 'error',
        text: 'No se pudo generar el respaldo completo en ZIP.',
      });
    } finally {
      setBuildingBackup(false);
    }
  };

  const openPreview = async (item: CarpetaIngresoItem) => {
    const outName = computedNames[item.id]?.fileName ?? `${item.baseName}.pdf`;
    setFeedback(null);
    try {
      let blob: Blob | null = null;
      if (item.source === 'upload') {
        blob = uploadedFiles[item.id]?.blob ?? null;
      } else if (item.source === 'app_eett') {
        setBusyItemId(item.id);
        blob = await generateEettPdfBlob(project);
      } else if (item.source === 'app_memoria') {
        setBusyItemId(item.id);
        blob = await generateMemoriaPdfBlob(project);
      }
      if (!blob) return;

      if (previewModal?.url) {
        URL.revokeObjectURL(previewModal.url);
      }
      const url = URL.createObjectURL(blob);
      setPreviewModal({ title: outName, url, blob });
    } catch (err) {
      console.error(err);
      setFeedback({
        type: 'error',
        text: `No se pudo previsualizar ${outName}.`,
      });
    } finally {
      setBusyItemId(null);
    }
  };

  const downloadSingleItem = async (item: CarpetaIngresoItem) => {
    const outName = computedNames[item.id]?.fileName ?? `${item.baseName}.pdf`;
    setFeedback(null);
    try {
      if (item.source === 'upload') {
        const up = uploadedFiles[item.id];
        if (!up) return;
        triggerBlobDownload(up.blob, outName);
      } else if (item.source === 'app_eett') {
        setBusyItemId(item.id);
        const blob = await generateEettPdfBlob(project);
        triggerBlobDownload(blob, outName);
      } else if (item.source === 'app_memoria') {
        setBusyItemId(item.id);
        const blob = await generateMemoriaPdfBlob(project);
        triggerBlobDownload(blob, outName);
      }
    } catch (err) {
      console.error(err);
      setFeedback({
        type: 'error',
        text: `No se pudo descargar ${outName}.`,
      });
    } finally {
      setBusyItemId(null);
    }
  };

  const handleDownloadZip = async () => {
    if (stats.readyCount === 0) {
      setFeedback({
        type: 'warning',
        text: 'No hay archivos listos para incluir en el ZIP. Activa o sube al menos un PDF.',
      });
      return;
    }

    setBuildingZip(true);
    setFeedback(null);
    setProgressText('Preparando documentos…');

    try {
      const result = await downloadCarpetaIngresoZip(
        project,
        config,
        uploadedFiles,
        (stepLabel) => setProgressText(stepLabel)
      );

      if (result.skippedUploadNames.length > 0) {
        setFeedback({
          type: 'warning',
          text: `ZIP "${result.zipFileName}" descargado con ${result.includedFiles.length} PDF dentro de "${result.folderName}/". Se omitieron ${result.skippedUploadNames.length} pendientes sin cargar.`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: `ZIP "${result.zipFileName}" descargado con los ${result.includedFiles.length} archivos dentro de "${result.folderName}/".`,
        });
      }
    } catch (err) {
      console.error(err);
      setFeedback({
        type: 'error',
        text: 'No se pudo generar el archivo ZIP. Verifica los datos de Memoria/EETT e intenta nuevamente.',
      });
    } finally {
      setBuildingZip(false);
      setProgressText(null);
    }
  };

  return (
    <div className="flex-1 w-full bg-[#F4F6F8] py-5 px-4 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-4">
        {/* Top Configuration & Export Bar */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 lg:p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-5">
              <label
                htmlFor="carpeta-folder-name"
                className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1"
              >
                Nombre de carpeta dentro del ZIP
              </label>
              <div className="relative flex items-center">
                <Folder className="w-4 h-4 text-amber-500 absolute left-2.5 pointer-events-none" />
                <input
                  id="carpeta-folder-name"
                  type="text"
                  value={config.folderName}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({ ...prev, folderName: e.target.value }))
                  }
                  placeholder="ingreso alcantarillado"
                  className="w-full pl-8 pr-3 py-1.5 text-sm font-medium bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-slate-900"
                />
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="carpeta-codigo-sufijo"
                  className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                >
                  Código sufijo (todos los archivos)
                </label>
                {suggestedCode && cleanCode !== suggestedCode && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        codigoSufijo: suggestedCode,
                      }))
                    }
                    className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
                  >
                    Usar {suggestedCode}
                  </button>
                )}
              </div>
              <input
                id="carpeta-codigo-sufijo"
                type="text"
                value={config.codigoSufijo}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    codigoSufijo: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="Ej: PC117"
                className="w-full px-3 py-1.5 text-sm font-mono uppercase bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-slate-900"
              />
            </div>

            <div className="lg:col-span-3 flex flex-col justify-end">
              <div className="px-3 py-1.5 rounded-md bg-slate-50 border border-slate-200 text-xs flex items-center justify-between">
                <span className="text-slate-500">Listos para ZIP</span>
                <span
                  className={`font-semibold tabular-nums ${
                    stats.missingUploads === 0 && stats.includedTotal > 0
                      ? 'text-emerald-700'
                      : 'text-slate-900'
                  }`}
                >
                  {stats.readyCount} / {stats.includedTotal}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={buildingBackup || buildingZip}
              onClick={() => void handleExportFullBackup()}
              title="Descarga un ZIP con los datos del proyecto y todos los PDF cargados para abrirlo en otro equipo"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {buildingBackup ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Archive className="w-3.5 h-3.5" />
              )}
              Respaldo completo (.zip)
            </button>

            <button
              type="button"
              disabled={buildingZip || buildingBackup || stats.readyCount === 0}
              onClick={() => void handleDownloadZip()}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                buildingZip || buildingBackup || stats.readyCount === 0
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : 'bg-[#B91C1C] text-white hover:bg-[#991B1B]'
              }`}
            >
              {buildingZip ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {progressText || 'Generando ZIP…'}
                </>
              ) : (
                <>
                  <FileArchive className="w-4 h-4" />
                  Descargar ZIP ({stats.readyCount}{' '}
                  {stats.readyCount === 1 ? 'archivo' : 'archivos'})
                </>
              )}
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : feedback.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-current opacity-60 hover:opacity-100"
              aria-label="Cerrar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Explorer-style Folder Card */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {/* Folder Header / Breadcrumb */}
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Folder className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="text-sm font-semibold text-slate-900 truncate">
                {cleanFolderName}
              </span>
              <span className="text-xs text-slate-400">
                ({stats.includedTotal} {stats.includedTotal === 1 ? 'documento' : 'documentos'})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={folderInputRef}
                type="file"
                multiple
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={handleFolderSelected}
              />
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                title="Selecciona una carpeta de tu PC o sincronizada de OneDrive para cargar y asignar los PDF automáticamente"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-[#1D4ED8] text-white hover:bg-[#1E40AF] transition-colors"
              >
                <FolderUp className="w-3.5 h-3.5" />
                Importar carpeta
              </button>
              <button
                type="button"
                onClick={() => setShowAddRow((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar documento
              </button>
              <button
                type="button"
                onClick={handleResetDefaultList}
                title="Restablecer la lista base de 9 documentos"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Lista base
              </button>
            </div>
          </div>

          {/* Unmatched PDFs from imported folder */}
          {unmatchedFiles.length > 0 && (
            <div className="px-4 py-3 border-b border-amber-200 bg-amber-50/70 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-900">
                  PDFs de la carpeta sin asignar automáticamente ({unmatchedFiles.length})
                </span>
                <button
                  type="button"
                  onClick={() => setUnmatchedFiles([])}
                  className="text-[11px] font-medium text-amber-800 hover:text-amber-950"
                >
                  Descartar todos
                </button>
              </div>
              <div className="space-y-1.5">
                {unmatchedFiles.map((file, fIdx) => (
                  <div
                    key={`${file.name}-${file.size}-${fIdx}`}
                    className="flex flex-wrap items-center justify-between gap-2 bg-white border border-amber-200 rounded-md px-3 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-3.5 h-3.5 text-[#B91C1C] shrink-0" />
                      <span className="font-medium text-slate-900 truncate max-w-[260px]">
                        {file.name}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {formatFileSize(file.size)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) {
                            handleAssignUnmatched(fIdx, e.target.value);
                          }
                        }}
                        className="px-2 py-1 text-xs bg-white border border-slate-300 rounded text-slate-800 focus:outline-none focus:border-slate-900"
                      >
                        <option value="">Asignar a fila…</option>
                        {config.items
                          .filter((it) => it.source === 'upload')
                          .map((it) => (
                            <option key={it.id} value={it.id}>
                              {computedNames[it.id]?.order
                                ? `${String(computedNames[it.id].order).padStart(2, '0')}_`
                                : ''}
                              {it.baseName}
                              {uploadedFiles[it.id] ? ' (reemplazar)' : ''}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleAddUnmatchedAsNewRow(fIdx)}
                        className="px-2 py-1 text-[11px] font-medium rounded border border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                      >
                        + Nueva fila
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setUnmatchedFiles((prev) => prev.filter((_, i) => i !== fIdx))
                        }
                        aria-label={`Descartar ${file.name}`}
                        className="p-1 text-slate-400 hover:text-slate-800"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add Document Inline Panel */}
          {showAddRow && (
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newDocName}
                  onChange={(e) => setNewDocName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDocument(newDocName, newDocUseCode);
                    }
                  }}
                  placeholder="Nombre del documento (ej: CERTIFICADO DE INFORMACIONES PREVIAS)"
                  className="flex-1 min-w-[240px] px-3 py-1.5 text-xs uppercase bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-slate-900"
                />
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 select-none cursor-pointer px-2">
                  <input
                    type="checkbox"
                    checked={newDocUseCode}
                    onChange={(e) => setNewDocUseCode(e.target.checked)}
                    className="rounded border-slate-300 accent-slate-900"
                  />
                  Agregar sufijo {cleanCode ? `_${cleanCode}` : 'de código'}
                </label>
                <button
                  type="button"
                  disabled={!newDocName.trim()}
                  onClick={() => handleAddDocument(newDocName, newDocUseCode)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed"
                >
                  Agregar
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddRow(false)}
                  className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-800"
                >
                  Cancelar
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 mr-1">Frecuentes:</span>
                {CARPETA_PRESETS.map((preset) => (
                  <button
                    key={preset.baseName}
                    type="button"
                    onClick={() =>
                      handleAddDocument(preset.baseName, preset.includeProjectCode)
                    }
                    className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 bg-white text-slate-700 hover:border-slate-400 hover:text-slate-900 transition-colors"
                  >
                    + {preset.baseName}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Table Header */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-white text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 pl-4 pr-2 w-10 text-center">Inc.</th>
                  <th className="py-2.5 px-2 w-16 text-center">Orden</th>
                  <th className="py-2.5 px-3">Nombre final en carpeta</th>
                  <th className="py-2.5 px-3 w-[320px]">Origen / Archivo PDF</th>
                  <th className="py-2.5 pl-2 pr-4 w-32 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {config.items.map((item, idx) => {
                  const computed = computedNames[item.id];
                  const uploaded = uploadedFiles[item.id];
                  const isAppDoc = item.source !== 'upload';
                  const isEditing = editingId === item.id;
                  const isDragOver = dragOverId === item.id;
                  const isBusy = busyItemId === item.id;

                  return (
                    <tr
                      key={item.id}
                      onDragOver={(e) => {
                        if (isAppDoc) return;
                        e.preventDefault();
                        if (dragOverId !== item.id) setDragOverId(item.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverId === item.id) setDragOverId(null);
                      }}
                      onDrop={(e) => {
                        if (isAppDoc) return;
                        e.preventDefault();
                        setDragOverId(null);
                        const file = e.dataTransfer.files?.[0];
                        acceptPdfFile(item.id, file);
                      }}
                      className={`transition-colors ${
                        !item.included
                          ? 'bg-slate-50/70 opacity-60'
                          : isDragOver
                          ? 'bg-red-50/70 ring-1 ring-inset ring-[#B91C1C]'
                          : 'hover:bg-slate-50/60'
                      }`}
                    >
                      {/* Include checkbox */}
                      <td className="py-3 pl-4 pr-2 text-center align-middle">
                        <input
                          type="checkbox"
                          checked={item.included}
                          onChange={(e) =>
                            updateItem(item.id, { included: e.target.checked })
                          }
                          aria-label={`Incluir ${item.baseName}`}
                          className="w-4 h-4 rounded border-slate-300 accent-slate-900 cursor-pointer"
                        />
                      </td>

                      {/* Reorder buttons */}
                      <td className="py-3 px-2 align-middle">
                        <div className="flex items-center justify-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveItem(idx, -1)}
                            title="Subir en el orden"
                            className="p-1 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === config.items.length - 1}
                            onClick={() => moveItem(idx, 1)}
                            title="Bajar en el orden"
                            className="p-1 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-30 disabled:pointer-events-none"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>

                      {/* Renamed output filename */}
                      <td className="py-3 px-3 align-middle">
                        <div className="flex items-start gap-2.5">
                          <div
                            className={`mt-0.5 w-7 h-7 rounded flex items-center justify-center shrink-0 border ${
                              isAppDoc || uploaded
                                ? 'bg-red-50 border-red-200 text-[#B91C1C]'
                                : 'bg-slate-50 border-slate-200 text-slate-400'
                            }`}
                          >
                            <FileText className="w-4 h-4" />
                          </div>

                          <div className="min-w-0 flex-1">
                            {isEditing ? (
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  autoFocus
                                  value={item.baseName}
                                  onChange={(e) =>
                                    updateItem(item.id, {
                                      baseName: e.target.value.toUpperCase(),
                                    })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === 'Escape') {
                                      setEditingId(null);
                                    }
                                  }}
                                  className="flex-1 min-w-[180px] px-2 py-1 text-xs font-mono uppercase bg-white border border-slate-400 rounded text-slate-900 focus:outline-none focus:border-slate-900"
                                />
                                <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={item.includeProjectCode}
                                    onChange={(e) =>
                                      updateItem(item.id, {
                                        includeProjectCode: e.target.checked,
                                      })
                                    }
                                    className="rounded border-slate-300 accent-slate-900"
                                  />
                                  Sufijo código
                                </label>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="px-2 py-1 text-[11px] font-semibold rounded bg-slate-900 text-white"
                                >
                                  Listo
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 group">
                                <span
                                  className={`font-mono text-[13px] font-medium break-all ${
                                    item.included
                                      ? 'text-slate-900'
                                      : 'text-slate-500 line-through'
                                  }`}
                                >
                                  {computed?.fileName ?? `${item.baseName}.pdf`}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(item.id)}
                                  title="Editar nombre o sufijo"
                                  className="opacity-40 group-hover:opacity-100 p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-opacity shrink-0"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              </div>
                            )}

                            {!isEditing && (
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                {item.source === 'app_eett' && (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                    <Sparkles className="w-3 h-3" />
                                    Generado desde Especificaciones Técnicas
                                  </span>
                                )}
                                {item.source === 'app_memoria' && (
                                  <span
                                    className={`inline-flex items-center gap-1 font-medium ${
                                      canExportMemoria
                                        ? 'text-emerald-700'
                                        : 'text-amber-700'
                                    }`}
                                  >
                                    <Sparkles className="w-3 h-3" />
                                    {canExportMemoria
                                      ? 'Generado desde Memoria de Cálculo'
                                      : 'Generado desde Memoria (Tabla N°2 sin validar)'}
                                  </span>
                                )}
                                {item.source === 'upload' && !uploaded && (
                                  <span>
                                    Arrastra un PDF aquí o usa el botón Subir PDF
                                  </span>
                                )}
                                {item.source === 'upload' && uploaded && (
                                  <span className="truncate max-w-[360px]">
                                    Original: {uploaded.fileName}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Source / Upload slot */}
                      <td className="py-3 px-3 align-middle">
                        {isAppDoc ? (
                          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-md">
                            <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                            Automático desde la app
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <input
                              ref={(el) => {
                                fileInputRefs.current[item.id] = el;
                              }}
                              type="file"
                              accept="application/pdf,.pdf"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                acceptPdfFile(item.id, file);
                                e.target.value = '';
                              }}
                            />

                            {uploaded ? (
                              <div className="w-full space-y-1.5">
                                <div className="flex items-center justify-between gap-2 w-full bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span className="text-slate-800 font-medium truncate">
                                      {uploaded.signedWith ? 'Plano firmado' : 'PDF cargado'}
                                    </span>
                                    <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                                      {formatFileSize(uploaded.size)}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        fileInputRefs.current[item.id]?.click()
                                      }
                                      className="px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded"
                                    >
                                      Cambiar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onRemoveFile(item.id)}
                                      title="Quitar PDF cargado"
                                      className="p-1 text-slate-400 hover:text-red-700 rounded"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {(item.id === 'plano-alc' || /PLANO/i.test(item.baseName)) && (
                                  <div className="flex items-center justify-between gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setSigningItemId(item.id)}
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded border transition-colors ${
                                        uploaded.signedWith
                                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                          : 'border-[#B91C1C]/30 bg-red-50/70 text-[#B91C1C] hover:bg-red-100/80'
                                      }`}
                                    >
                                      <PenTool className="w-3 h-3" />
                                      {uploaded.signedWith
                                        ? 'Editar firmas en plano'
                                        : 'Colocar firmas en plano'}
                                    </button>
                                    {uploaded.signedWith && (
                                      <span className="text-[11px] text-emerald-700 font-medium truncate">
                                        {[
                                          uploaded.signedWith.proyectista ? 'Proyectista' : '',
                                          uploaded.signedWith.propietario ? 'Propietario' : '',
                                        ]
                                          .filter(Boolean)
                                          .join(' + ')}
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  fileInputRefs.current[item.id]?.click()
                                }
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-dashed transition-colors ${
                                  isDragOver
                                    ? 'border-[#B91C1C] bg-red-50 text-[#B91C1C]'
                                    : 'border-slate-300 bg-white text-slate-700 hover:border-slate-900 hover:text-slate-900'
                                }`}
                              >
                                <Upload className="w-3.5 h-3.5" />
                                Subir PDF
                              </button>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Row actions */}
                      <td className="py-3 pl-2 pr-4 text-right align-middle">
                        <div className="inline-flex items-center justify-end gap-1">
                          {(isAppDoc || uploaded) && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void openPreview(item)}
                                title="Previsualizar PDF"
                                className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void downloadSingleItem(item)}
                                title={`Descargar ${computed?.fileName ?? 'PDF'}`}
                                className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {!isAppDoc && (
                            <button
                              type="button"
                              onClick={() => removeItemRow(item)}
                              title="Eliminar fila de la lista"
                              className="p-1.5 rounded text-slate-400 hover:text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Subtle footer summary */}
          <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              La numeración (<span className="font-mono">01_</span>,{' '}
              <span className="font-mono">02_</span>, …) se actualiza automáticamente al
              reordenar o desmarcar documentos.
            </span>
            <span>
              Estructura ZIP:{' '}
              <span className="font-mono text-slate-700">{cleanFolderName}/</span>
            </span>
          </div>
        </div>
      </div>

      {/* In-app PDF Preview Modal */}
      {previewModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onClick={() => {
            URL.revokeObjectURL(previewModal.url);
            setPreviewModal(null);
          }}
        >
          <div
            className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[#B91C1C] shrink-0" />
                <span className="text-sm font-mono font-semibold text-slate-900 truncate">
                  {previewModal.title}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    triggerBlobDownload(previewModal.blob, previewModal.title)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(previewModal.url);
                    setPreviewModal(null);
                  }}
                  className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                  aria-label="Cerrar vista previa"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100">
              <iframe
                src={previewModal.url}
                title={previewModal.title}
                className="w-full h-full border-0"
              />
            </div>
          </div>
        </div>
      )}
      {/* Plan Signature Placement Modal */}
      {signingItemId && uploadedFiles[signingItemId] && (
        <PlanSignatureModal
          open
          fileTitle={computedNames[signingItemId]?.fileName ?? uploadedFiles[signingItemId].fileName}
          uploadedFile={uploadedFiles[signingItemId]}
          firmaProyectista={project.firmaImageDataUrl}
          firmaPropietario={project.firmaPropietarioImageDataUrl}
          proyectistaNombre={project.proyectista}
          propietarioNombre={project.propietario}
          onClose={() => setSigningItemId(null)}
          onApplySignedPdf={(signedBlob, originalBlob, signedWith) => {
            const existing = uploadedFiles[signingItemId];
            if (!existing) return;
            onUpdateUploadedFile(signingItemId, {
              ...existing,
              blob: signedBlob,
              size: signedBlob.size,
              originalBlob,
              signedWith,
            });
            setFeedback({
              type: 'success',
              text: `Firmas aplicadas correctamente sobre ${
                computedNames[signingItemId]?.fileName ?? existing.fileName
              }.`,
            });
          }}
          onRevertOriginal={() => {
            const existing = uploadedFiles[signingItemId];
            if (!existing || !existing.originalBlob) return;
            onUpdateUploadedFile(signingItemId, {
              fileName: existing.fileName,
              size: existing.originalBlob.size,
              lastModified: existing.lastModified,
              blob: existing.originalBlob,
            });
            setFeedback({
              type: 'success',
              text: 'Se restauró el plano original sin firmas.',
            });
          }}
          onGoToSignaturesSetup={onGoToSignaturesSetup}
        />
      )}
    </div>
  );
}
