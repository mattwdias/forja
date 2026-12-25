import type { VoiceLanguage } from './protocol';
import { average, similarity, type Voiceprint } from './voiceprint';

/** Uma frase da calibragem, como o ouvido a escutou. */
export interface VoiceSample {
  voiceprint: Voiceprint;
  /** segundos de fala, sem as pausas */
  seconds: number;
  /** barulho na pausa depois da frase, em relação à voz: 0 = silêncio, 1 = tão alto quanto ela */
  noise: number;
}
export type SampleProblem = 'short' | 'noisy' | 'different' | 'restarted';

/** Frases do dia a dia, com sons variados e uns 4 segundos cada. */
export const PHRASES: Record<VoiceLanguage, string[]> = {
  pt: [
    'Sigo, me conta o que eu tenho para fazer hoje de manhã.',
    'Ontem eu dormi bem, acordei cedo e fui caminhar no parque.',
    'Marca uma reunião na quinta-feira, às três e meia da tarde.',
    'Gosto de café forte, música boa e um livro antes de dormir.',
  ],
  en: [
    'Sigo, tell me what I need to get done this morning.',
    'Yesterday I slept well, woke up early and walked in the park.',
    'Schedule a meeting on Thursday at half past three in the afternoon.',
    'I like strong coffee, good music and a book before going to sleep.',
  ],
};

const MIN_SECONDS = 1.6, MAX_NOISE = 0.4;
/** Duas frases da mesma pessoa quase sempre passam de 0,38; de pessoas diferentes, 1 em 200. */
const SAME_PERSON = 0.38;

/** A calibragem: junta uma assinatura por frase e recusa as que estragariam o resultado. */
export class Enrollment {
  private prints: Voiceprint[] = [];
  private mismatches = 0;
  private readonly total: number;

  constructor(total: number) { this.total = total; }

  get count(): number { return this.prints.length; }
  get done(): boolean { return this.count >= this.total; }
  get voiceprint(): Voiceprint { return average(this.prints); }

  /** Aceita a frase (null) ou diz por que ela precisa ser lida de novo. */
  add({ voiceprint, seconds, noise }: VoiceSample): SampleProblem | null {
    if (seconds < MIN_SECONDS) return 'short';
    if (noise > MAX_NOISE) return 'noisy';
    if (this.prints.length && similarity(voiceprint, this.voiceprint) < SAME_PERSON) {
      if (++this.mismatches < 2) return 'different';
      this.prints = []; // duas seguidas não bateram: a errada pode ser a primeira
      this.mismatches = 0;
      return 'restarted';
    }
    this.mismatches = 0;
    this.prints.push(voiceprint);
    return null;
  }
}
