import { MODES, type ModeId } from '../scan/modes';

export function showHome(root: HTMLElement, onPick: (id: ModeId) => void) {
  root.innerHTML = `
    <div class="screen">
      <header class="hero">
        <h1>Scan Nerd</h1>
        <p>Escáner sin anuncios. Todo se queda en tu teléfono.</p>
      </header>
      <div class="modes">
        ${MODES.map((m) => `
          <button class="mode" data-id="${m.id}">
            <span class="mi">${m.icon}</span>
            <span><strong>${m.title}</strong><small>${m.desc}</small></span>
          </button>`).join('')}
      </div>
      <p class="tip">💡 El recuadro se pone <b style="color:var(--bad)">rojo</b> si el documento está mal ubicado y <b style="color:var(--ok)">verde</b> cuando puedes capturar (o lo hace sola).</p>
    </div>`;
  root.querySelectorAll<HTMLButtonElement>('.mode').forEach((b) =>
    b.addEventListener('click', () => onPick(b.dataset.id as ModeId)),
  );
}
