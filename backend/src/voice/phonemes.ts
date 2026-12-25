// Texto → fonemas (IPA) para a voz do Sigo (Paradee), em português ou inglês americano.
// O modelo de voz roda no aparelho, mas esta conversão fica aqui: o eSpeak NG com o dicionário do português pesa 24 MB,
// que cada celular teria de baixar. Aqui ele carrega uma vez e responde em poucos milissegundos.
// O mapeamento reproduz o EspeakG2P do misaki (hexgrad), que gerou os dados de treino do Kokoro v1.0 e, por ele, do Paradee.
import type { EspeakModule, EspeakWorker } from '@echogarden/espeak-ng-emscripten';
import type { SpokenSentence } from '../../../shared/api.types.ts';
import type { Lang } from '../lib/lang.ts';
import { messageOf } from '../lib/util.ts';
import { sentencesOf, speakable } from './speakable.ts';

/* ---------- eSpeak NG ---------- */
// O build do Echogarden dá a mesma saída do oficial (conferido palavra a palavra) e responde em ~1 ms por frase,
// em vez de recarregar o módulo a cada chamada (~35 ms).
const VOICES: Record<Lang, string> = { pt: 'pt-br', en: 'en-us' };
let espeak: { module: EspeakModule; worker: EspeakWorker; voice: string } | null = null, loading: Promise<void> | null = null, failure: string | null = null;

export const loadPhonemes = (): Promise<void> => loading ??= startEspeak();
async function startEspeak(): Promise<void> {
  try {
    const { default: create } = await import('@echogarden/espeak-ng-emscripten'), module = await create();
    espeak = { module, worker: new module.eSpeakNGWorker(), voice: '' };
  } catch (error) {
    failure = messageOf(error);
    loading = null; // a próxima chamada tenta de novo
    console.error('Voz: eSpeak NG não carregou:', failure);
    throw error;
  }
}
export const phonemesStatus = () => ({ ready: !!espeak, error: failure });

const utf8 = new TextDecoder();
/** Os fonemas separados por "_". */
function runEspeak(text: string, lang: Lang): string {
  const { module, worker, voice } = espeak!, wanted = VOICES[lang];
  if (voice !== wanted) {
    worker.set_voice(wanted);
    espeak!.voice = wanted;
  }
  // o resultado é um char* na memória do WASM: lê até o zero e libera
  const start = module.getPointer(worker.text_to_phonemes(text, 1));
  if (!start) return '';
  const result = utf8.decode(module.HEAPU8.subarray(start, module.HEAPU8.indexOf(0, start)));
  module._free(start);
  return result;
}

/* ---------- do eSpeak para o Kokoro ---------- */
const TO_KOKORO = Object.entries({
  'a^ɪ': 'I', 'a^ʊ': 'W', 'd^z': 'ʣ', 'd^ʒ': 'ʤ', 'e^ɪ': 'A', 'o^ʊ': 'O', 'ə^ʊ': 'Q', 's^s': 'S', 't^s': 'ʦ', 't^ʃ': 'ʧ', 'ɔ^ɪ': 'Y',
}).sort(([a], [b]) => (a < b ? -1 : 1));
/** Inglês americano: o mesmo ajuste do misaki (EspeakFallback, US). */
const ENGLISH_FIXES: [RegExp, string][] = [[/ɚ/g, 'əɹ'], [/ɜːɹ/g, 'ɜɹ'], [/r/g, 'ɹ'], [/[xç]/g, 'k'], [/ɬ/g, 'l'], [/ʲ/g, ''], [/ɐ/g, 'ə'], [/ɾ/g, 'T'], [/ʔ/g, 't'], [/ː/g, '']];

/** O misaki recebe uma ligadura (^) entre as letras de um fonema, menos antes de diacríticos (U+02B0 a U+036F), e troca por uma letra só (t^ʃ → ʧ). */
function toKokoro(phoneme: string): string {
  let tied = '';
  for (const letter of phoneme) {
    const code = letter.codePointAt(0)!, isDiacritic = code >= 0x2b0 && code <= 0x36f;
    tied += (tied && !isDiacritic ? '^' : '') + letter;
  }
  return TO_KOKORO.reduce((text, [from, to]) => text.replaceAll(from, to), tied).replaceAll('^', '');
}
function phonemesOf(words: string, lang: Lang): string {
  if (!/[\p{L}\p{N}]/u.test(words)) return words;
  const spoken = runEspeak(words, lang).replace(/\s*\|\s*/g, ' ').replace(/\([a-z]{2,3}(?:-[a-z0-9]+)?\)/gi, '').split(/\s+/).filter(Boolean)
    .map(word => word.split('_').filter(Boolean).map(toKokoro).join('')).join(' ').replace(/-/g, '');
  return lang === 'en' ? ENGLISH_FIXES.reduce((text, [from, to]) => text.replace(from, to), spoken) : spoken;
}

const PUNCTUATION = /(\s*[;:,.!?¡¿—…"«»“”(){}[\]]+\s*)+/g;
/** A pontuação fica como está (dá as pausas); só as palavras viram fonemas. */
function phonemize(text: string, lang: Lang): string {
  const quoted = text.replace(/«/g, '“').replace(/»/g, '”').replace(/\(/g, '«').replace(/\)/g, '»');
  let result = '', last = 0;
  for (const { 0: mark, index } of quoted.matchAll(PUNCTUATION)) {
    result += phonemesOf(quoted.slice(last, index), lang) + mark;
    last = index + mark.length;
  }
  return (result + phonemesOf(quoted.slice(last), lang)).replace(/«/g, '(').replace(/»/g, ')').replace(/\s+/g, ' ').trim();
}

/* ---------- para as rotas ---------- */
const MAX_SENTENCE = 600;
const spoken = (text: string, lang: Lang): SpokenSentence => ({ text, ps: phonemize(text, lang) });
/** Uma resposta inteira, já dividida em frases. */
export const speechOf = (markdown: string, lang: Lang): SpokenSentence[] => sentencesOf(speakable(markdown, lang)).map(text => spoken(text, lang));
/** Frases que o app já dividiu. */
export const speechOfSentences = (texts: string[], lang: Lang): SpokenSentence[] => texts.map(text => spoken(speakable(text, lang).slice(0, MAX_SENTENCE), lang));
