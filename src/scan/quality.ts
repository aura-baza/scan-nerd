import type { Analysis, Pt } from './detector';
import type { Mode } from './modes';

export interface Rect { x0: number; y0: number; x1: number; y1: number }
export interface Verdict { ok: boolean; message: string }

/** Umbrales ajustables en un solo lugar. */
export const T = {
  minFill: 0.62, // el documento debe ocupar al menos esto del recuadro (área)
  tooBig: 1.08, // si el ancho/alto del documento supera el recuadro por esto → "aléjate"
  edgeTol: 0.04, // tolerancia de las esquinas fuera del recuadro (fracción del recuadro)
  maxSkew: 1.2, // proporción máxima entre lados opuestos (perspectiva)
  aspectTol: 0.25, // tolerancia de proporción (solo tarjetas)
  minSharp: 40, // varianza del laplaciano mínima
  minBright: 60,
  maxGlare: 0.15,
};

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function area(p: Pt[]): number {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % 4];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

/**
 * Recuadro guía en coordenadas normalizadas (0..1) del área visible.
 * Tarjeta: horizontal, 88 % del ancho. Hoja: vertical, hasta 74 % del alto o 92 % del ancho.
 */
export function guideRect(mode: Mode, viewW: number, viewH: number): Rect {
  let wPx: number, hPx: number;
  if (mode.isCard) {
    wPx = viewW * 0.88;
    hPx = wPx / mode.aspect;
  } else {
    hPx = Math.min(viewH * 0.74, (viewW * 0.92) / mode.aspect);
    wPx = hPx * mode.aspect;
  }
  const cx = viewW / 2, cy = viewH * 0.46;
  return {
    x0: (cx - wPx / 2) / viewW,
    x1: (cx + wPx / 2) / viewW,
    y0: (cy - hPx / 2) / viewH,
    y1: (cy + hPx / 2) / viewH,
  };
}

export function evaluate(a: Analysis, g: Rect, mode: Mode, viewW: number, viewH: number): Verdict {
  const bad = (message: string): Verdict => ({ ok: false, message });
  const c = a.corners;
  if (!c) return bad('Coloca el documento dentro del recuadro');

  // Medidas en píxeles de pantalla para que las proporciones sean reales
  const px: Pt[] = c.map(([x, y]) => [x * viewW, y * viewH] as Pt);
  const gw = (g.x1 - g.x0) * viewW, gh = (g.y1 - g.y0) * viewH;
  const xs = px.map((p) => p[0]), ys = px.map((p) => p[1]);
  const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);

  if (bx1 - bx0 > gw * T.tooBig || by1 - by0 > gh * T.tooBig) return bad('Aléjate un poco');

  const tolX = gw * T.edgeTol, tolY = gh * T.edgeTol;
  if (
    bx0 < g.x0 * viewW - tolX || bx1 > g.x1 * viewW + tolX ||
    by0 < g.y0 * viewH - tolY || by1 > g.y1 * viewH + tolY
  ) return bad('Centra el documento en el recuadro');

  if (area(px) / (gw * gh) < T.minFill) return bad('Acércate al documento');

  const top = dist(px[0], px[1]), bottom = dist(px[3], px[2]);
  const left = dist(px[0], px[3]), right = dist(px[1], px[2]);
  const skew = Math.max(top / bottom, bottom / top, left / right, right / left);
  if (skew > T.maxSkew) return bad('Pon el celular paralelo al documento');

  if (mode.isCard) {
    const ratio = (top + bottom) / (left + right);
    if (ratio < 1) return bad('Gira el documento en horizontal');
    if (Math.abs(ratio / mode.aspect - 1) > T.aspectTol) return bad('Ajusta el documento al recuadro');
  }

  if (a.bright < T.minBright) return bad('Falta luz');
  if (a.glare > T.maxGlare) return bad('Evita el reflejo / brillo');
  if (a.sharp < T.minSharp) return bad('Imagen borrosa: quédate quieto');

  return { ok: true, message: '¡Perfecto! Mantén quieto…' };
}
