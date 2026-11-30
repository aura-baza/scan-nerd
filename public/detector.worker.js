/* Worker clasico: detecta el documento y corrige la perspectiva con OpenCV.js.
   Todo se procesa en el dispositivo; nada sale del telefono. */
let cvPromise = null;

function loadCv() {
  if (cvPromise) return cvPromise;
  cvPromise = new Promise((resolve, reject) => {
    try {
      importScripts(new URL('opencv.js', self.location.href).href);
      const c = self.cv;
      if (c && typeof c.then === 'function') {
        c.then((m) => { delete m.then; resolve({ cv: m }); }, reject);
      } else if (c && c.Mat) {
        resolve({ cv: c });
      } else {
        c.onRuntimeInitialized = () => resolve({ cv: self.cv });
      }
    } catch (e) { reject(e); }
  });
  return cvPromise;
}

function orderCorners(pts) {
  // pts: [[x,y]x4] -> tl, tr, br, bl
  const sum = pts.map((p) => p[0] + p[1]);
  const diff = pts.map((p) => p[0] - p[1]);
  const tl = pts[sum.indexOf(Math.min(...sum))];
  const br = pts[sum.indexOf(Math.max(...sum))];
  const tr = pts[diff.indexOf(Math.max(...diff))];
  const bl = pts[diff.indexOf(Math.min(...diff))];
  return [tl, tr, br, bl];
}

function analyze(cv, w, h, data) {
  const src = cv.matFromImageData(new ImageData(new Uint8ClampedArray(data), w, h));
  const gray = new cv.Mat(), blur = new cv.Mat(), edges = new cv.Mat();
  const kernel = cv.Mat.ones(3, 3, cv.CV_8U);
  const contours = new cv.MatVector(), hier = new cv.Mat();
  const lap = new cv.Mat(), mean = new cv.Mat(), std = new cv.Mat();
  let corners = null, bestArea = 0, glare = 0;
  try {
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blur, new cv.Size(5, 5), 0);
    cv.Canny(blur, edges, 40, 120);
    cv.dilate(edges, edges, kernel);
    cv.findContours(edges, contours, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    const imgArea = w * h;
    for (let i = 0; i < contours.size(); i++) {
      const cnt = contours.get(i);
      const area = cv.contourArea(cnt);
      if (area > imgArea * 0.08 && area < imgArea * 0.97 && area > bestArea) {
        const approx = new cv.Mat();
        cv.approxPolyDP(cnt, approx, 0.02 * cv.arcLength(cnt, true), true);
        if (approx.rows === 4 && cv.isContourConvex(approx)) {
          const p = [];
          for (let k = 0; k < 4; k++) p.push([approx.data32S[k * 2] / w, approx.data32S[k * 2 + 1] / h]);
          corners = orderCorners(p);
          bestArea = area;
        }
        approx.delete();
      }
      cnt.delete();
    }
    // nitidez: varianza del laplaciano
    cv.Laplacian(gray, lap, cv.CV_64F);
    cv.meanStdDev(lap, mean, std);
    const sd = std.doubleAt(0, 0);
    const sharp = sd * sd;
    const bright = cv.mean(gray)[0];
    // reflejo: fraccion de pixeles saturados dentro del documento
    if (corners) {
      const xs = corners.map((p) => p[0] * w), ys = corners.map((p) => p[1] * h);
      const x0 = Math.max(0, Math.floor(Math.min(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys)));
      const x1 = Math.min(w, Math.ceil(Math.max(...xs))), y1 = Math.min(h, Math.ceil(Math.max(...ys)));
      if (x1 > x0 && y1 > y0) {
        const roi = gray.roi(new cv.Rect(x0, y0, x1 - x0, y1 - y0));
        const th = new cv.Mat();
        cv.threshold(roi, th, 252, 255, cv.THRESH_BINARY);
        glare = cv.countNonZero(th) / (roi.rows * roi.cols);
        th.delete(); roi.delete();
      }
    }
    return { corners, sharp, bright, glare };
  } finally {
    [src, gray, blur, edges, kernel, contours, hier, lap, mean, std].forEach((m) => m.delete());
  }
}

function warp(cv, w, h, data, corners, outW, outH) {
  const src = cv.matFromImageData(new ImageData(new Uint8ClampedArray(data), w, h));
  const s = cv.matFromArray(4, 1, cv.CV_32FC2, corners.flatMap((p) => [p[0] * w, p[1] * h]));
  const d = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, outW, 0, outW, outH, 0, outH]);
  const M = cv.getPerspectiveTransform(s, d);
  const dst = new cv.Mat(), blur = new cv.Mat(), sharp = new cv.Mat();
  try {
    cv.warpPerspective(src, dst, M, new cv.Size(outW, outH), cv.INTER_CUBIC, cv.BORDER_REPLICATE);
    // realce suave (máscara de enfoque) para que el texto se lea mejor
    cv.GaussianBlur(dst, blur, new cv.Size(0, 0), 1.2);
    cv.addWeighted(dst, 1.5, blur, -0.5, 0, sharp);
    // el canal alfa también pasa por el realce: se restaura opaco
    const out = new Uint8ClampedArray(sharp.data);
    for (let i = 3; i < out.length; i += 4) out[i] = 255;
    return out;
  } finally {
    [src, s, d, M, dst, blur, sharp].forEach((m) => m.delete());
  }
}

self.onmessage = async (e) => {
  const m = e.data;
  try {
    const { cv } = await loadCv();
    if (m.type === 'init') { self.postMessage({ type: 'ready' }); return; }
    if (m.type === 'analyze') {
      self.postMessage({ type: 'result', id: m.id, ...analyze(cv, m.w, m.h, m.data) });
    } else if (m.type === 'warp') {
      const out = warp(cv, m.w, m.h, m.data, m.corners, m.outW, m.outH);
      self.postMessage({ type: 'warped', id: m.id, w: m.outW, h: m.outH, data: out.buffer }, [out.buffer]);
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) });
  }
};
