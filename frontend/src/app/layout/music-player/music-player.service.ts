import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { BASE_PATH } from '../../core/base-path';
import { MusicService } from '../../service/music.service';
import { StateService } from '../../service/state.service';
import { ToastService } from '../../service/toast.service';

/** Vem com o app (frontend/public/musica). Trocou a música? Troque também o nome do arquivo: o aparelho guarda pelo nome. */
const FILE = 'noturno-1.m4a';
/** o nome não começa com "forja-shell-": o service worker apaga esses a cada versão do app */
const CACHE = 'sigo-musica';
const DEFAULT_VOLUME = 40;

/**
 * Música de fundo, em ciclo. Baixa inteira no primeiro toque e fica no aparelho: não baixa de novo, e
 * toca mesmo se a conexão cair com o app aberto. Tocar de um
 * arquivo já baixado também poupa o Safari de pedir a música em pedaços ao servidor.
 */
@Injectable({ providedIn: 'root' })
export class MusicPlayerService {
  private readonly music = inject(MusicService);
  private readonly store = inject(StateService);
  private readonly toast = inject(ToastService);

  private audio: HTMLAudioElement | null = null;
  /** a pessoa quer ouvir: pausar durante o download desiste */
  private wanted = false;

  readonly playing = signal(false);
  readonly loading = signal(false);
  readonly available = computed(() => !!this.store.state()?.settings.onboarded && !!this.music.settings()?.enabled);
  private readonly volume = computed(() => (this.music.settings()?.volume ?? DEFAULT_VOLUME) / 100);

  constructor() {
    effect(() => { const volume = this.volume(); if (this.audio) this.audio.volume = volume; });
    effect(() => { if (!this.available()) this.pause(); });
  }

  toggle(): void { if (this.playing() || this.loading()) this.pause(); else void this.play(); }
  pause(): void { this.wanted = false; this.loading.set(false); this.audio?.pause(); }

  /** Pausa enquanto outra coisa faz som (vídeo, Short, voz). Devolve a função que retoma, se estava tocando. */
  suspend(): () => void {
    if (!this.playing() && !this.loading()) return () => undefined;
    this.pause();
    return () => { if (this.available()) void this.play(); };
  }

  private async play(): Promise<void> {
    this.wanted = true;
    const audio = this.audio ??= this.create();
    if (!audio.src) {
      audio.load(); // ainda dentro do toque: é o que faz o iPhone deixar tocar quando o download acabar
      this.loading.set(true);
      try {
        const address = URL.createObjectURL(await download());
        if (audio.src) URL.revokeObjectURL(address); else audio.src = address; // dois toques seguidos baixam duas vezes, e vale o primeiro
      } catch {
        if (this.wanted) this.toast.show({ text: 'A música não baixou. Tente de novo com internet.', bad: true });
        return this.pause();
      }
      if (!this.wanted) return;
      this.loading.set(false);
    }
    await audio.play().catch(() => undefined); // o navegador recusou: o botão continua em tocar
  }
  private create(): HTMLAudioElement {
    const audio = new Audio();
    audio.loop = true;
    audio.volume = this.volume();
    audio.onplaying = () => this.playing.set(true);
    audio.onpause = () => this.playing.set(false);
    return audio;
  }
}

async function download(): Promise<Blob> {
  const address = `${BASE_PATH}/musica/${FILE}`, cache = await globalThis.caches?.open(CACHE).catch(() => undefined); // sem https não há cache
  const saved = await cache?.match(address);
  if (saved) return saved.blob();
  const response = await fetch(address);
  if (!response.ok) throw new Error(`música: ${response.status}`);
  const copy = response.clone(), music = await response.blob();
  await cache?.put(address, copy).catch(() => undefined); // aparelho cheio: toca do mesmo jeito
  return music;
}
