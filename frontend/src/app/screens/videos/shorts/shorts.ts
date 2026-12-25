import { Component, computed, DestroyRef, effect, ElementRef, inject, output, signal, untracked, viewChild, ViewEncapsulation } from '@angular/core';
import { clock } from '../../../core/format';
import { createPlayer, playerVars, type YouTubePlayer, YouTubeState } from '../../../core/youtube';
import { MusicPlayerService } from '../../../layout/music-player/music-player.service';
import type { ShortDto, ShortsSession } from '../../../model/api.types';
import { ConnectionService } from '../../../service/connection.service';
import { VideoService } from '../../../service/video.service';
import { Empty } from '../../../ui/empty/empty';
import { Icon } from '../../../ui/icon/icon';
import { Loading } from '../../../ui/loading/loading';

const REPORT_EVERY_SECONDS = 5, SWIPE_PX = 60, WHEEL_MIN = 30, WHEEL_PAUSE_MS = 700;
const STEP: Record<string, 1 | -1> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/**
 * Baralho finito de Shorts, com os canais intercalados. O relógio só anda enquanto o vídeo toca.
 * O saldo e o bloqueio ficam no servidor: valem em qualquer aparelho e não somem limpando o navegador.
 */
@Component({
  selector: 'sigo-shorts',
  imports: [Empty, Icon, Loading],
  templateUrl: './shorts.html',
  styleUrl: './shorts.scss',
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'shorts', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Shorts',
    '(document:keydown.escape)': 'closed.emit()', '(document:keydown)': 'onKey($event)', '(window:pagehide)': 'report()',
    '(wheel)': 'onWheel($event)', '(touchstart)': 'touchY = $event.touches[0].clientY', '(touchend)': 'onTouchEnd($event)',
  },
})
export class Shorts {
  readonly closed = output<void>();
  private readonly videos = inject(VideoService);
  private readonly connection = inject(ConnectionService);
  protected readonly clock = clock;

  protected readonly session = signal<ShortsSession | null>(null);
  protected readonly message = signal<{ heading: string; text: string } | null>(null);
  protected readonly deck = signal<ShortDto[]>([]);
  protected readonly position = signal(0);
  protected readonly short = computed<ShortDto | undefined>(() => this.deck()[this.position()]);
  protected readonly secondsLeft = signal(0);

  private readonly screen = viewChild<ElementRef<HTMLElement>>('screen');
  private player: YouTubePlayer | null = null;
  private timer = 0;
  /** segundos assistidos que o servidor ainda não sabe */
  private unreported = 0;
  protected touchY = 0;
  private lastWheel = 0;

  constructor() {
    const resumeMusic = inject(MusicPlayerService).suspend();
    void this.start();
    effect(cleanup => {
      const element = this.screen()?.nativeElement, short = untracked(this.short);
      if (!element || !short) return;
      let current = true;
      cleanup(() => { current = false; this.stopClock(); this.player?.destroy(); this.player = null; });
      void this.play(element, short).then(player => { if (current) this.player = player; else player.destroy(); }, () => { if (current) this.message.set({ heading: 'Não deu para abrir', text: 'O YouTube não respondeu. Confira a conexão e tente de novo.' }); });
    });
    inject(DestroyRef).onDestroy(() => { this.stopClock(); resumeMusic(); });
  }

  private async start(): Promise<void> {
    try {
      const session = await this.videos.shortsSession(), deck = session.deck ?? [];
      if (!session.enabled) return this.message.set({ heading: 'Shorts desligados', text: 'Ligue de novo em Perfil → Shorts.' });
      if (session.locked) return this.message.set({ heading: 'Por hoje já deu.', text: `Os ${session.budget_minutes} min acabaram. Volta a abrir em ${session.unlock_in_minutes} min.` });
      if (!deck.length) return this.message.set({ heading: 'Nenhum Short guardado ainda.', text: 'Toque em Atualizar na tela de Vídeos para buscar os Shorts dos seus canais.' });
      this.secondsLeft.set(session.remaining_seconds);
      this.position.set(Math.max(0, deck.findIndex(short => !short.seen)));
      this.deck.set(deck);
      this.session.set(session);
    } catch (error) { this.message.set({ heading: 'Não deu para abrir', text: error instanceof Error ? error.message : String(error) }); }
  }

  private play(element: HTMLElement, short: ShortDto): Promise<YouTubePlayer> {
    return createPlayer(element, {
      videoId: short.youtube_id, playerVars: playerVars({ autoplay: 1, fs: 0 }),
      events: {
        onReady: ({ target }) => target.playVideo(),
        onStateChange: ({ data }) => {
          if (data === YouTubeState.playing) { this.startClock(); this.markSeen(short); } else this.stopClock();
          if (data === YouTubeState.ended) this.move(1);
        },
      },
    });
  }
  private markSeen(short: ShortDto): void {
    if (short.seen) return;
    short.seen = true;
    void this.videos.markShortSeen(short.youtube_id).catch(() => undefined);
  }
  protected move(step: 1 | -1): void {
    const next = this.position() + step;
    if (next < 0 || this.message()) return;
    if (next < this.deck().length) this.position.set(next);
    else this.message.set({ heading: 'Acabou o baralho.', text: 'Por hoje são esses. É finito de propósito.' });
  }

  /* ---------- relógio ---------- */
  private startClock(): void {
    clearInterval(this.timer);
    this.timer = window.setInterval(() => {
      this.secondsLeft.update(seconds => Math.max(0, seconds - 1));
      if (++this.unreported >= REPORT_EVERY_SECONDS) void this.report();
      if (!this.secondsLeft()) void this.runOut();
    }, 1000);
  }
  private stopClock(): void { clearInterval(this.timer); void this.report(); }
  private async runOut(): Promise<void> {
    clearInterval(this.timer);
    this.player?.pauseVideo();
    await this.report();
    const { budget_minutes, cooldown_hours } = this.session()!;
    this.message.set({ heading: 'Por hoje já deu.', text: `Os ${budget_minutes} min acabaram. Volta em ${Math.round(cooldown_hours * 60)} min.` });
  }
  protected async report(): Promise<void> {
    const seconds = this.unreported;
    if (!seconds || this.connection.lost()) return;
    this.unreported = 0;
    try { const left = await this.videos.spendShortsTime(seconds); this.secondsLeft.update(mine => Math.min(mine, left)); } catch { this.unreported += seconds; }
  }

  /* ---------- setas, roda e toque ---------- */
  protected onKey({ key }: KeyboardEvent): void { if (STEP[key]) this.move(STEP[key]); }
  protected onWheel({ deltaY }: WheelEvent): void {
    if (Math.abs(deltaY) < WHEEL_MIN || Date.now() - this.lastWheel < WHEEL_PAUSE_MS) return;
    this.lastWheel = Date.now();
    this.move(deltaY > 0 ? 1 : -1);
  }
  protected onTouchEnd(event: TouchEvent): void {
    const distance = event.changedTouches[0].clientY - this.touchY;
    if (Math.abs(distance) > SWIPE_PX) this.move(distance < 0 ? 1 : -1);
  }
}
