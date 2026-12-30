import { createBlankProject } from './defaults';
import { isValidTipografia } from './docFonts';
import { hydrateDxfSettings } from './dxfExport';
import { createBlankPendientesState, hydratePendientesState } from './pendientesCalc';
import type { ProjectData } from './types';

const SAVED_LIST_KEY = 'memoria_alcantarillado_saved_list_v1';
const EXPORT_FORMAT_VERSION = 2;

export interface SavedProjectRecord {
  id: string;
  name: string;
  updatedAt: string;
  data: ProjectData;
}

interface ExportEnvelope {
  app: 'memoria-sanitaria';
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

  if (matchIdx >= 0) {
    saved = {
      ...existing[matchIdx],
      name: trimmed,
      updatedAt: now,
      data,
    };
    next = [saved, ...existing.filter((_, i) => i !== matchIdx)];
  } else {
    saved = {
      id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmed,
      updatedAt: now,
      data,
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
  const envelope: ExportEnvelope = {
    app: 'memoria-sanitaria',
    version: EXPORT_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    project,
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
  const merged: ProjectData = {
    ...blank,
    ...(rawObj as Partial<ProjectData>),
  };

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

  if (!Array.isArray(merged.desgrasadoras)) {
    merged.desgrasadoras = blank.desgrasadoras;
  } else {
    merged.desgrasadoras = merged.desgrasadoras.map((dg, idx) => ({
      ...blank.desgrasadoras[0],
      ...dg,
      numero: typeof dg.numero === 'number' ? dg.numero : idx + 1,
      modoVolumen: 'rectangular',
      ancho: typeof dg.ancho === 'number' && dg.ancho > 0 ? dg.ancho : 0.6,
      largo: typeof dg.largo === 'number' && dg.largo > 0 ? dg.largo : 1.2,
      profLiquido: typeof dg.profLiquido === 'number' && dg.profLiquido > 0 ? dg.profLiquido : 0.7,
    }));
  }
  if (!merged.cortadoraJabon || typeof merged.cortadoraJabon !== 'object') {
    merged.cortadoraJabon = blank.cortadoraJabon;
  } else {
    merged.cortadoraJabon = {
      ...blank.cortadoraJabon,
      ...merged.cortadoraJabon,
      modoVolumen: 'rectangular',
      ancho:
        typeof merged.cortadoraJabon.ancho === 'number' && merged.cortadoraJabon.ancho > 0
          ? merged.cortadoraJabon.ancho
          : 0.7,
      largo:
        typeof merged.cortadoraJabon.largo === 'number' && merged.cortadoraJabon.largo > 0
          ? merged.cortadoraJabon.largo
          : 1.5,
      profLiquido:
        typeof merged.cortadoraJabon.profLiquido === 'number' &&
        merged.cortadoraJabon.profLiquido > 0
          ? merged.cortadoraJabon.profLiquido
          : 0.7,
    };
  }
  if (!Array.isArray(merged.calicatasMinutos) || merged.calicatasMinutos.length === 0) {
    merged.calicatasMinutos = blank.calicatasMinutos;
  }
  if (!Array.isArray(merged.notas)) {
    merged.notas = blank.notas;
  }
  if (!isValidTipografia(merged.tipografia)) {
    merged.tipografia = 'narrow';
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
      'pendientes' in candidate;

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
