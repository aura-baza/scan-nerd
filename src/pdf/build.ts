import { jsPDF } from 'jspdf';
import { applyFilter, type Filter } from '../scan/filters';
import type { Mode } from '../scan/modes';

export type Layout = 'sheet' | 'pages';
/** Escala de impresión de las tarjetas: 1 = tamaño real, 1.5 = ampliada al 150 %. */
export type Scale = 1 | 1.5;

const A4_W = 210, A4_H = 297;
const CARD_W = 85.6, CARD_H = 53.98;

/** Genera el PDF. Tarjetas: tamaño real (o ampliado) centradas en A4. Documentos: una hoja por toma. */
export function buildPdf(
  shots: HTMLCanvasElement[],
  mode: Mode,
  filter: Filter,
  layout: Layout,
  scale: Scale = 1,
): Blob {
  const imgs = shots.map((s) => applyFilter(s, filter).toDataURL('image/jpeg', 0.92));
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });

  if (mode.isCard) {
    const cw = CARD_W * scale, ch = CARD_H * scale;
    const x = (A4_W - cw) / 2;
    if (layout === 'sheet') {
      // todas las caras en la misma hoja, una debajo de otra
      const gap = 14;
      const total = imgs.length * ch + (imgs.length - 1) * gap;
      let y = (A4_H - total) / 3;
      for (const im of imgs) {
        pdf.addImage(im, 'JPEG', x, y, cw, ch);
        y += ch + gap;
      }
    } else {
      imgs.forEach((im, i) => {
        if (i > 0) pdf.addPage('a4', 'portrait');
        pdf.addImage(im, 'JPEG', x, 40, cw, ch);
      });
    }
  } else {
    imgs.forEach((im, i) => {
      if (i > 0) pdf.addPage('a4', 'portrait');
      const s = shots[i];
      const k = Math.min(A4_W / s.width, A4_H / s.height);
      const w = s.width * k, h = s.height * k;
      pdf.addImage(im, 'JPEG', (A4_W - w) / 2, (A4_H - h) / 2, w, h);
    });
  }
  return pdf.output('blob');
}
