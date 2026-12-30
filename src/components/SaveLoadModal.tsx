import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  FolderOpen,
  Loader2,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { UploadedPdfFile } from '../lib/carpetaIngreso';
import {
  deleteSavedProject,
  exportFullProjectBackupZip,
  exportProjectToJsonFile,
  getSuggestedProjectName,
  hydrateProjectData,
  listSavedProjects,
  parseImportedBackupZip,
  parseImportedProjectJson,
  saveProjectToBrowser,
  type SavedProjectRecord,
} from '../lib/projectStorage';
import type { ProjectData } from '../lib/types';

interface SaveLoadModalProps {
  open: boolean;
  project: ProjectData;
  uploadedFiles: Record<string, UploadedPdfFile>;
  activeProjectName?: string | null;
  onClose: () => void;
  onLoadProject: (loaded: ProjectData, message: string, projectName?: string) => void;
  onLoadBackup: (
    loaded: ProjectData,
    restoredFiles: Record<string, UploadedPdfFile>,
    message: string
  ) => void;
  onSavedProjectName?: (name: string) => void;
  onNotify: (message: string) => void;
}

export function SaveLoadModal({
  open,
  project,
  uploadedFiles,
  activeProjectName,
  onClose,
  onLoadProject,
  onLoadBackup,
  onSavedProjectName,
  onNotify,
}: SaveLoadModalProps) {
  const [savedList, setSavedList] = useState<SavedProjectRecord[]>([]);
  const [projectName, setProjectName] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    setSavedList(listSavedProjects());
    setProjectName(activeProjectName?.trim() || getSuggestedProjectName(project));
    setFeedback(null);
  }, [open, project, activeProjectName]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSaveBrowser = (e: React.FormEvent) => {
    e.preventDefault();
    const res = saveProjectToBrowser(projectName, project);
    if (!res.ok) {
      setFeedback({ type: 'error', text: res.error });
      return;
    }
    setSavedList(res.list);
    setFeedback({
      type: 'ok',
      text: `Proyecto "${res.saved.name}" guardado en este navegador.`,
    });
    onSavedProjectName?.(res.saved.name);
    onNotify(`Guardado "${res.saved.name}"`);
  };

  const handleExportJson = () => {
    const fileName = exportProjectToJsonFile(project);
    setFeedback({ type: 'ok', text: `Archivo exportado: ${fileName}` });
    onNotify(`Exportado ${fileName}`);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedProjectJson(text);
      if (!parsed.ok) {
        setFeedback({ type: 'error', text: parsed.error });
      } else {
        onLoadProject(parsed.project, `Proyecto cargado desde ${file.name}`);
        onClose();
      }
    } catch {
      setFeedback({ type: 'error', text: 'No se pudo leer el archivo seleccionado.' });
    } finally {
      e.target.value = '';
    }
  };

  const uploadedPdfCount = Object.keys(uploadedFiles).length;

  const handleExportBackupZip = async () => {
    setBackupBusy(true);
    setFeedback(null);
    try {
      const res = await exportFullProjectBackupZip(project, uploadedFiles);
      setFeedback({
        type: 'ok',
        text: `Respaldo completo exportado: ${res.zipFileName} (${res.pdfCount} ${
          res.pdfCount === 1 ? 'PDF' : 'PDFs'
        }).`,
      });
      onNotify(`Respaldo ${res.zipFileName} exportado`);
    } catch {
      setFeedback({
        type: 'error',
        text: 'No se pudo generar el respaldo completo (.zip).',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportBackupZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupBusy(true);
    setFeedback(null);
    try {
      const parsed = await parseImportedBackupZip(file);
      if (!parsed.ok) {
        setFeedback({ type: 'error', text: parsed.error });
      } else {
        onLoadBackup(
          parsed.project,
          parsed.uploadedFiles,
          `Respaldo cargado desde ${file.name} (${parsed.pdfCount} ${
            parsed.pdfCount === 1 ? 'PDF' : 'PDFs'
          })`
        );
        onClose();
      }
    } catch {
      setFeedback({
        type: 'error',
        text: 'No se pudo leer el archivo ZIP de respaldo.',
      });
    } finally {
      setBackupBusy(false);
      e.target.value = '';
    }
  };

  const handleLoadRecord = (rec: SavedProjectRecord) => {
    const hydrated = hydrateProjectData(rec.data as unknown as Record<string, unknown>);
    onLoadProject(hydrated, `Proyecto "${rec.name}" cargado`, rec.name);
    onClose();
  };

  const handleDeleteRecord = (id: string, name: string) => {
    const next = deleteSavedProject(id);
    setSavedList(next);
    setFeedback({ type: 'ok', text: `Se eliminó "${name}" de los proyectos guardados.` });
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('es-CL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-load-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="save-load-modal-title" className="text-base font-semibold text-slate-900">
              Guardar, exportar o cargar proyecto
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Respalda tus datos en un archivo JSON o guárdalos en este navegador para retomarlos después.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-6 max-h-[78vh] overflow-y-auto clean-scroll">
          {feedback && (
            <div
              className={`p-3 rounded-md border text-xs flex items-start gap-2 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Section 1: Export / Import JSON file */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-900">
              Archivo de datos liviano (.json)
            </h3>
            <p className="text-xs text-slate-600">
              Guarda en un archivo liviano los datos del proyecto (Memoria, EETT, Pendientes, Tablas DXF y lista de Carpeta de Ingreso) sin incluir los PDF adjuntos.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar datos (.json)
              </button>

              <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                Cargar archivo (.json)
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleImportJson}
                />
              </label>
            </div>
          </section>

          {/* Section 1b: Full Backup (.zip) with PDFs */}
          <section className="space-y-2.5 pt-5 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900">
                Respaldo completo (.zip)
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {uploadedPdfCount} {uploadedPdfCount === 1 ? 'PDF cargado' : 'PDFs cargados'}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Empaqueta todo el proyecto junto con los PDF subidos en Carpeta de Ingreso para trasladarlo a otro equipo y restaurarlo completo.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => void handleExportBackupZip()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {backupBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Archive className="w-3.5 h-3.5" />
                )}
                Respaldo completo (.zip)
              </button>

              <label
                className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-md border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap ${
                  backupBusy ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                Restaurar respaldo (.zip)
                <input
                  type="file"
                  accept=".zip,application/zip"
                  className="hidden"
                  onChange={handleImportBackupZip}
                />
              </label>
            </div>
          </section>

          {/* Section 2: Save current project in browser */}
          <section className="space-y-3 pt-5 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-900">
              Guardar en este navegador
            </h3>
            <form onSubmit={handleSaveBrowser} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Nombre del proyecto (ej. Lote 3 - Opazo)"
                className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#B91C1C] text-white hover:bg-[#991B1B] transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                Guardar ahora
              </button>
            </form>
          </section>

          {/* Section 3: Saved list */}
          <section className="space-y-2.5 pt-5 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Proyectos guardados
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {savedList.length} {savedList.length === 1 ? 'proyecto' : 'proyectos'}
              </span>
            </div>

            {savedList.length === 0 ? (
              <div className="p-4 border border-dashed border-slate-300 rounded-md text-xs text-slate-500 text-center">
                Aún no has guardado proyectos en la lista. Usa &ldquo;Guardar ahora&rdquo; arriba o exporta un archivo .json.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                {savedList.map((rec) => {
                  const tramoCount = Array.isArray(rec.data.pendientes?.tramos)
                    ? rec.data.pendientes.tramos.length
                    : 0;
                  return (
                    <div
                      key={rec.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {rec.name}
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span>{rec.data.comuna || 'Sin comuna'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {tramoCount} {tramoCount === 1 ? 'tramo' : 'tramos'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatDate(rec.updatedAt)}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLoadRecord(rec)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          Cargar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(rec.id, rec.name)}
                          aria-label={`Eliminar ${rec.name}`}
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
