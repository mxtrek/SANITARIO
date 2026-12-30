import type { TipografiaDoc } from './types';

export interface DocFontSpec {
  id: TipografiaDoc;
  label: string;
  subtitle: string;
  cssFamily: string;
  wordFont: string;
  pdfFont: 'helvetica' | 'times' | 'courier';
}

export const DOC_FONTS: DocFontSpec[] = [
  {
    id: 'arial',
    label: 'Arial',
    subtitle: 'Sans-serif · Plantilla original',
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
