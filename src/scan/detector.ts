export type Pt = [number, number];
export interface Analysis {
  corners: Pt[] | null; // tl,tr,br,bl normalizados 0..1
  sharp: number;
  bright: number;
  glare: number;
}

type Pending = { resolve: (v: any) => void; reject: (e: Error) => void };

/** Cliente del worker de OpenCV. Descarta cuadros mientras hay un análisis en curso. */
export class DetectorClient {
  private worker = new Worker(`${import.meta.env.BASE_URL}detector.worker.js`);
  private pending = new Map<number, Pending>();
  private nextId = 1;
  busy = false;
  ready: Promise<void>;

  constructor() {
    this.ready = new Promise((resolve, reject) => {
      this.pending.set(0, { resolve, reject });
    });
    this.worker.onmessage = (e) => {
      const m = e.data;
      const key = m.type === 'ready' ? 0 : m.id;
      const p = this.pending.get(key);
      if (!p) return;
      this.pending.delete(key);
      if (m.type === 'error') p.reject(new Error(m.message));
      else p.resolve(m);
    };
    this.worker.onerror = (e) => {
      for (const p of this.pending.values()) p.reject(new Error(e.message));
      this.pending.clear();
    };
    this.worker.postMessage({ type: 'init' });
  }

  private call<T>(msg: Record<string, unknown>, transfer: Transferable[] = []): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...msg, id }, transfer);
    });
  }

  async analyze(img: ImageData): Promise<Analysis | null> {
    if (this.busy) return null;
    this.busy = true;
    try {
      const buf = img.data.buffer.slice(0) as ArrayBuffer;
      return await this.call<Analysis>({ type: 'analyze', w: img.width, h: img.height, data: buf }, [buf]);
    } finally {
      this.busy = false;
    }
  }

  async warp(img: ImageData, corners: Pt[], outW: number, outH: number): Promise<ImageData> {
    const buf = img.data.buffer.slice(0) as ArrayBuffer;
    const r = await this.call<{ w: number; h: number; data: ArrayBuffer }>(
      { type: 'warp', w: img.width, h: img.height, data: buf, corners, outW, outH },
      [buf],
    );
    return new ImageData(new Uint8ClampedArray(r.data), r.w, r.h);
  }
}
