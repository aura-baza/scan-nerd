import { jsPDF } from 'jspdf';
import { applyFilter, type Filter } from '../scan/filters';
import type { Mode } from '../scan/modes';

export type Layout = 'sheet' | 'pages';

const A4_W = 210, A4_H = 297;
const CARD_W = 85.6, CARD_H = 53.98;

/** Genera el PDF. Tarjetas: tamaño real centradas en A4. Documentos: una hoja por toma. */
export function buildPdf(shots: HTMLCanvasElement[], mode: Mode, filter: Filter, layout: Layout): Blob {
  const imgs = shots.map((s) => applyFilter(s, filter).toDataURL('image/jpeg', 0.9));
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });

  if (mode.isCard) {
    const x = (A4_W - CARD_W) / 2;
    if (layout === 'sheet') {
      // todas las caras en la misma hoja, una debajo de otra
      const gap = 14;
      const total = imgs.length * CARD_H + (imgs.length - 1) * gap;
      let y = (A4_H - total) / 3;
      for (const im of imgs) {
        pdf.addImage(im, 'JPEG', x, y, CARD_W, CARD_H);
        y += CARD_H + gap;
      }
    } else {
      imgs.forEach((im, i) => {
        if (i > 0) pdf.addPage('a4', 'portrait');
        pdf.addImage(im, 'JPEG', x, 40, CARD_W, CARD_H);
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
