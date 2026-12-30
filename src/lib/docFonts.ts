import type jsPDF from 'jspdf';
import type { TipografiaDoc } from './types';

export interface DocFontSpec {
  id: TipografiaDoc;
  label: string;
  subtitle: string;
  cssFamily: string;
  wordFont: string;
  pdfFont: 'helvetica' | 'times' | 'courier';
  customPdfFontName?: string;
}

export const DOC_FONTS: DocFontSpec[] = [
  {
    id: 'narrow',
    label: 'Narrow (Condensada)',
    subtitle: 'Sans-serif condensada · Plantilla técnica',
    cssFamily: '"DocNarrow", "Archivo Narrow", "Arial Narrow", Arial, sans-serif',
    wordFont: 'Arial Narrow',
    pdfFont: 'helvetica',
    customPdfFontName: 'DocNarrow',
  },
  {
    id: 'arial',
    label: 'Arial',
    subtitle: 'Sans-serif · Estándar',
    cssFamily: 'Arial, Helvetica, sans-serif',
    wordFont: 'Arial',
    pdfFont: 'helvetica',
  },
  {
    id: 'calibri',
    label: 'Calibri',
    subtitle: 'Sans-serif moderna · Word',
    cssFamily: 'Calibri, "Segoe UI", Arial, sans-serif',
    wordFont: 'Calibri',
    pdfFont: 'helvetica',
  },
  {
    id: 'verdana',
    label: 'Verdana',
    subtitle: 'Sans-serif · Alta legibilidad',
    cssFamily: 'Verdana, Geneva, sans-serif',
    wordFont: 'Verdana',
    pdfFont: 'helvetica',
  },
  {
    id: 'times',
    label: 'Times New Roman',
    subtitle: 'Serif clásica · Formal',
    cssFamily: '"Times New Roman", Times, Georgia, serif',
    wordFont: 'Times New Roman',
    pdfFont: 'times',
  },
  {
    id: 'cambria',
    label: 'Cambria',
    subtitle: 'Serif editorial · Informes',
    cssFamily: 'Cambria, Georgia, "Times New Roman", serif',
    wordFont: 'Cambria',
    pdfFont: 'times',
  },
  {
    id: 'courier',
    label: 'Courier New',
    subtitle: 'Monoespaciada · Técnica',
    cssFamily: '"Courier New", Courier, monospace',
    wordFont: 'Courier New',
    pdfFont: 'courier',
  },
];

export function isValidTipografia(val: unknown): val is TipografiaDoc {
  return DOC_FONTS.some((f) => f.id === val);
}

export function getDocFontSpec(id?: TipografiaDoc): DocFontSpec {
  return DOC_FONTS.find((f) => f.id === id) ?? DOC_FONTS[0];
}

// ============================================================================
// Local Narrow .ttf loader (public/fonts/) for Live Preview & jsPDF embedding
// ============================================================================

type NarrowStyleKey = 'normal' | 'bold' | 'italic' | 'bolditalic';

interface FontAsset {
  buffer: ArrayBuffer;
  base64: string;
  fileName: string;
}

interface LoadedNarrowFonts {
  normal: FontAsset | null;
  bold: FontAsset | null;
  italic: FontAsset | null;
  bolditalic: FontAsset | null;
}

const FONT_CANDIDATES: Record<NarrowStyleKey, string[]> = {
  normal: [
    'ArchivoNarrow-Regular.ttf',
    'Narrow-Regular.ttf',
    'PTSansNarrow-Regular.ttf',
    'RobotoCondensed-Regular.ttf',
    'ArialNarrow.ttf',
  ],
  bold: [
    'ArchivoNarrow-Bold.ttf',
    'Narrow-Bold.ttf',
    'PTSansNarrow-Bold.ttf',
    'RobotoCondensed-Bold.ttf',
    'ArialNarrow-Bold.ttf',
  ],
  italic: [
    'ArchivoNarrow-Italic.ttf',
    'Narrow-Italic.ttf',
    'RobotoCondensed-Italic.ttf',
    'ArialNarrow-Italic.ttf',
  ],
  bolditalic: [
    'ArchivoNarrow-BoldItalic.ttf',
    'Narrow-BoldItalic.ttf',
    'RobotoCondensed-BoldItalic.ttf',
    'ArialNarrow-BoldItalic.ttf',
  ],
};

function isValidTrueTypeOrOpenType(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 64) return false;
  const b = new Uint8Array(buf, 0, 4);
  // TrueType (0x00010000), Apple TrueType ('true'), or OpenType ('OTTO')
  const isTtf = b[0] === 0x00 && b[1] === 0x01 && b[2] === 0x00 && b[3] === 0x00;
  const isTrue = b[0] === 0x74 && b[1] === 0x72 && b[2] === 0x75 && b[3] === 0x65;
  const isOtf = b[0] === 0x4f && b[1] === 0x54 && b[2] === 0x54 && b[3] === 0x4f;
  return isTtf || isTrue || isOtf;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function buildFontUrls(fileName: string): string[] {
  const urls = new Set<string>();
  if (typeof document !== 'undefined' && document.baseURI) {
    try {
      urls.add(new URL(`fonts/${fileName}`, document.baseURI).href);
    } catch {
      // ignore invalid baseURI
    }
  }
  const baseUrl = import.meta.env.BASE_URL || './';
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  urls.add(`${normalizedBase}fonts/${fileName}`);
  urls.add(`./fonts/${fileName}`);
  urls.add(`/fonts/${fileName}`);
  return Array.from(urls);
}

async function fetchFirstAvailableFont(candidates: string[]): Promise<FontAsset | null> {
  for (const fileName of candidates) {
    const urls = buildFontUrls(fileName);
    for (const url of urls) {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) continue;
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('text/html')) continue;
        const buffer = await res.arrayBuffer();
        if (!isValidTrueTypeOrOpenType(buffer)) continue;
        return {
          buffer,
          base64: arrayBufferToBase64(buffer),
          fileName,
        };
      } catch {
        // Try next URL / candidate
      }
    }
  }
  return null;
}

let cachedNarrowPromise: Promise<LoadedNarrowFonts> | null = null;
let webFontsLoaded = false;

function loadNarrowFontFiles(): Promise<LoadedNarrowFonts> {
  if (!cachedNarrowPromise) {
    cachedNarrowPromise = (async () => {
      const normal = await fetchFirstAvailableFont(FONT_CANDIDATES.normal);
      if (!normal) {
        // Do NOT permanently cache a failed lookup so future exports can retry cleanly
        cachedNarrowPromise = null;
        return { normal: null, bold: null, italic: null, bolditalic: null };
      }
      const [bold, italic, bolditalic] = await Promise.all([
        fetchFirstAvailableFont(FONT_CANDIDATES.bold),
        fetchFirstAvailableFont(FONT_CANDIDATES.italic),
        fetchFirstAvailableFont(FONT_CANDIDATES.bolditalic),
      ]);
      return { normal, bold, italic, bolditalic };
    })();
  }
  return cachedNarrowPromise;
}

/**
 * Loads local Narrow .ttf files from public/fonts/ into document.fonts as "DocNarrow"
 * so the live preview uses the exact same TrueType font embedded in exported PDFs.
 */
export function loadCustomWebFonts(): void {
  if (webFontsLoaded || typeof document === 'undefined' || typeof FontFace === 'undefined') {
    return;
  }
  webFontsLoaded = true;

  void loadNarrowFontFiles().then(async (fonts) => {
    const entries: Array<{
      data: FontAsset | null;
      weight: string;
      style: string;
    }> = [
      { data: fonts.normal, weight: '400', style: 'normal' },
      { data: fonts.bold, weight: '700', style: 'normal' },
      { data: fonts.italic, weight: '400', style: 'italic' },
      { data: fonts.bolditalic, weight: '700', style: 'italic' },
    ];

    for (const entry of entries) {
      if (!entry.data) continue;
      try {
        const face = new FontFace('DocNarrow', entry.data.buffer.slice(0), {
          weight: entry.weight,
          style: entry.style,
        });
        const loaded = await face.load();
        document.fonts.add(loaded);
      } catch {
        // Fallback to Google Fonts Archivo Narrow / system Arial Narrow
      }
    }
  });
}

/**
 * Registers the custom Narrow TrueType font on a jsPDF instance when tipografia === 'narrow'
 * and local .ttf files exist in public/fonts/. Returns the font family name to pass to doc.setFont().
 */
export async function ensureCustomPdfFont(
  doc: jsPDF,
  tipografia?: TipografiaDoc
): Promise<string> {
  const spec = getDocFontSpec(tipografia);
  if (!spec.customPdfFontName) {
    return spec.pdfFont;
  }

  const fonts = await loadNarrowFontFiles();
  if (!fonts.normal) {
    return spec.pdfFont;
  }

  const family = spec.customPdfFontName;
  const normalAsset = fonts.normal;
  const boldAsset = fonts.bold ?? normalAsset;
  const italicAsset = fonts.italic ?? normalAsset;
  const boldItalicAsset = fonts.bolditalic ?? boldAsset;

  const addedFiles = new Set<string>();
  const registerStyle = (asset: FontAsset, style: NarrowStyleKey) => {
    if (!addedFiles.has(asset.fileName)) {
      doc.addFileToVFS(asset.fileName, asset.base64);
      addedFiles.add(asset.fileName);
    }
    doc.addFont(asset.fileName, family, style);
  };

  try {
    registerStyle(normalAsset, 'normal');
    registerStyle(boldAsset, 'bold');
    registerStyle(italicAsset, 'italic');
    registerStyle(boldItalicAsset, 'bolditalic');
    doc.setFont(family, 'normal');
    return family;
  } catch {
    return spec.pdfFont;
  }
}
