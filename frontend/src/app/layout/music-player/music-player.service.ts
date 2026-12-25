import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { createPlayer, playerVars, type YouTubePlayer, YouTubeState } from '../../core/youtube';
import { ConnectionService } from '../../service/connection.service';
import { MusicService } from '../../service/music.service';
import { StateService } from '../../service/state.service';
import { ToastService } from '../../service/toast.service';

const INDEX_KEY = 'forja-mu-i', DEFAULT_VOLUME = 40;

/**
 * Música de fundo: toca a lista em sequência e volta ao começo no fim. Começa pausada e minimizada,
 * porque o navegador só libera som depois de um toque.
 */
@Injectable({ providedIn: 'root' })
export class MusicPlayerService {
  private readonly connection = inject(ConnectionService);
  private readonly music = inject(MusicService);
  private readonly store = inject(StateService);
  private readonly toast = inject(ToastService);

  private element: HTMLElement | null = null;
  private player: YouTubePlayer | null = null;
  private loading = false;
  private readonly ready = signal(false);
  private loadedId = '';
  /** a pessoa pediu para tocar: vale mesmo que o player ainda esteja carregando */
  private wanted = false;
  private failures = 0;

  readonly playing = signal(false);
  readonly expanded = signal(false);
  private readonly position = signal(readIndex());

  readonly tracks = computed(() => this.music.settings()?.tracks ?? []);
  readonly index = computed(() => (this.position() < this.tracks().length ? this.position() : 0));
  readonly track = computed(() => this.tracks()[this.index()]);
  readonly volume = computed(() => this.music.settings()?.volume ?? DEFAULT_VOLUME);
  readonly available = computed(() => !!this.store.state()?.settings.onboarded && !!this.music.settings()?.enabled && !!this.track());

  constructor() {
    this.connection.whenBack(() => void this.createPlayer());
    effect(() => {
      const available = this.available(), id = this.track()?.video_id, volume = this.volume();
      if (!this.ready()) return;
      untracked(() => {
        if (!available) { if (this.playing()) this.player!.pauseVideo(); return; }
        this.player!.setVolume(volume);
        if (id !== this.loadedId) this.load(id, this.playing());
      });
    });
  }

  /** Cria o player no elemento escondido assim que houver música para tocar. */
  attach(element: HTMLElement): void { this.element = element; void this.createPlayer(); }

  play(): void { this.wanted = true; void this.createPlayer(); if (this.ready()) this.player!.playVideo(); }
  pause(): void { this.wanted = false; if (this.ready()) this.player!.pauseVideo(); }
  toggle(): void { if (this.playing()) this.pause(); else this.play(); }
  next(): void { this.playAt(this.index() + 1, this.playing() || this.wanted); }
  previous(): void { this.playAt(this.index() - 1, this.playing() || this.wanted); }

  playAt(index: number, play = true): void {
    const count = this.tracks().length;
    if (!count) return;
    this.moveTo((index + count) % count);
    if (play) { this.wanted = true; void this.createPlayer(); }
    if (this.ready()) this.load(this.track()!.video_id, play);
  }

  /** Tira uma faixa da lista sem perder a que está tocando. */
  async remove(videoId: string): Promise<void> {
    const current = this.track()?.video_id;
    await this.music.remove(videoId);
    const index = this.tracks().findIndex(track => track.video_id === current);
    this.moveTo(index >= 0 ? index : Math.min(this.index(), Math.max(0, this.tracks().length - 1)));
  }

  setPlayerVolume(volume: number): void { if (this.ready()) this.player!.setVolume(volume); }

  /** Pausa enquanto outra coisa faz som (vídeo, Short, voz). Devolve a função que retoma, se estava tocando. */
  suspend(): () => void {
    if (!this.playing()) return () => undefined;
    this.player!.pauseVideo();
    return () => { if (this.ready() && this.available()) this.player!.playVideo(); };
  }

  private moveTo(index: number): void {
    this.position.set(index);
    try { localStorage.setItem(INDEX_KEY, String(index)); } catch { /* navegação privada */ }
  }
  private load(videoId: string, play: boolean): void {
    this.loadedId = videoId;
    if (play) this.player!.loadVideoById({ videoId }); else this.player!.cueVideoById({ videoId });
  }

  private async createPlayer(): Promise<void> {
    const track = this.track();
    if (this.loading || !this.element || !this.available() || !track) return;
    this.loading = true;
    this.loadedId = track.video_id;
    const player: YouTubePlayer | null = await createPlayer(this.element, {
      width: 200, height: 200, videoId: track.video_id, playerVars: playerVars({ controls: 0, disablekb: 1, fs: 0 }),
      events: {
        onReady: () => { this.player = player; this.ready.set(true); if (this.wanted) this.playAt(this.index()); },
        onStateChange: ({ data }) => {
          this.playing.set(data === YouTubeState.playing);
          if (data === YouTubeState.playing) this.failures = 0;
          if (data === YouTubeState.ended) this.playAt(this.index() + 1);
        },
        onError: () => this.onError(),
      },
    }).catch(() => null);
    if (!player) this.loading = false; // o YouTube não respondeu: tenta de novo no próximo toque ou quando a conexão voltar
  }
  private onError(): void {
    if (this.connection.lost()) return;
    this.toast.show({ text: `"${this.track()?.title || 'Essa música'}" não pode tocar fora do YouTube. Tire da lista em Músicas.`, bad: true });
    if (this.tracks().length > 1 && ++this.failures < this.tracks().length) return this.playAt(this.index() + 1);
    this.playing.set(false);
    this.wanted = false;
  }
}

function readIndex(): number { try { return Number(localStorage.getItem(INDEX_KEY)) || 0; } catch { return 0; } }
