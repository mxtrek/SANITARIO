import { PDFDocument, degrees } from 'pdf-lib';
import { fitSizeContain } from './imageFit';

export interface PdfSignaturePlacement {
  id: 'proyectista' | 'propietario';
  enabled: boolean;
  pageIndex: number;
  /** Left edge as fraction (0..1) of displayed page width */
  xPct: number;
  /** Top edge as fraction (0..1) of displayed page height */
  yPct: number;
  /** Width as fraction (0..1) of displayed page width */
  wPct: number;
  /** Height as fraction (0..1) of displayed page height */
  hPct: number;
}

export interface PdfStampInput extends PdfSignaturePlacement {
  dataUrl: string;
  removeWhiteBg: boolean;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la imagen de firma.'));
    img.src = src;
  });
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export async function getSignatureAspectRatio(dataUrl: string): Promise<number> {
  if (typeof Image === 'undefined') return 2.8;
  try {
    const img = await loadHtmlImage(dataUrl);
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      return img.naturalWidth / img.naturalHeight;
    }
  } catch {
    // fallback
  }
  return 2.8;
}

/**
 * Converts a signature data URL (PNG/JPG/WebP) into a clean PNG Uint8Array.
 * When `removeWhiteBg` is true, near-white background pixels are smoothly turned transparent
 * so scanned/photographed signatures blend cleanly over AutoCAD plan title blocks.
 */
export async function prepareSignaturePngBytes(
  dataUrl: string,
  removeWhiteBg: boolean
): Promise<Uint8Array> {
  if (typeof document === 'undefined') {
    return dataUrlToBytes(dataUrl);
  }

  const img = await loadHtmlImage(dataUrl);
  const maxDim = 1400;
  let w = img.naturalWidth || 600;
  let h = img.naturalHeight || 220;
  if (w > maxDim || h > maxDim) {
    const scale = maxDim / Math.max(w, h);
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return dataUrlToBytes(dataUrl);
  }

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  if (removeWhiteBg) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Luminance & near-white check with soft feathering
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum >= 242 && chroma < 28) {
        data[i + 3] = 0;
      } else if (lum > 210 && chroma < 32) {
        const factor = (242 - lum) / (242 - 210);
        data[i + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  const pngDataUrl = canvas.toDataURL('image/png');
  return dataUrlToBytes(pngDataUrl);
}

/**
 * Permanently embeds one or more signature PNGs into an existing PDF document
 * while preserving original AutoCAD vector quality and handling page rotation (0/90/180/270).
 */
export async function stampSignaturesOntoPdf(
  sourcePdf: Blob | ArrayBuffer | Uint8Array,
  stamps: PdfStampInput[]
): Promise<Blob> {
  const activeStamps = stamps.filter((s) => s.enabled && s.dataUrl);
  const srcBytes =
    sourcePdf instanceof Blob
      ? await sourcePdf.arrayBuffer()
      : sourcePdf instanceof Uint8Array
      ? sourcePdf
      : sourcePdf;

  const pdfDoc = await PDFDocument.load(srcBytes, { ignoreEncryption: true });
  const pages = pdfDoc.getPages();

  for (const stamp of activeStamps) {
    if (stamp.pageIndex < 0 || stamp.pageIndex >= pages.length) continue;
    const page = pages[stamp.pageIndex];
    const pngBytes = await prepareSignaturePngBytes(stamp.dataUrl, stamp.removeWhiteBg);
    const embeddedImg = await pdfDoc.embedPng(pngBytes);

    const cropBox = page.getCropBox();
    const mediaBox = page.getMediaBox();
    const box =
      cropBox && cropBox.width > 0 && cropBox.height > 0 ? cropBox : mediaBox;
    const bx = box.x;
    const by = box.y;
    const bw = box.width;
    const bh = box.height;

    const rot = (((page.getRotation().angle || 0) % 360) + 360) % 360;
    const dispW = rot === 90 || rot === 270 ? bh : bw;
    const dispH = rot === 90 || rot === 270 ? bw : bh;

    const rawVx = stamp.xPct * dispW;
    const rawVy = stamp.yPct * dispH;
    const rawVw = Math.max(1, stamp.wPct * dispW);
    const rawVh = Math.max(1, stamp.hPct * dispH);

    // Strictly lock the image's natural aspect ratio (centered inside the target box, matching CSS object-contain)
    const fit = fitSizeContain(embeddedImg.width, embeddedImg.height, rawVw, rawVh, 'center');
    const vx = rawVx + fit.offsetX;
    const vy = rawVy + fit.offsetY;
    const vw = fit.width;
    const vh = fit.height;

    if (rot === 90) {
      page.drawImage(embeddedImg, {
        x: bx + vy + vh,
        y: by + vx,
        width: vw,
        height: vh,
        rotate: degrees(90),
      });
    } else if (rot === 180) {
      page.drawImage(embeddedImg, {
        x: bx + bw - vx,
        y: by + vy + vh,
        width: vw,
        height: vh,
        rotate: degrees(180),
      });
    } else if (rot === 270) {
      page.drawImage(embeddedImg, {
        x: bx + bw - vy - vh,
        y: by + bh - vx,
        width: vw,
        height: vh,
        rotate: degrees(-90),
      });
    } else {
      page.drawImage(embeddedImg, {
        x: bx + vx,
        y: by + (bh - vy - vh),
        width: vw,
        height: vh,
        rotate: degrees(0),
      });
    }
  }

  const outBytes = await pdfDoc.save();
  const ab = new ArrayBuffer(outBytes.byteLength);
  new Uint8Array(ab).set(outBytes);
  return new Blob([ab], { type: 'application/pdf' });
}
