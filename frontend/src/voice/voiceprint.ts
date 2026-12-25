// "Só a minha voz": a assinatura da voz (256 números que o modelo tira do timbre) e quando duas são da mesma pessoa.
// Os cortes saíram das medidas em docs/VOZ.md, "Só a minha voz".

export type Voiceprint = number[];
/** Quanto a voz precisa parecer com a da calibragem. */
export type Rigor = 'loose' | 'normal' | 'strict';
/** O que o ouvido precisa para deixar passar uma voz só. */
export interface VoiceFilter { voiceprint: Voiceprint; rigor: Rigor }

/** A nota que a fala inteira precisa tirar. */
const NEEDED: Record<Rigor, number> = { loose: 0.3, normal: 0.36, strict: 0.44 };
/** No meio da fala a voz é conferida várias vezes, e cada uma é uma chance de errar: vale uma nota alta, ou duas médias seguidas. */
const EARLY_EXTRA = 0.06, TWICE_DISCOUNT = 0.04;
/** Já é a pessoa falando: cortar a frase dela é pior do que deixar passar um pouco da TV. */
const GOING_ON_DISCOUNT = 0.07;
/** Em pouco tempo de fala, a mesma voz tira uma nota mais baixa. */
const SHORT_SECONDS = 1.2, SHORT_DISCOUNT = 0.07;
/** "Sim", "para": quase não dá para saber de quem é. Logo depois de a pessoa falar, a dúvida conta a favor dela. */
const TINY_SECONDS = 1, TINY_DISCOUNT = 0.15;

export function unit(values: ArrayLike<number>): Voiceprint {
  const list = Array.from(values), size = Math.hypot(...list) || 1;
  return list.map(value => value / size);
}
/** De -1 a 1: quanto as vozes se parecem. Pessoas diferentes ficam perto de 0. */
export const similarity = (a: Voiceprint, b: Voiceprint): number => a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);
export const average = (prints: Voiceprint[]): Voiceprint => unit((prints[0] ?? []).map((_, i) => prints.reduce((sum, print) => sum + print[i], 0)));

/** `early`: ainda não se sabe quem fala; `going-on`: a pessoa já foi reconhecida nesta fala; `end`: a fala inteira. */
export type Moment = 'early' | 'going-on' | 'end';
export interface Hearing {
  rigor: Rigor; moment: Moment; seconds: number;
  /** a nota da conferida anterior, nesta mesma fala */
  previous?: number;
  /** a pessoa falou há pouco */
  justSpoke?: boolean;
}
export function isSameVoice(score: number, { rigor, moment, seconds, previous = -1, justSpoke = false }: Hearing): boolean {
  if (moment === 'early') return score >= NEEDED[rigor] + EARLY_EXTRA || Math.min(score, previous) >= NEEDED[rigor] - TWICE_DISCOUNT;
  if (moment === 'going-on') return score >= NEEDED[rigor] - GOING_ON_DISCOUNT;
  const discount = justSpoke && seconds < TINY_SECONDS ? TINY_DISCOUNT : seconds < SHORT_SECONDS ? SHORT_DISCOUNT : 0;
  return score >= NEEDED[rigor] - discount;
}
