import JSZip from 'jszip';
import {
  hydrateCarpetaIngresoConfig,
  triggerBlobDownload,
  type UploadedPdfFile,
} from './carpetaIngreso';
import { createBlankProject } from './defaults';
import { isValidTipografia } from './docFonts';
import { hydrateDxfSettings } from './dxfExport';
import { createBlankPendientesState, hydratePendientesState } from './pendientesCalc';
import type { ProjectData } from './types';

const SAVED_LIST_KEY = 'memoria_alcantarillado_saved_list_v1';
const EXPORT_FORMAT_VERSION = 3;
const BACKUP_ZIP_FORMAT_VERSION = 1;

export interface SavedProjectRecord {
  id: string;
  name: string;
  updatedAt: string;
  data: ProjectData;
}

interface ExportEnvelope {
  app: 'proyecto-sanitario';
  version: number;
  exportedAt: string;
  project: ProjectData;
}

export function getSuggestedProjectName(project: ProjectData): string {
  const parts = [
    project.identificacionLote.trim(),
    project.propietario.trim(),
    project.comuna.trim(),
  ].filter(Boolean);
  return parts.length > 0 ? parts.slice(0, 2).join(' - ') : 'Proyecto sin nombre';
}

export function listSavedProjects(): SavedProjectRecord[] {
  try {
    const raw = localStorage.getItem(SAVED_LIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedProjectRecord =>
        item &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.updatedAt === 'string' &&
        item.data &&
        typeof item.data === 'object'
    );
  } catch {
    return [];
  }
}

export function saveProjectToBrowser(
  name: string,
  data: ProjectData
): { ok: true; list: SavedProjectRecord[]; saved: SavedProjectRecord } | { ok: false; error: string } {
  const trimmed = name.trim() || getSuggestedProjectName(data);
  const existing = listSavedProjects();
  const now = new Date().toISOString();
  const matchIdx = existing.findIndex(
    (item) => item.name.toLowerCase() === trimmed.toLowerCase()
  );

  let saved: SavedProjectRecord;
  let next: SavedProjectRecord[];

  const cleanData = hydrateProjectData(data as unknown as Record<string, unknown>);
  if (matchIdx >= 0) {
    saved = {
      ...existing[matchIdx],
      name: trimmed,
      updatedAt: now,
      data: cleanData,
    };
    next = [saved, ...existing.filter((_, i) => i !== matchIdx)];
  } else {
    saved = {
      id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      updatedAt: now,
      data: cleanData,
    };
    next = [saved, ...existing];
  }

  try {
    localStorage.setItem(SAVED_LIST_KEY, JSON.stringify(next));
    return { ok: true, list: next, saved };
  } catch {
    return {
      ok: false,
      error:
        'No hubo espacio suficiente en el navegador (pueden haber imágenes muy pesadas en logo o firma). Usa "Exportar archivo (.json)" para guardar un respaldo completo.',
    };
  }
}

export function deleteSavedProject(id: string): SavedProjectRecord[] {
  const next = listSavedProjects().filter((item) => item.id !== id);
  try {
    localStorage.setItem(SAVED_LIST_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function exportProjectToJsonFile(project: ProjectData): string {
  const cleanProject = hydrateProjectData(project as unknown as Record<string, unknown>);
  const envelope: ExportEnvelope = {
    app: 'proyecto-sanitario',
    version: EXPORT_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    project: cleanProject,
  };

  const baseName = (
    project.identificacionLote ||
    project.propietario ||
    'proyecto'
  )
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();

  const fileName = `PROYECTO_SANITARIO_${baseName || 'PROYECTO'}.json`;
  const blob = new Blob([JSON.stringify(envelope, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return fileName;
}

export function hydrateProjectData(rawObj: Record<string, unknown>): ProjectData {
  const blank = createBlankProject();
  const src = rawObj as Partial<ProjectData>;

  // Only keep active schema keys (drops obsolete fields like ultimoAnalisisPlano, cotaColectorInfo, conical camera props)
  const merged: ProjectData = {
    codigoProyecto: typeof src.codigoProyecto === 'string' ? src.codigoProyecto : blank.codigoProyecto,
    identificacionLote: typeof src.identificacionLote === 'string' ? src.identificacionLote : blank.identificacionLote,
    propietario: typeof src.propietario === 'string' ? src.propietario : blank.propietario,
    direccion: typeof src.direccion === 'string' ? src.direccion : blank.direccion,
    sector: typeof src.sector === 'string' ? src.sector : blank.sector,
    comuna: typeof src.comuna === 'string' ? src.comuna : blank.comuna,
    mesAnio: typeof src.mesAnio === 'string' ? src.mesAnio : blank.mesAnio,
    tipoInstalacionId: typeof src.tipoInstalacionId === 'string' ? src.tipoInstalacionId : blank.tipoInstalacionId,
    tipoInstalacionTexto: typeof src.tipoInstalacionTexto === 'string' ? src.tipoInstalacionTexto : blank.tipoInstalacionTexto,
    numeroUsuarios: typeof src.numeroUsuarios === 'number' && Number.isFinite(src.numeroUsuarios) ? src.numeroUsuarios : blank.numeroUsuarios,
    etiquetaUsuarios: typeof src.etiquetaUsuarios === 'string' ? src.etiquetaUsuarios : blank.etiquetaUsuarios,
    materialRed: typeof src.materialRed === 'string' ? src.materialRed : blank.materialRed,
    formatoPapel: src.formatoPapel === 'a4' ? 'a4' : 'letter',
    tipografia: isValidTipografia(src.tipografia) ? src.tipografia : 'narrow',

    proyectista: typeof src.proyectista === 'string' ? src.proyectista : blank.proyectista,
    proyectistaTitulo: typeof src.proyectistaTitulo === 'string' ? src.proyectistaTitulo : blank.proyectistaTitulo,
    proyectistaEmail: typeof src.proyectistaEmail === 'string' ? src.proyectistaEmail : blank.proyectistaEmail,
    proyectistaTelefono: typeof src.proyectistaTelefono === 'string' ? src.proyectistaTelefono : blank.proyectistaTelefono,
    logoTexto: typeof src.logoTexto === 'string' ? src.logoTexto : blank.logoTexto,
    logoImageDataUrl: typeof src.logoImageDataUrl === 'string' ? src.logoImageDataUrl : null,
    firmaImageDataUrl: typeof src.firmaImageDataUrl === 'string' ? src.firmaImageDataUrl : null,
    firmaPropietarioImageDataUrl:
      typeof src.firmaPropietarioImageDataUrl === 'string'
        ? src.firmaPropietarioImageDataUrl
        : null,
    incluirQR: typeof src.incluirQR === 'boolean' ? src.incluirQR : blank.incluirQR,
    incluirTabla3CuatroPorCiento:
      typeof src.incluirTabla3CuatroPorCiento === 'boolean'
        ? src.incluirTabla3CuatroPorCiento
        : blank.incluirTabla3CuatroPorCiento,

    tipoSolucion: src.tipoSolucion === 'publica' ? 'publica' : 'particular',
    incluirCamarasInspeccion: typeof src.incluirCamarasInspeccion === 'boolean' ? src.incluirCamarasInspeccion : blank.incluirCamarasInspeccion,
    tipoCamaraInspeccion: src.tipoCamaraInspeccion === 'circular' ? 'circular' : 'rectangular',
    profundidadMaxCamara:
      src.profundidadMaxCamara === '1_a_2' || src.profundidadMaxCamara === 'mayor_2'
        ? src.profundidadMaxCamara
        : 'hasta_1',
    camarasPrefabs: typeof src.camarasPrefabs === 'boolean' ? src.camarasPrefabs : blank.camarasPrefabs,

    incluirDesgrasadoras: typeof src.incluirDesgrasadoras === 'boolean' ? src.incluirDesgrasadoras : blank.incluirDesgrasadoras,
    desgrasadoras: blank.desgrasadoras,

    incluirCortadoraJabon: typeof src.incluirCortadoraJabon === 'boolean' ? src.incluirCortadoraJabon : blank.incluirCortadoraJabon,
    cortadoraJabon: blank.cortadoraJabon,

    tipoTratamiento:
      src.tipoTratamiento === 'planta_prefabricada' ||
      src.tipoTratamiento === 'fosa_prefabricada' ||
      src.tipoTratamiento === 'fosa_obra' ||
      src.tipoTratamiento === 'ninguno'
        ? src.tipoTratamiento
        : blank.tipoTratamiento,
    modeloTratamiento: typeof src.modeloTratamiento === 'string' ? src.modeloTratamiento : blank.modeloTratamiento,
    sistemaTratamientoDescripcion:
      typeof src.sistemaTratamientoDescripcion === 'string'
        ? src.sistemaTratamientoDescripcion
        : blank.sistemaTratamientoDescripcion,
    dotacion: typeof src.dotacion === 'number' && Number.isFinite(src.dotacion) ? src.dotacion : blank.dotacion,
    porcentajeLodos: typeof src.porcentajeLodos === 'number' && Number.isFinite(src.porcentajeLodos) ? src.porcentajeLodos : blank.porcentajeLodos,
    volumenUtilDisponibleLitros:
      typeof src.volumenUtilDisponibleLitros === 'number' && Number.isFinite(src.volumenUtilDisponibleLitros)
        ? src.volumenUtilDisponibleLitros
        : blank.volumenUtilDisponibleLitros,
    capacidadTotalTratamientoLitros:
      typeof src.capacidadTotalTratamientoLitros === 'number' && Number.isFinite(src.capacidadTotalTratamientoLitros)
        ? src.capacidadTotalTratamientoLitros
        : undefined,
    frecuenciaLimpiezaTratamiento:
      typeof src.frecuenciaLimpiezaTratamiento === 'string'
        ? src.frecuenciaLimpiezaTratamiento
        : blank.frecuenciaLimpiezaTratamiento,

    incluirCamaraContacto: typeof src.incluirCamaraContacto === 'boolean' ? src.incluirCamaraContacto : blank.incluirCamaraContacto,
    retencionMinCamaraContacto:
      typeof src.retencionMinCamaraContacto === 'number' && Number.isFinite(src.retencionMinCamaraContacto)
        ? src.retencionMinCamaraContacto
        : blank.retencionMinCamaraContacto,
    volumenProyectadoCamaraContacto:
      typeof src.volumenProyectadoCamaraContacto === 'number' && Number.isFinite(src.volumenProyectadoCamaraContacto)
        ? src.volumenProyectadoCamaraContacto
        : blank.volumenProyectadoCamaraContacto,

    tipoInfiltracion:
      src.tipoInfiltracion === 'dren' ||
      src.tipoInfiltracion === 'pozo' ||
      src.tipoInfiltracion === 'ambos' ||
      src.tipoInfiltracion === 'ninguno'
        ? src.tipoInfiltracion
        : blank.tipoInfiltracion,
    calicatasMinutos:
      Array.isArray(src.calicatasMinutos) && src.calicatasMinutos.length > 0
        ? src.calicatasMinutos.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0)
        : blank.calicatasMinutos,
    tasaManualOverride: typeof src.tasaManualOverride === 'boolean' ? src.tasaManualOverride : blank.tasaManualOverride,
    tasaDrenManual: typeof src.tasaDrenManual === 'number' && Number.isFinite(src.tasaDrenManual) ? src.tasaDrenManual : blank.tasaDrenManual,
    tasaPozoManual: typeof src.tasaPozoManual === 'number' && Number.isFinite(src.tasaPozoManual) ? src.tasaPozoManual : blank.tasaPozoManual,

    profundidadUtilDren: typeof src.profundidadUtilDren === 'number' && Number.isFinite(src.profundidadUtilDren) ? src.profundidadUtilDren : blank.profundidadUtilDren,
    largoCadaDren: typeof src.largoCadaDren === 'number' && Number.isFinite(src.largoCadaDren) ? src.largoCadaDren : blank.largoCadaDren,
    numeroDrenes: typeof src.numeroDrenes === 'number' && Number.isFinite(src.numeroDrenes) ? src.numeroDrenes : blank.numeroDrenes,

    diametroUtilPozo: typeof src.diametroUtilPozo === 'number' && Number.isFinite(src.diametroUtilPozo) ? src.diametroUtilPozo : blank.diametroUtilPozo,
    profundidadProyectadaPozo:
      typeof src.profundidadProyectadaPozo === 'number' && Number.isFinite(src.profundidadProyectadaPozo)
        ? src.profundidadProyectadaPozo
        : blank.profundidadProyectadaPozo,

    empresaSanitaria: typeof src.empresaSanitaria === 'string' ? src.empresaSanitaria : blank.empresaSanitaria,
    diametroUnionDomiciliaria:
      typeof src.diametroUnionDomiciliaria === 'number' && Number.isFinite(src.diametroUnionDomiciliaria)
        ? src.diametroUnionDomiciliaria
        : blank.diametroUnionDomiciliaria,

    clasePrincipal: src.clasePrincipal === 2 || src.clasePrincipal === 3 ? src.clasePrincipal : 1,
    permitirClasesMixtas: typeof src.permitirClasesMixtas === 'boolean' ? src.permitirClasesMixtas : blank.permitirClasesMixtas,
    artefactos: blank.artefactos,

    artefactosValidados: typeof src.artefactosValidados === 'boolean' ? src.artefactosValidados : blank.artefactosValidados,
    validacionCheckbox: typeof src.validacionCheckbox === 'boolean' ? src.validacionCheckbox : blank.validacionCheckbox,
    validacionFecha: typeof src.validacionFecha === 'string' ? src.validacionFecha : null,

    notas: Array.isArray(src.notas) ? src.notas.filter((n): n is string => typeof n === 'string') : blank.notas,
    conclusionesExtra: typeof src.conclusionesExtra === 'string' ? src.conclusionesExtra : blank.conclusionesExtra,

    eett: blank.eett,
    pendientes: blank.pendientes,
    dxfSettings: blank.dxfSettings,
    carpetaIngreso: blank.carpetaIngreso,
  };

  if (merged.calicatasMinutos.length === 0) {
    merged.calicatasMinutos = blank.calicatasMinutos;
  }

  // Ensure artefactos always has the complete catalog with imported quantities/overrides
  if (Array.isArray(rawObj.artefactos)) {
    const incomingMap = new Map<string, Record<string, unknown>>();
    for (const item of rawObj.artefactos) {
      if (item && typeof item === 'object' && typeof (item as { id?: unknown }).id === 'string') {
        incomingMap.set((item as { id: string }).id, item as Record<string, unknown>);
      }
    }
    merged.artefactos = blank.artefactos.map((def) => {
      const found = incomingMap.get(def.id);
      if (!found) return def;
      return {
        ...def,
        cantidad:
          typeof found.cantidad === 'number' && Number.isFinite(found.cantidad) && found.cantidad >= 0
            ? Math.floor(found.cantidad)
            : 0,
        claseOverride:
          found.claseOverride === 1 || found.claseOverride === 2 || found.claseOverride === 3
            ? found.claseOverride
            : undefined,
        activoEnTabla1:
          typeof found.activoEnTabla1 === 'boolean' ? found.activoEnTabla1 : def.activoEnTabla1,
      };
    });
  }

  // Clean rectangular desgrasadoras (drops legacy conical fields)
  if (Array.isArray(rawObj.desgrasadoras)) {
    const defDg = blank.desgrasadoras[0];
    merged.desgrasadoras = rawObj.desgrasadoras.map((item, idx) => {
      const dg = (item && typeof item === 'object' ? item : {}) as Partial<ProjectData['desgrasadoras'][number]>;
      return {
        id: typeof dg.id === 'string' && dg.id ? dg.id : `dg-${idx + 1}`,
        numero: typeof dg.numero === 'number' ? dg.numero : idx + 1,
        recinto: typeof dg.recinto === 'string' ? dg.recinto : defDg.recinto,
        crm: typeof dg.crm === 'number' && Number.isFinite(dg.crm) ? dg.crm : defDg.crm,
        concentracionGrasas:
          typeof dg.concentracionGrasas === 'number' && Number.isFinite(dg.concentracionGrasas)
            ? dg.concentracionGrasas
            : defDg.concentracionGrasas,
        duracionJornada:
          typeof dg.duracionJornada === 'number' && Number.isFinite(dg.duracionJornada)
            ? dg.duracionJornada
            : defDg.duracionJornada,
        minutosRetencion:
          typeof dg.minutosRetencion === 'number' && Number.isFinite(dg.minutosRetencion)
            ? dg.minutosRetencion
            : defDg.minutosRetencion,
        ancho: typeof dg.ancho === 'number' && dg.ancho > 0 ? dg.ancho : 0.6,
        largo: typeof dg.largo === 'number' && dg.largo > 0 ? dg.largo : 1.2,
        profLiquido: typeof dg.profLiquido === 'number' && dg.profLiquido > 0 ? dg.profLiquido : 0.7,
        artefactos: Array.isArray(dg.artefactos) ? dg.artefactos : defDg.artefactos,
      };
    });
  }

  // Clean rectangular cortadoraJabon (drops legacy conical fields)
  if (rawObj.cortadoraJabon && typeof rawObj.cortadoraJabon === 'object') {
    const defCj = blank.cortadoraJabon;
    const cj = rawObj.cortadoraJabon as Partial<ProjectData['cortadoraJabon']>;
    merged.cortadoraJabon = {
      id: typeof cj.id === 'string' && cj.id ? cj.id : defCj.id,
      recinto: typeof cj.recinto === 'string' ? cj.recinto : defCj.recinto,
      crm: typeof cj.crm === 'number' && Number.isFinite(cj.crm) ? cj.crm : defCj.crm,
      concentracionGrasas:
        typeof cj.concentracionGrasas === 'number' && Number.isFinite(cj.concentracionGrasas)
          ? cj.concentracionGrasas
          : defCj.concentracionGrasas,
      duracionJornada:
        typeof cj.duracionJornada === 'number' && Number.isFinite(cj.duracionJornada)
          ? cj.duracionJornada
          : defCj.duracionJornada,
      minutosRetencion:
        typeof cj.minutosRetencion === 'number' && Number.isFinite(cj.minutosRetencion)
          ? cj.minutosRetencion
          : defCj.minutosRetencion,
      ancho: typeof cj.ancho === 'number' && cj.ancho > 0 ? cj.ancho : 0.7,
      largo: typeof cj.largo === 'number' && cj.largo > 0 ? cj.largo : 1.5,
      profLiquido: typeof cj.profLiquido === 'number' && cj.profLiquido > 0 ? cj.profLiquido : 0.7,
      artefactos: Array.isArray(cj.artefactos) ? cj.artefactos : defCj.artefactos,
    };
  }

  merged.eett = {
    ...blank.eett,
    ...(rawObj.eett && typeof rawObj.eett === 'object'
      ? (rawObj.eett as Partial<ProjectData['eett']>)
      : {
          solucionCamarasInspeccion: merged.camarasPrefabs ? 'prefab_hormigon' : 'in_situ',
          solucionDesgrasadoras: merged.camarasPrefabs ? 'prefab_infraplast' : 'in_situ',
          incluirCloradoraDecloradora: merged.incluirCamaraContacto,
        }),
  };
  merged.pendientes = hydratePendientesState(
    rawObj.pendientes,
    createBlankPendientesState()
  );
  merged.dxfSettings = hydrateDxfSettings(rawObj.dxfSettings);
  merged.carpetaIngreso = hydrateCarpetaIngresoConfig(rawObj.carpetaIngreso);

  return merged;
}

export function parseImportedProjectJson(
  jsonText: string
): { ok: true; project: ProjectData } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'El archivo no contiene un proyecto válido.' };
    }

    const candidate =
      'project' in parsed && parsed.project && typeof parsed.project === 'object'
        ? (parsed.project as Record<string, unknown>)
        : (parsed as Record<string, unknown>);

    const hasExpectedKeys =
      'artefactos' in candidate ||
      'propietario' in candidate ||
      'tipoSolucion' in candidate ||
      'direccion' in candidate ||
      'pendientes' in candidate ||
      'dxfSettings' in candidate ||
      'carpetaIngreso' in candidate;

    if (!hasExpectedKeys) {
      return {
        ok: false,
        error:
          'Este archivo JSON no corresponde a un proyecto sanitario exportado por la aplicación.',
      };
    }

    return { ok: true, project: hydrateProjectData(candidate) };
  } catch {
    return {
      ok: false,
      error: 'No se pudo leer el archivo JSON. Verifica que no esté dañado.',
    };
  }
}

// ---------------------------------------------------------------------------
// Full project backup (.zip): proyecto.json + all uploaded PDFs (no Base64 bloat)
// ---------------------------------------------------------------------------

interface BackupManifestFile {
  itemId: string;
  zipPath: string;
  originalFileName: string;
  size: number;
  lastModified: number;
}

interface BackupManifest {
  app: 'proyecto-sanitario-backup';
  version: number;
  createdAt: string;
  files: BackupManifestFile[];
}

export async function buildFullProjectBackupZipBlob(
  project: ProjectData,
  uploadedFiles: Record<string, UploadedPdfFile>
): Promise<{ blob: Blob; zipFileName: string; pdfCount: number }> {
  const cleanProject = hydrateProjectData(project as unknown as Record<string, unknown>);
  const now = new Date().toISOString();
  const envelope: ExportEnvelope = {
    app: 'proyecto-sanitario',
    version: EXPORT_FORMAT_VERSION,
    exportedAt: now,
    project: cleanProject,
  };

  const zip = new JSZip();
  zip.file('proyecto.json', JSON.stringify(envelope, null, 2));

  const validItemIds = new Set(cleanProject.carpetaIngreso.items.map((it) => it.id));
  const manifestFiles: BackupManifestFile[] = [];
  const pdfFolder = zip.folder('pdfs');

  let pdfIndex = 0;
  for (const [itemId, file] of Object.entries(uploadedFiles)) {
    if (!validItemIds.has(itemId) || !(file.blob instanceof Blob)) continue;
    pdfIndex += 1;
    const safeName = file.fileName
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '') || `documento_${pdfIndex}.pdf`;
    const zipPath = `pdfs/${String(pdfIndex).padStart(2, '0')}_${itemId}_${safeName}`;
    pdfFolder?.file(zipPath.slice('pdfs/'.length), file.blob, { compression: 'STORE' });
    manifestFiles.push({
      itemId,
      zipPath,
      originalFileName: file.fileName,
      size: file.size,
      lastModified: file.lastModified,
    });
  }

  const manifest: BackupManifest = {
    app: 'proyecto-sanitario-backup',
    version: BACKUP_ZIP_FORMAT_VERSION,
    createdAt: now,
    files: manifestFiles,
  };
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 3 },
  });

  const baseName = (
    cleanProject.carpetaIngreso.codigoSufijo ||
    cleanProject.identificacionLote ||
    cleanProject.propietario ||
    'proyecto'
  )
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();

  const zipFileName = `RESPALDO_PROYECTO_${baseName || 'PROYECTO'}.zip`;
  return { blob, zipFileName, pdfCount: manifestFiles.length };
}

export async function exportFullProjectBackupZip(
  project: ProjectData,
  uploadedFiles: Record<string, UploadedPdfFile>
): Promise<{ zipFileName: string; pdfCount: number }> {
  const { blob, zipFileName, pdfCount } = await buildFullProjectBackupZipBlob(
    project,
    uploadedFiles
  );
  triggerBlobDownload(blob, zipFileName);
  return { zipFileName, pdfCount };
}

export async function parseImportedBackupZip(
  zipInput: Blob | ArrayBuffer | Uint8Array
): Promise<
  | {
      ok: true;
      project: ProjectData;
      uploadedFiles: Record<string, UploadedPdfFile>;
      pdfCount: number;
    }
  | { ok: false; error: string }
> {
  try {
    const zip = await JSZip.loadAsync(zipInput);
    const projectEntry = zip.file('proyecto.json');
    if (!projectEntry) {
      return {
        ok: false,
        error:
          'Este archivo ZIP no es un respaldo completo de Proyecto Sanitario (falta proyecto.json).',
      };
    }

    const projectText = await projectEntry.async('string');
    const parsedProject = parseImportedProjectJson(projectText);
    if (!parsedProject.ok) {
      return parsedProject;
    }

    const restoredFiles: Record<string, UploadedPdfFile> = {};
    const manifestEntry = zip.file('manifest.json');

    if (manifestEntry) {
      try {
        const manifestRaw = JSON.parse(await manifestEntry.async('string')) as Partial<BackupManifest>;
        if (Array.isArray(manifestRaw.files)) {
          for (const entry of manifestRaw.files) {
            if (!entry || typeof entry.itemId !== 'string' || typeof entry.zipPath !== 'string') {
              continue;
            }
            const pdfEntry = zip.file(entry.zipPath);
            if (!pdfEntry) continue;
            const arrayBuf = await pdfEntry.async('arraybuffer');
            const blob = new Blob([arrayBuf], { type: 'application/pdf' });
            restoredFiles[entry.itemId] = {
              fileName:
                typeof entry.originalFileName === 'string' && entry.originalFileName
                  ? entry.originalFileName
                  : `${entry.itemId}.pdf`,
              size: typeof entry.size === 'number' && entry.size > 0 ? entry.size : blob.size,
              lastModified:
                typeof entry.lastModified === 'number' ? entry.lastModified : Date.now(),
              blob,
            };
          }
        }
      } catch {
        // If manifest is missing/malformed, still restore project data cleanly
      }
    }

    return {
      ok: true,
      project: parsedProject.project,
      uploadedFiles: restoredFiles,
      pdfCount: Object.keys(restoredFiles).length,
    };
  } catch {
    return {
      ok: false,
      error: 'No se pudo abrir el archivo ZIP de respaldo. Verifica que no esté dañado.',
    };
  }
}
