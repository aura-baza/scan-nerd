import './styles.css';
import { registerSW } from 'virtual:pwa-register';
import { DetectorClient } from './scan/detector';
import { MODES, type Mode } from './scan/modes';
import { runCamera } from './ui/camera';
import { showHome } from './ui/home';
import { showResult } from './ui/result';

registerSW({ immediate: true });

const app = document.getElementById('app')!;
let detector: DetectorClient | null = null;

function getDetector() {
  detector ??= new DetectorClient();
  return detector;
}

async function scan(mode: Mode, shots: HTMLCanvasElement[], retake: number | null) {
  const result = await runCamera(app, mode, getDetector(), shots, retake);
  if (!result) return home();
  results(mode, result);
}

function results(mode: Mode, shots: HTMLCanvasElement[]) {
  showResult(app, mode, shots, {
    retake: (i) => void scan(mode, shots, i),
    addPage: () => void scan(mode, shots, null),
    restart: home,
  });
}

function home() {
  getDetector(); // precarga OpenCV mientras eliges el modo
  showHome(app, (id) => void scan(MODES.find((m) => m.id === id)!, [], null));
}

home();
