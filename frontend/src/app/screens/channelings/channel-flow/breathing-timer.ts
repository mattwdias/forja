import { computed, signal } from '@angular/core';

/** Ciclo de 12 s: inspira 4 s (a bola cresce até encher o anel), segura 2 s e solta em 6 s (encolhe). */
const INHALE = 4, HOLD = 2, EXHALE = 6, CYCLE = INHALE + HOLD + EXHALE;
const SMALLEST = .62;
const ease = (x: number) => .5 - Math.cos(Math.PI * x) / 2;

/**
 * Respiração guiada. O tempo segue o relógio, não os quadros desenhados: com a tela apagada ou a aba escondida
 * a contagem continua, e o desenho retoma quando a pessoa volta.
 */
export class BreathingTimer {
  readonly minutes = signal(5);
  readonly elapsed = signal(0);
  readonly running = signal(false);
  private started = false;
  private startedAt = 0;
  private frame = 0;

  readonly left = computed(() => Math.max(0, Math.ceil(this.minutes() * 60 - this.elapsed())));
  readonly finished = computed(() => this.left() === 0);
  readonly phase = computed(() => {
    if (this.finished()) return 'Pronto';
    if (!this.running()) return 'Pausado';
    const second = this.elapsed() % CYCLE;
    return second < INHALE ? 'Inspira' : second < INHALE + HOLD ? 'Segura' : 'Solta';
  });
  /** tamanho da bola, de 0,62 a 1 */
  readonly scale = computed(() => {
    if (this.finished()) return 1;
    if (!this.running()) return SMALLEST;
    const second = this.elapsed() % CYCLE;
    if (second < INHALE) return SMALLEST + (1 - SMALLEST) * ease(second / INHALE);
    if (second < INHALE + HOLD) return 1;
    return 1 - (1 - SMALLEST) * ease((second - INHALE - HOLD) / EXHALE);
  });

  constructor(private readonly onFinish: () => void) {}

  /** Começa sozinha na primeira vez; depois de voltar de outro passo, espera o toque. */
  begin(): void { if (!this.started) this.start(); }
  toggle(): void { if (this.running()) this.pause(); else this.start(); }
  pause(): void { this.running.set(false); cancelAnimationFrame(this.frame); }
  restart(minutes: number): void { this.minutes.set(minutes); this.elapsed.set(0); this.start(); }

  private start(): void {
    cancelAnimationFrame(this.frame);
    if (this.finished()) this.elapsed.set(0);
    this.started = true;
    this.running.set(true);
    this.startedAt = Date.now() - this.elapsed() * 1000;
    this.frame = requestAnimationFrame(() => this.tick());
  }
  private tick(): void {
    this.elapsed.set(Math.min(this.minutes() * 60, (Date.now() - this.startedAt) / 1000));
    if (this.finished()) { this.running.set(false); this.onFinish(); return; }
    this.frame = requestAnimationFrame(() => this.tick());
  }
}
