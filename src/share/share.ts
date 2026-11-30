export function canShareFile(file: File): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
}

/** Abre el menú nativo (WhatsApp, Gmail, etc.). Devuelve false si el usuario cancela. */
export async function shareFile(file: File): Promise<boolean> {
  try {
    await navigator.share({ files: [file], title: file.name });
    return true;
  } catch (e) {
    if ((e as DOMException).name === 'AbortError') return false;
    throw e;
  }
}

export function download(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const mailtoUrl = (name: string) =>
  `mailto:?subject=${encodeURIComponent(name)}&body=${encodeURIComponent('Adjunto el documento escaneado: ' + name)}`;
export const whatsappUrl = (name: string) =>
  `https://wa.me/?text=${encodeURIComponent('Documento escaneado: ' + name)}`;
