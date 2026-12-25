type LegacyDocument = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?(): void };
type LegacyElement = HTMLElement & { webkitRequestFullscreen?(): void };

const page = document as LegacyDocument;
const isFullscreen = () => !!(page.fullscreenElement ?? page.webkitFullscreenElement);

/** Tela cheia do navegador, quando ele deixa (o iPhone não). `onLeave` avisa se a pessoa saiu pelo Esc do navegador. */
export class Fullscreen {
  private active = false;

  constructor(private readonly onLeave: () => void) {
    for (const event of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(event, this.changed);
  }
  private readonly changed = () => { if (this.active && !isFullscreen()) { this.active = false; this.onLeave(); } };

  /** Chame dentro do toque. */
  async enter(): Promise<void> {
    const root = document.documentElement as LegacyElement;
    if (isFullscreen()) return;
    this.active = true;
    try { await (root.requestFullscreen ? root.requestFullscreen() : root.webkitRequestFullscreen?.()); } catch { this.active = false; }
  }
  leave(): void {
    if (!this.active) return;
    this.active = false;
    if (isFullscreen()) void (page.exitFullscreen ? page.exitFullscreen().catch(() => undefined) : page.webkitExitFullscreen?.());
  }
  destroy(): void {
    this.leave();
    for (const event of ['fullscreenchange', 'webkitfullscreenchange']) document.removeEventListener(event, this.changed);
  }
}
