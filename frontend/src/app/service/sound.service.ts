import { Injectable } from '@angular/core';

export type SoundName = 'gain' | 'complete' | 'levelup' | 'channel' | 'streak' | 'lose' | 'relapse' | 'prestige' | 'badge' | 'reflection';
type Note = [frequency: number, seconds: number];

const MELODIES: Record<SoundName, Note[]> = {
  gain: [[660, .07], [880, .09]], complete: [[523, .09], [659, .09], [784, .14]],
  levelup: [[392, .1], [523, .1], [659, .1], [784, .1], [1047, .28]], channel: [[300, .08], [450, .08], [700, .2]],
  streak: [[600, .06], [700, .06], [800, .06], [950, .12]], lose: [[300, .1], [200, .18]], relapse: [[440, .3]],
  prestige: [[262, .15], [392, .15], [523, .15], [784, .15], [1047, .4]], badge: [[880, .08], [1175, .08], [1568, .2]], reflection: [[784, .5]],
};
const WAVE: Partial<Record<SoundName, OscillatorType>> = { lose: 'sawtooth', reflection: 'sine', relapse: 'sine' };

/** Sons do app feitos na hora (WebAudio), sem arquivos. */
@Injectable({ providedIn: 'root' })
export class SoundService {
  /** ligado ou desligado em Perfil → Sons do app */
  enabled = false;
  private context: AudioContext | null = null;

  play(name: SoundName, { force = false } = {}): void {
    if (!force && !this.enabled) return;
    try {
      const context = (this.context ??= new AudioContext());
      let at = context.currentTime;
      for (const [frequency, seconds] of MELODIES[name]) {
        const oscillator = context.createOscillator(), gain = context.createGain();
        oscillator.type = WAVE[name] ?? 'triangle';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(.0001, at);
        gain.gain.exponentialRampToValueAtTime(.18, at + .015);
        gain.gain.exponentialRampToValueAtTime(.0001, at + seconds + .12);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(at);
        oscillator.stop(at + seconds + .15);
        at += seconds;
      }
    } catch { /* navegador sem áudio: segue em silêncio */ }
  }
}
