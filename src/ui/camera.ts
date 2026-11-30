import { DetectorClient, type Pt } from '../scan/detector';
import type { Mode } from '../scan/modes';
import { evaluate, guideRect, type Rect } from '../scan/quality';

const AW = 320; // ancho del cuadro de análisis
const STABLE_MS = 1000; // tiempo en verde antes de la captura automática

/**
 * Pantalla de cámara. Devuelve las tomas (canvas a color, ya recortadas y enderezadas)
 * o null si el usuario vuelve atrás sin capturar.
 */
export function runCamera(
  root: HTMLElement,
  mode: Mode,
  detector: DetectorClient,
  initial: HTMLCanvasElement[],
  retakeIndex: number | null,
): Promise<HTMLCanvasElement[] | null> {
  return new Promise((resolve) => {
    const shots = [...initial];
    let index = retakeIndex ?? shots.length;
    let stopped = false;
    let paused = false;
    let detectorOk = true;
    let loaded = false;
    let stableSince = 0;
    let badStreak = 0;
    let lastCorners: Pt[] | null = null;
    let timer = 0;
    let stream: MediaStream | null = null;

    root.innerHTML = `
      <div class="cam">
        <video class="cam-video" playsinline muted autoplay></video>
        <div class="cam-frame bad"><i></i><i></i><i></i><i></i></div>
        <div class="cam-top">
          <button class="btn-round" data-a="back" aria-label="Volver">←</button>
          <div class="cam-label"></div>
          <button class="btn-pill" data-a="done" hidden>Terminar</button>
        </div>
        <div class="cam-hint">Cargando detector…</div>
        <div class="cam-bottom">
          <button class="shutter" data-a="shot" disabled aria-label="Capturar"></button>
        </div>
        <div class="cam-flash"></div>
        <div class="cam-interlude" hidden>
          <div class="cam-interlude-box">
            <div class="big">✅</div>
            <p class="il-text"></p>
            <button class="btn" data-a="next">Continuar</button>
          </div>
        </div>
      </div>`;

    const $ = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
    const video = $<HTMLVideoElement>('.cam-video');
    const frame = $<HTMLDivElement>('.cam-frame');
    const hint = $<HTMLDivElement>('.cam-hint');
    const label = $<HTMLDivElement>('.cam-label');
    const shutter = $<HTMLButtonElement>('.shutter');
    const doneBtn = $<HTMLButtonElement>('[data-a="done"]');
    const flash = $<HTMLDivElement>('.cam-flash');
    const interlude = $<HTMLDivElement>('.cam-interlude');
    const ilText = $<HTMLParagraphElement>('.il-text');
    const cam = $<HTMLDivElement>('.cam');

    const actx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    let guide: Rect = { x0: 0, y0: 0, x1: 1, y1: 1 };

    function layoutGuide() {
      guide = guideRect(mode, cam.clientWidth, cam.clientHeight);
      frame.style.left = guide.x0 * 100 + '%';
      frame.style.top = guide.y0 * 100 + '%';
      frame.style.width = (guide.x1 - guide.x0) * 100 + '%';
      frame.style.height = (guide.y1 - guide.y0) * 100 + '%';
    }
    function updateLabel() {
      const n = mode.shots && mode.shots > 1 ? ` (${Math.min(index + 1, mode.shots)}/${mode.shots})` : '';
      label.textContent = mode.label(index) + n;
      doneBtn.hidden = !(mode.shots === null && shots.length > 0);
      doneBtn.textContent = `Terminar (${shots.length})`;
    }
    function setState(ok: boolean, msg: string) {
      frame.classList.toggle('ok', ok);
      frame.classList.toggle('bad', !ok);
      hint.textContent = msg;
      hint.classList.toggle('ok', ok);
      shutter.disabled = !ok;
    }

    /** Área visible del video (object-fit: cover) en píxeles del video. */
    function crop() {
      const vw = video.videoWidth, vh = video.videoHeight;
      const cw = cam.clientWidth, ch = cam.clientHeight;
      const s = Math.max(cw / vw, ch / vh);
      const sw = cw / s, sh = ch / s;
      return { vw, vh, sx: (vw - sw) / 2, sy: (vh - sh) / 2, sw, sh, cw, ch };
    }

    async function tick() {
      if (stopped) return;
      if (!paused && video.videoWidth > 0) {
        if (!detectorOk) {
          // sin OpenCV: el usuario encaja el documento a ojo
          const { cw, ch } = crop();
          lastCorners = [[guide.x0, guide.y0], [guide.x1, guide.y0], [guide.x1, guide.y1], [guide.x0, guide.y1]];
          void cw; void ch;
          setState(true, 'Detector no disponible: encaja el documento en el recuadro');
        } else if (loaded) {
          const c = crop();
          const ah = Math.round((AW * c.sh) / c.sw);
          actx.canvas.width = AW;
          actx.canvas.height = ah;
          actx.drawImage(video, c.sx, c.sy, c.sw, c.sh, 0, 0, AW, ah);
          try {
            const a = await detector.analyze(actx.getImageData(0, 0, AW, ah));
            if (a && !paused && !stopped) {
              const v = evaluate(a, guide, mode, c.cw, c.ch);
              if (v.ok) {
                badStreak = 0;
                lastCorners = a.corners;
                setState(true, v.message);
                if (!stableSince) stableSince = performance.now();
                else if (performance.now() - stableSince >= STABLE_MS) void capture();
              } else {
                // tolera 1 cuadro malo suelto para que el parpadeo no reinicie el contador
                if (++badStreak >= 2) {
                  stableSince = 0;
                  setState(false, v.message);
                }
              }
            }
          } catch {
            detectorOk = false;
          }
        }
      }
      timer = window.setTimeout(tick, 120);
    }

    async function capture() {
      if (paused || !lastCorners) return;
      paused = true;
      stableSince = 0;
      shutter.disabled = true;
      hint.textContent = 'Procesando…';
      navigator.vibrate?.(60);
      flash.classList.remove('go');
      void flash.offsetWidth;
      flash.classList.add('go');

      const c = crop();
      // esquinas: coordenadas del área visible → coordenadas normalizadas del video completo
      const corners = lastCorners.map(
        ([nx, ny]) => [(c.sx + nx * c.sw) / c.vw, (c.sy + ny * c.sh) / c.vh] as Pt,
      );
      const full = await grabFrame(c.vw, c.vh);
      const fw = full.width, fh = full.height;
      const fctx = full.getContext('2d', { willReadFrequently: true })!;
      try {
        const out = await detector.warp(fctx.getImageData(0, 0, fw, fh), corners, mode.outW, mode.outH);
        const cv = document.createElement('canvas');
        cv.width = out.width;
        cv.height = out.height;
        cv.getContext('2d')!.putImageData(out, 0, 0);
        shots[index] = cv;
      } catch {
        // sin OpenCV: recorte simple del recuadro
        const cv = document.createElement('canvas');
        cv.width = mode.outW;
        cv.height = mode.outH;
        const x = corners[0][0] * fw, y = corners[0][1] * fh;
        const w = (corners[2][0] - corners[0][0]) * fw, h = (corners[2][1] - corners[0][1]) * fh;
        cv.getContext('2d')!.drawImage(full, x, y, w, h, 0, 0, cv.width, cv.height);
        shots[index] = cv;
      }
      afterShot();
    }

    /**
     * Fotograma a la mayor resolución posible. Intenta ImageCapture.takePhoto() (resolución
     * completa del sensor) y solo lo usa si conserva el encuadre del video; si no, usa el video.
     */
    async function grabFrame(vw: number, vh: number): Promise<HTMLCanvasElement> {
      const cv = document.createElement('canvas');
      const track = stream?.getVideoTracks()[0];
      const IC = (window as any).ImageCapture;
      if (track && IC) {
        try {
          const blob: Blob = await new IC(track).takePhoto();
          const bmp = await createImageBitmap(blob);
          const sameAspect = Math.abs(bmp.width / bmp.height / (vw / vh) - 1) < 0.01;
          if (sameAspect && bmp.width > vw) {
            cv.width = bmp.width;
            cv.height = bmp.height;
            cv.getContext('2d', { willReadFrequently: true })!.drawImage(bmp, 0, 0);
            bmp.close();
            return cv;
          }
          bmp.close();
        } catch {
          // takePhoto no soportado o falló: se usa el fotograma del video
        }
      }
      cv.width = vw;
      cv.height = vh;
      cv.getContext('2d', { willReadFrequently: true })!.drawImage(video, 0, 0);
      return cv;
    }

    function afterShot() {
      const justDone = index;
      if (retakeIndex !== null) return finish();
      if (mode.shots !== null) {
        if (justDone + 1 >= mode.shots) return finish();
        ilText.textContent = `${mode.label(justDone)} listo. Ahora voltea el documento y colócalo igual en el recuadro.`;
        interlude.hidden = false;
        index = justDone + 1;
        updateLabel();
      } else {
        index = shots.length;
        updateLabel();
        setState(false, `Página ${justDone + 1} guardada ✔ — pasa a la siguiente`);
        setTimeout(() => { paused = false; }, 1500);
      }
    }

    function stop() {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      window.removeEventListener('resize', layoutGuide);
    }
    function finish() { stop(); resolve(shots.length ? shots : null); }

    root.querySelector('[data-a="back"]')!.addEventListener('click', () => { stop(); resolve(shots.length ? shots : null); });
    doneBtn.addEventListener('click', finish);
    shutter.addEventListener('click', () => void capture());
    root.querySelector('[data-a="next"]')!.addEventListener('click', () => {
      interlude.hidden = true;
      stableSince = 0;
      badStreak = 0;
      paused = false;
      setState(false, 'Coloca el documento dentro del recuadro');
    });

    updateLabel();
    layoutGuide();
    window.addEventListener('resize', layoutGuide);
    detector.ready.then(() => { loaded = true; setState(false, 'Coloca el documento dentro del recuadro'); })
      .catch(() => { detectorOk = false; loaded = true; });

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false })
      .then(async (s) => {
        if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s;
        // enfoque continuo si el dispositivo lo permite (mejora la nitidez del texto)
        const track = s.getVideoTracks()[0];
        try {
          const caps = (track.getCapabilities?.() ?? {}) as { focusMode?: string[] };
          if (caps.focusMode?.includes('continuous')) {
            await track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] });
          }
        } catch {
          // no soportado: se sigue con el enfoque por defecto
        }
        video.srcObject = s;
        await video.play();
        layoutGuide();
        tick();
      })
      .catch(() => {
        hint.textContent = 'No se pudo abrir la cámara. Revisa el permiso del navegador (y que la página use HTTPS).';
      });
  });
}
