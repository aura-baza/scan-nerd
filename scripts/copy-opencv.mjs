import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
const src = 'node_modules/@techstark/opencv-js/dist/opencv.js';
if (existsSync(src)) {
  mkdirSync('public', { recursive: true });
  copyFileSync(src, 'public/opencv.js');
  console.log('opencv.js copiado a public/');
}
