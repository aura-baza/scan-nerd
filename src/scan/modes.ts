export type ModeId = 'card2' | 'card1' | 'pages';

export interface Mode {
  id: ModeId;
  title: string;
  desc: string;
  icon: string;
  /** relación ancho/alto del recuadro guía */
  aspect: number;
  /** tamaño de salida de cada toma (px) */
  outW: number;
  outH: number;
  /** nº de tomas fijas; null = las que quieras */
  shots: number | null;
  label: (i: number) => string;
  isCard: boolean;
}

export const CARD_ASPECT = 85.6 / 53.98;

export const MODES: Mode[] = [
  {
    id: 'card2',
    title: 'Cédula / carné (2 caras)',
    desc: 'Frente y reverso en una sola sesión → un solo PDF',
    icon: '🪪',
    aspect: CARD_ASPECT,
    outW: 1011,
    outH: 638,
    shots: 2,
    label: (i) => (i === 0 ? 'Frente' : 'Reverso'),
    isCard: true,
  },
  {
    id: 'card1',
    title: 'Tarjeta (1 cara)',
    desc: 'Una sola toma de una tarjeta o carné',
    icon: '💳',
    aspect: CARD_ASPECT,
    outW: 1011,
    outH: 638,
    shots: 1,
    label: () => 'Tarjeta',
    isCard: true,
  },
  {
    id: 'pages',
    title: 'Documento (varias páginas)',
    desc: 'Hojas tamaño carta/A4, todas en un PDF',
    icon: '📄',
    aspect: 210 / 297,
    outW: 1240,
    outH: 1754,
    shots: null,
    label: (i) => `Página ${i + 1}`,
    isCard: false,
  },
];
