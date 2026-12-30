export interface FittedBox {
  width: number;
  height: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Fits an image of (naturalW x naturalH) inside (maxW x maxH) while strictly
 * locking its original aspect ratio (equivalent to CSS `object-fit: contain`).
 */
export function fitSizeContain(
  naturalW: number,
  naturalH: number,
  maxW: number,
  maxH: number,
  vAlign: 'bottom' | 'center' = 'bottom'
): FittedBox {
  const nw = Number.isFinite(naturalW) && naturalW > 0 ? naturalW : maxW;
  const nh = Number.isFinite(naturalH) && naturalH > 0 ? naturalH : maxH;
  const scale = Math.min(maxW / nw, maxH / nh);
  const width = nw * scale;
  const height = nh * scale;
  const offsetX = (maxW - width) / 2;
  const offsetY = vAlign === 'bottom' ? maxH - height : (maxH - height) / 2;
  return { width, height, offsetX, offsetY };
}

/**
 * Loads an image data URL in the browser and returns its natural pixel dimensions.
 */
export function getDataUrlDimensions(
  dataUrl: string
): Promise<{ width: number; height: number } | null> {
  if (!dataUrl || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      } else {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}
