export type Filter = 'color' | 'gray' | 'bw';

export const FILTER_LABELS: Record<Filter, string> = {
  color: 'Color',
  gray: 'Grises',
  bw: 'Blanco y negro',
};

/** Devuelve un canvas nuevo con el filtro aplicado (el original no se modifica). */
export function applyFilter(src: HTMLCanvasElement, filter: Filter): HTMLCanvasElement {
  if (filter === 'color') return src;
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  const n = out.width * out.height;
  const gray = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];

  if (filter === 'gray') {
    for (let i = 0; i < n; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = gray[i];
  } else {
    // umbral adaptativo con imagen integral
    const w = out.width, h = out.height;
    const integ = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) {
        row += gray[y * w + x];
        integ[(y + 1) * (w + 1) + x + 1] = integ[y * (w + 1) + x + 1] + row;
      }
    }
    const r = Math.max(8, Math.round(w / 32)), C = 10;
    for (let y = 0; y < h; y++) {
      const ya = Math.max(0, y - r), yb = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const xa = Math.max(0, x - r), xb = Math.min(w, x + r + 1);
        const sum =
          integ[yb * (w + 1) + xb] - integ[ya * (w + 1) + xb] - integ[yb * (w + 1) + xa] + integ[ya * (w + 1) + xa];
        const mean = sum / ((xb - xa) * (yb - ya));
        const v = gray[y * w + x] > mean - C ? 255 : 0;
        const o = (y * w + x) * 4;
        d[o] = d[o + 1] = d[o + 2] = v;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}
