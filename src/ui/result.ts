import { buildPdf, type Layout, type Scale } from '../pdf/build';
import { FILTER_LABELS, type Filter, applyFilter } from '../scan/filters';
import type { Mode } from '../scan/modes';
import { canShareFile, download, mailtoUrl, shareFile, whatsappUrl } from '../share/share';

export interface ResultActions {
  retake: (i: number) => void;
  addPage: () => void;
  restart: () => void;
}

const PREFIX: Record<string, string> = { card2: 'Cedula', card1: 'Tarjeta', pages: 'Documento' };

export function showResult(root: HTMLElement, mode: Mode, shots: HTMLCanvasElement[], act: ResultActions) {
  let filter: Filter = 'color';
  let layout: Layout = 'sheet';
  let scale: Scale = 1;
  let file: File | null = null;
  const stamp = new Date().toISOString().slice(0, 10);
  let name = `${PREFIX[mode.id]}_${stamp}`;
  const multiCard = mode.isCard && shots.length > 1;

  root.innerHTML = `
    <div class="screen">
      <header class="bar"><h2>Listo para enviar</h2></header>
      <div class="thumbs"></div>
      <div class="opts">
        <label>Filtro
          <select id="f">${(Object.keys(FILTER_LABELS) as Filter[]).map((k) => `<option value="${k}">${FILTER_LABELS[k]}</option>`).join('')}</select>
        </label>
        ${multiCard ? `<label>Formato PDF
          <select id="l"><option value="sheet">Ambas caras en una hoja</option><option value="pages">Una cara por página</option></select>
        </label>` : ''}
        ${mode.isCard ? `<label>Tamaño
          <select id="s"><option value="1">Tamaño real</option><option value="1.5">Ampliado 150%</option></select>
        </label>` : ''}
        <label>Nombre del archivo
          <input id="n" type="text" value="${name}" autocomplete="off" />
        </label>
      </div>
      <div class="actions">
        <button class="btn" id="share" disabled>📤 Compartir (WhatsApp, correo…)</button>
        <button class="btn secondary" id="dl" disabled>⬇️ Descargar PDF</button>
        ${mode.shots === null ? '<button class="btn secondary" id="add">➕ Añadir otra página</button>' : ''}
        <button class="btn ghost" id="new">Nuevo escaneo</button>
      </div>
      <div class="fallback" hidden>
        <p>Tu navegador no puede compartir archivos directamente. Descarga el PDF y adjúntalo:</p>
        <a id="mail" class="btn secondary" target="_blank" rel="noopener">✉️ Abrir correo</a>
        <a id="wa" class="btn secondary" target="_blank" rel="noopener">💬 Abrir WhatsApp</a>
      </div>
      <p class="privacy">🔒 Tus imágenes se procesan solo en este dispositivo.</p>
    </div>`;

  const $ = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
  const thumbs = $<HTMLDivElement>('.thumbs');
  const shareBtn = $<HTMLButtonElement>('#share');
  const dlBtn = $<HTMLButtonElement>('#dl');

  function renderThumbs() {
    thumbs.innerHTML = '';
    shots.forEach((s, i) => {
      const f = applyFilter(s, filter);
      const wrap = document.createElement('figure');
      const img = document.createElement('img');
      img.src = f.toDataURL('image/jpeg', 0.6);
      const cap = document.createElement('figcaption');
      cap.innerHTML = `${mode.label(i)} · <button class="link">Repetir</button>`;
      cap.querySelector('button')!.addEventListener('click', () => act.retake(i));
      wrap.append(img, cap);
      thumbs.append(wrap);
    });
  }

  function rebuild() {
    shareBtn.disabled = dlBtn.disabled = true;
    // se cede el hilo para que el navegador pinte antes del trabajo pesado
    setTimeout(() => {
      const fname = (name.trim() || 'escaneo').replace(/[\\/:*?"<>|]/g, '_').replace(/\.pdf$/i, '') + '.pdf';
      const blob = buildPdf(shots, mode, filter, layout, scale);
      file = new File([blob], fname, { type: 'application/pdf' });
      shareBtn.disabled = dlBtn.disabled = false;
      if (!canShareFile(file)) {
        $<HTMLElement>('.fallback').hidden = false;
        $<HTMLAnchorElement>('#mail').href = mailtoUrl(fname);
        $<HTMLAnchorElement>('#wa').href = whatsappUrl(fname);
      }
    }, 20);
  }

  $<HTMLSelectElement>('#f').addEventListener('change', (e) => {
    filter = (e.target as HTMLSelectElement).value as Filter;
    renderThumbs();
    rebuild();
  });
  root.querySelector('#l')?.addEventListener('change', (e) => {
    layout = (e.target as HTMLSelectElement).value as Layout;
    rebuild();
  });
  root.querySelector('#s')?.addEventListener('change', (e) => {
    scale = Number((e.target as HTMLSelectElement).value) as Scale;
    rebuild();
  });
  let t = 0;
  $<HTMLInputElement>('#n').addEventListener('input', (e) => {
    name = (e.target as HTMLInputElement).value;
    clearTimeout(t);
    t = window.setTimeout(rebuild, 400);
  });

  // El archivo ya está listo al pulsar: navigator.share exige un gesto del usuario reciente.
  shareBtn.addEventListener('click', async () => {
    if (!file) return;
    if (canShareFile(file)) await shareFile(file);
    else { download(file); $<HTMLElement>('.fallback').hidden = false; }
  });
  dlBtn.addEventListener('click', () => file && download(file));
  root.querySelector('#add')?.addEventListener('click', act.addPage);
  $<HTMLButtonElement>('#new').addEventListener('click', act.restart);

  renderThumbs();
  rebuild();
}
