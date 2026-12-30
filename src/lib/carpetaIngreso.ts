import JSZip from 'jszip';
import { generateEettPdfBlob } from './eettPdfExport';
import { generateMemoriaPdfBlob } from './pdfExport';
import type { ProjectData } from './types';

export type CarpetaItemSource = 'upload' | 'app_eett' | 'app_memoria';

export interface CarpetaIngresoItem {
  id: string;
  source: CarpetaItemSource;
  baseName: string;
  includeProjectCode: boolean;
  included: boolean;
}

export interface CarpetaIngresoConfig {
  folderName: string;
  codigoSufijo: string;
  items: CarpetaIngresoItem[];
}

export interface UploadedPdfFile {
  fileName: string;
  size: number;
  lastModified: number;
  blob: Blob;
  originalBlob?: Blob;
  signedWith?: {
    proyectista: boolean;
    propietario: boolean;
  };
}

export interface CarpetaDocumentPreset {
  baseName: string;
  includeProjectCode: boolean;
}

export const CARPETA_PRESETS: CarpetaDocumentPreset[] = [
  { baseName: 'CERTIFICADO_DE_INFORMACIONES_PREVIAS', includeProjectCode: true },
  { baseName: 'CARTA_PODER', includeProjectCode: true },
  { baseName: 'CERTIFICADO_APR', includeProjectCode: true },
  { baseName: 'PLANO_UBICACION', includeProjectCode: true },
  { baseName: 'RESOLUCION_SANITARIA_ANTERIOR', includeProjectCode: true },
];

export const DEFAULT_CARPETA_FOLDER_NAME = 'ingreso alcantarillado';

export function createDefaultCarpetaItems(): CarpetaIngresoItem[] {
  return [
    {
      id: 'cert-dominio',
      source: 'upload',
      baseName: 'CERTIFICADO_DE_DOMINIO_VIGENTE',
      includeProjectCode: true,
      included: true,
    },
    {
      id: 'cedula-propietario',
      source: 'upload',
      baseName: 'CEDULA_DE_IDENTIDAD_PROPIETARIO',
      includeProjectCode: true,
      included: true,
    },
    {
      id: 'cedula-proyectista',
      source: 'upload',
      baseName: 'CEDULA_DE_IDENTIDAD_PROYECTISTA',
      includeProjectCode: true,
      included: true,
    },
    {
      id: 'titulo-proyectista',
      source: 'upload',
      baseName: 'TITULO_PROYECTISTA',
      includeProjectCode: true,
      included: true,
    },
    {
      id: 'factibilidad-ap',
      source: 'upload',
      baseName: 'FACTIBILIDAD_AGUA_POTABLE',
      includeProjectCode: true,
      included: true,
    },
    {
      id: 'eett-alc',
      source: 'app_eett',
      baseName: 'EETT_ALC',
      includeProjectCode: true,
      included: true,
    },
    {
      id: 'memo-alc',
      source: 'app_memoria',
      baseName: 'MEMO_ALC',
      includeProjectCode: true,
      included: true,
    },
    {
      id: 'plano-alc',
      source: 'upload',
      baseName: 'PLANO_ALC',
      includeProjectCode: true,
      included: true,
    },
    {
      id: 'catalogos-fichas',
      source: 'upload',
      baseName: 'CATALOGOS_Y_FICHAS',
      includeProjectCode: true,
      included: true,
    },
  ];
}

export function createDefaultCarpetaIngresoConfig(
  overrides?: Partial<CarpetaIngresoConfig>
): CarpetaIngresoConfig {
  return {
    folderName: DEFAULT_CARPETA_FOLDER_NAME,
    codigoSufijo: '',
    items: createDefaultCarpetaItems(),
    ...overrides,
  };
}

export function sanitizeFileSegment(raw: string): string {
  return raw
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '')
    .trim()
    .replace(/[\s_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/\.+$/, '');
}

export function sanitizeCodeSuffix(raw: string): string {
  return raw
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '')
    .replace(/\s+/g, '_')
    .trim()
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
}

export function sanitizeFolderName(raw: string): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '');
  return cleaned || DEFAULT_CARPETA_FOLDER_NAME;
}

export function suggestCodeFromProject(project: ProjectData): string {
  const rawCode = project.codigoProyecto.trim();
  if (rawCode && rawCode.length <= 16 && !/[\\/]/.test(rawCode)) {
    return sanitizeCodeSuffix(rawCode);
  }
  const lote = project.identificacionLote.trim();
  if (lote) {
    return sanitizeCodeSuffix(lote.replace(/\s+/g, ''));
  }
  return '';
}

export interface ComputedCarpetaName {
  order: number | null;
  fileName: string;
}

export function computeCarpetaOutputNames(
  config: CarpetaIngresoConfig
): Record<string, ComputedCarpetaName> {
  const cleanCode = sanitizeCodeSuffix(config.codigoSufijo);
  const usedNames = new Set<string>();
  const result: Record<string, ComputedCarpetaName> = {};
  let seq = 0;

  for (const item of config.items) {
    const cleanBase = sanitizeFileSegment(item.baseName) || 'DOCUMENTO';
    const suffix = item.includeProjectCode && cleanCode ? `_${cleanCode}` : '';

    if (!item.included) {
      result[item.id] = {
        order: null,
        fileName: `${cleanBase}${suffix}.pdf`,
      };
      continue;
    }

    seq += 1;
    const prefix = String(seq).padStart(2, '0');
    let candidate = `${prefix}_${cleanBase}${suffix}.pdf`;
    let dupCounter = 2;
    while (usedNames.has(candidate.toLowerCase())) {
      candidate = `${prefix}_${cleanBase}${suffix}_${dupCounter}.pdf`;
      dupCounter += 1;
    }
    usedNames.add(candidate.toLowerCase());
    result[item.id] = {
      order: seq,
      fileName: candidate,
    };
  }

  return result;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1).replace('.', ',')} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2).replace('.', ',')} MB`;
}

export function hydrateCarpetaIngresoConfig(
  raw: unknown,
  fallback?: CarpetaIngresoConfig
): CarpetaIngresoConfig {
  const base = fallback ?? createDefaultCarpetaIngresoConfig();
  if (!raw || typeof raw !== 'object') {
    return {
      ...base,
      items: base.items.map((item) => ({ ...item })),
    };
  }

  const src = raw as Partial<CarpetaIngresoConfig>;
  const folderName =
    typeof src.folderName === 'string' && src.folderName.trim()
      ? src.folderName
      : base.folderName;
  const codigoSufijo =
    typeof src.codigoSufijo === 'string' ? src.codigoSufijo : base.codigoSufijo;

  let items: CarpetaIngresoItem[] = base.items.map((item) => ({ ...item }));
  if (Array.isArray(src.items) && src.items.length > 0) {
    const seenIds = new Set<string>();
    const parsed: CarpetaIngresoItem[] = [];
    for (let i = 0; i < src.items.length; i += 1) {
      const entry = src.items[i] as Partial<CarpetaIngresoItem> | null;
      if (!entry || typeof entry !== 'object') continue;
      const source: CarpetaItemSource =
        entry.source === 'app_eett' || entry.source === 'app_memoria'
          ? entry.source
          : 'upload';
      let id =
        typeof entry.id === 'string' && entry.id.trim()
          ? entry.id.trim()
          : `doc-${i + 1}`;
      if (seenIds.has(id)) {
        id = `${id}-${i + 1}`;
      }
      seenIds.add(id);
      const baseName =
        typeof entry.baseName === 'string' && entry.baseName.trim()
          ? entry.baseName
          : source === 'app_eett'
          ? 'EETT_ALC'
          : source === 'app_memoria'
          ? 'MEMO_ALC'
          : `DOCUMENTO ${i + 1}`;
      parsed.push({
        id,
        source,
        baseName,
        includeProjectCode:
          typeof entry.includeProjectCode === 'boolean'
            ? entry.includeProjectCode
            : true,
        included: typeof entry.included === 'boolean' ? entry.included : true,
      });
    }
    if (parsed.length > 0) {
      const legacy6Ids = [
        'cert-dominio',
        'carnet-propietario',
        'factibilidad-ap',
        'eett-alc',
        'memo-alc',
        'plano-alc',
      ];
      const default9Ids = createDefaultCarpetaItems().map((it) => it.id);
      const isUntouchedLegacy6 =
        parsed.length === legacy6Ids.length &&
        parsed.every((it, idx) => it.id === legacy6Ids[idx]);
      const isPrevious9WithoutSuffix =
        parsed.length === default9Ids.length &&
        parsed.every((it, idx) => it.id === default9Ids[idx]) &&
        parsed[0].includeProjectCode === false &&
        parsed[parsed.length - 1].includeProjectCode === false;

      if (isUntouchedLegacy6 || isPrevious9WithoutSuffix) {
        items = createDefaultCarpetaItems();
      } else {
        items = parsed;
      }
    }
  }

  return {
    folderName,
    codigoSufijo,
    items,
  };
}

// ---------------------------------------------------------------------------
// IndexedDB local cache for uploaded PDF blobs (avoids localStorage 5MB cap)
// ---------------------------------------------------------------------------

const IDB_NAME = 'proyecto_sanitario_carpeta_v1';
const IDB_STORE = 'uploaded_pdfs';

interface StoredPdfRecord {
  itemId: string;
  fileName: string;
  size: number;
  lastModified: number;
  blob: Blob;
  originalBlob?: Blob;
  signedWith?: {
    proyectista: boolean;
    propietario: boolean;
  };
}

function openPdfDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'itemId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadStoredPdfs(): Promise<Record<string, UploadedPdfFile>> {
  const db = await openPdfDb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const out: Record<string, UploadedPdfFile> = {};
        const rows = (req.result as StoredPdfRecord[]) || [];
        for (const row of rows) {
          if (row && typeof row.itemId === 'string' && row.blob instanceof Blob) {
            out[row.itemId] = {
              fileName: row.fileName,
              size: row.size,
              lastModified: row.lastModified,
              blob: row.blob,
              ...(row.originalBlob instanceof Blob ? { originalBlob: row.originalBlob } : {}),
              ...(row.signedWith ? { signedWith: row.signedWith } : {}),
            };
          }
        }
        resolve(out);
      };
      req.onerror = () => resolve({});
    } catch {
      resolve({});
    }
  });
}

export async function saveStoredPdf(
  itemId: string,
  file: UploadedPdfFile
): Promise<void> {
  const db = await openPdfDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const record: StoredPdfRecord = {
        itemId,
        fileName: file.fileName,
        size: file.size,
        lastModified: file.lastModified,
        blob: file.blob,
        ...(file.originalBlob ? { originalBlob: file.originalBlob } : {}),
        ...(file.signedWith ? { signedWith: file.signedWith } : {}),
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteStoredPdf(itemId: string): Promise<void> {
  const db = await openPdfDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(itemId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearStoredPdfs(): Promise<void> {
  const db = await openPdfDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function replaceAllStoredPdfs(
  files: Record<string, UploadedPdfFile>
): Promise<void> {
  const db = await openPdfDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.clear();
      for (const [itemId, file] of Object.entries(files)) {
        const record: StoredPdfRecord = {
          itemId,
          fileName: file.fileName,
          size: file.size,
          lastModified: file.lastModified,
          blob: file.blob,
          ...(file.originalBlob ? { originalBlob: file.originalBlob } : {}),
          ...(file.signedWith ? { signedWith: file.signedWith } : {}),
        };
        store.put(record);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

// ---------------------------------------------------------------------------
// Smart folder import: match PDF filenames to CarpetaIngresoItem rows
// ---------------------------------------------------------------------------

function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.pdf$/i, '')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .toUpperCase();
}

const STOP_WORDS = new Set(['DE', 'DEL', 'LA', 'LAS', 'EL', 'LOS', 'Y', 'EN', 'A', 'AL', 'POR', 'PARA', 'PDF']);

function tokenizeForMatch(text: string): string[] {
  return normalizeForMatch(text)
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok) && !/^\d+$/.test(tok));
}

function scorePdfForItem(fileName: string, item: CarpetaIngresoItem): number {
  const normFile = normalizeForMatch(fileName);
  const normItem = normalizeForMatch(item.baseName);
  const fileTokens = new Set(tokenizeForMatch(fileName));
  const itemTokens = tokenizeForMatch(item.baseName);

  // Skip app-generated PDFs when matching upload slots if filename clearly indicates EETT or Memoria
  if (
    (/\bEETT\b/.test(normFile) || /\bESPECIFICACIONES\b/.test(normFile)) &&
    !normItem.includes('EETT') &&
    !normItem.includes('ESPECIFICACION')
  ) {
    return 0;
  }
  if (
    (/\bMEMO\b/.test(normFile) || /\bMEMORIA\b/.test(normFile)) &&
    !normItem.includes('MEMO')
  ) {
    return 0;
  }

  let score = 0;

  // 1. Generic token overlap with item baseName (supports custom rows too)
  if (itemTokens.length > 0) {
    let matchedTokens = 0;
    for (const tok of itemTokens) {
      if (fileTokens.has(tok) || (tok.length >= 4 && normFile.includes(tok))) {
        matchedTokens += 1;
      }
    }
    if (matchedTokens > 0) {
      score += (matchedTokens / itemTokens.length) * 60 + matchedTokens * 8;
    }
  }

  // 2. Domain-specific synonym bonuses for Chilean sanitary submission documents
  const isCertDominio = item.id === 'cert-dominio' || normItem.includes('DOMINIO');
  const isCedulaProp =
    item.id === 'cedula-propietario' ||
    ((normItem.includes('CEDULA') || normItem.includes('CARNET')) && normItem.includes('PROPIETARIO'));
  const isCedulaProy =
    item.id === 'cedula-proyectista' ||
    ((normItem.includes('CEDULA') || normItem.includes('CARNET')) && normItem.includes('PROYECTISTA'));
  const isTituloProy = item.id === 'titulo-proyectista' || normItem.includes('TITULO');
  const isFactibilidad =
    item.id === 'factibilidad-ap' || normItem.includes('FACTIBILIDAD') || normItem.includes('AGUA POTABLE');
  const isPlanoAlc =
    item.id === 'plano-alc' || (normItem.includes('PLANO') && normItem.includes('ALC'));
  const isCatalogos =
    item.id === 'catalogos-fichas' || normItem.includes('CATALOGO') || normItem.includes('FICHA');

  const hasIdKeyword =
    /\b(CEDULA|CARNET|IDENTIDAD|RUT|CI|DNI)\b/.test(normFile);
  const hasProyectistaKeyword =
    /\b(PROYECTISTA|PROFESIONAL|INGENIERO|ARQUITECTO|CONSTRUCTOR|DISENADOR)\b/.test(normFile);
  const hasPropietarioKeyword =
    /\b(PROPIETARIO|PROPIETARIA|DUENO|DUENA|CLIENTE|TITULAR)\b/.test(normFile);

  if (isCertDominio) {
    if (/\b(DOMINIO|VIGENTE|CBR|CONSERVADOR|INSCRIPCION|HIPOTECA|FOJAS)\b/.test(normFile)) {
      score += 75;
    }
  }

  if (isCedulaProp) {
    if (hasIdKeyword && hasPropietarioKeyword) {
      score += 110;
    } else if (hasIdKeyword && !hasProyectistaKeyword && !/\bTITULO\b/.test(normFile)) {
      score += 70;
    } else if (hasProyectistaKeyword) {
      score -= 40;
    }
  }

  if (isCedulaProy) {
    if (hasIdKeyword && hasProyectistaKeyword) {
      score += 115;
    } else if (hasPropietarioKeyword) {
      score -= 40;
    }
  }

  if (isTituloProy) {
    if (/\b(TITULO|DIPLOMA|CERTIFICADO DE TITULO|GRADO)\b/.test(normFile)) {
      score += 95;
      if (hasProyectistaKeyword) score += 20;
    }
    if (/\bDOMINIO\b/.test(normFile)) {
      score -= 60;
    }
  }

  if (isFactibilidad) {
    if (/\b(FACTIBILIDAD|APR|ESVAL|ESSBIO|AGUAS|POTABLE|AP)\b/.test(normFile)) {
      score += 85;
    }
  }

  if (isPlanoAlc) {
    if (/\b(PLANO|PLANOS|LAMINA|LAMINAS)\b/.test(normFile)) {
      score += 75;
      if (/\b(ALC|ALCANTARILLADO|SANITARIO)\b/.test(normFile)) score += 35;
      if (/\bUBICACION\b/.test(normFile)) score -= 25;
    }
  }

  if (isCatalogos) {
    if (
      /\b(CATALOGO|CATALOGOS|FICHA|FICHAS|BROCHURE|MANUAL|FOLLETO|ROTOPLASTIC|INFRAPLAST|BIODIGESTOR|FOSA|PLANTA|EQUIPO|TECNICA)\b/.test(
        normFile
      )
    ) {
      score += 85;
    }
  }

  return Math.max(0, score);
}

export interface FolderMatchResult {
  matched: Record<string, File>;
  unmatched: File[];
}

export function matchPdfsToCarpetaItems(
  files: File[],
  items: CarpetaIngresoItem[]
): FolderMatchResult {
  const pdfFiles = files.filter(
    (f) =>
      (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) &&
      !f.name.startsWith('._') &&
      !f.name.startsWith('~$')
  );

  // Prefer shallower files (root of selected folder) before deeper nested ones
  const sortedPdfs = [...pdfFiles].sort((a, b) => {
    const relA = (a as File & { webkitRelativePath?: string }).webkitRelativePath || a.name;
    const relB = (b as File & { webkitRelativePath?: string }).webkitRelativePath || b.name;
    const depthA = relA.split('/').length;
    const depthB = relB.split('/').length;
    if (depthA !== depthB) return depthA - depthB;
    return a.name.localeCompare(b.name, 'es');
  });

  const uploadItems = items.filter((it) => it.source === 'upload');
  const candidates: Array<{ fileIdx: number; itemId: string; score: number }> = [];

  for (let i = 0; i < sortedPdfs.length; i += 1) {
    const file = sortedPdfs[i];
    for (const item of uploadItems) {
      const score = scorePdfForItem(file.name, item);
      if (score >= 35) {
        candidates.push({ fileIdx: i, itemId: item.id, score });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  const usedFiles = new Set<number>();
  const usedItems = new Set<string>();
  const matched: Record<string, File> = {};

  for (const cand of candidates) {
    if (usedFiles.has(cand.fileIdx) || usedItems.has(cand.itemId)) continue;
    usedFiles.add(cand.fileIdx);
    usedItems.add(cand.itemId);
    matched[cand.itemId] = sortedPdfs[cand.fileIdx];
  }

  const unmatched = sortedPdfs.filter((_, idx) => !usedFiles.has(idx));
  return { matched, unmatched };
}

// ---------------------------------------------------------------------------
// Single file & ZIP packaging
// ---------------------------------------------------------------------------

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface CarpetaZipResult {
  zipFileName: string;
  folderName: string;
  includedFiles: string[];
  skippedUploadNames: string[];
}

export async function buildCarpetaIngresoZipBlob(
  project: ProjectData,
  config: CarpetaIngresoConfig,
  uploadedFiles: Record<string, UploadedPdfFile>,
  onProgress?: (label: string) => void
): Promise<{ blob: Blob; result: CarpetaZipResult }> {
  const zip = new JSZip();
  const folderName = sanitizeFolderName(config.folderName);
  const folder = zip.folder(folderName);
  if (!folder) {
    throw new Error('No se pudo inicializar la carpeta interna del archivo ZIP.');
  }

  const names = computeCarpetaOutputNames(config);
  const includedFiles: string[] = [];
  const skippedUploadNames: string[] = [];

  for (const item of config.items) {
    if (!item.included) continue;
    const computed = names[item.id];
    if (!computed) continue;

    if (item.source === 'app_eett') {
      onProgress?.(`Generando ${computed.fileName}…`);
      const blob = await generateEettPdfBlob(project);
      folder.file(computed.fileName, blob);
      includedFiles.push(computed.fileName);
    } else if (item.source === 'app_memoria') {
      onProgress?.(`Generando ${computed.fileName}…`);
      const blob = await generateMemoriaPdfBlob(project);
      folder.file(computed.fileName, blob);
      includedFiles.push(computed.fileName);
    } else {
      const uploaded = uploadedFiles[item.id];
      if (uploaded) {
        onProgress?.(`Agregando ${computed.fileName}…`);
        folder.file(computed.fileName, uploaded.blob);
        includedFiles.push(computed.fileName);
      } else {
        skippedUploadNames.push(computed.fileName);
      }
    }
  }

  onProgress?.('Comprimiendo carpeta en ZIP…');
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 3 },
  });

  const cleanCode = sanitizeCodeSuffix(config.codigoSufijo);
  const folderSlug = folderName
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const zipFileName = cleanCode
    ? `${folderSlug || 'ingreso_alcantarillado'}_${cleanCode}.zip`
    : `${folderSlug || 'ingreso_alcantarillado'}.zip`;

  return {
    blob,
    result: {
      zipFileName,
      folderName,
      includedFiles,
      skippedUploadNames,
    },
  };
}

export async function downloadCarpetaIngresoZip(
  project: ProjectData,
  config: CarpetaIngresoConfig,
  uploadedFiles: Record<string, UploadedPdfFile>,
  onProgress?: (label: string) => void
): Promise<CarpetaZipResult> {
  const { blob, result } = await buildCarpetaIngresoZipBlob(
    project,
    config,
    uploadedFiles,
    onProgress
  );
  triggerBlobDownload(blob, result.zipFileName);
  return result;
}
