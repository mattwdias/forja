import { type DownloadProgress, type SpeechModel, usesWhisper, type VoiceLanguage } from './protocol';

/** Quanto falta para a voz abrir. `opening`: já baixou, e abrir o modelo não dá para medir. */
export interface Loading { percent: number; loadedMb: number; totalMb: number; opening: boolean }

type Part = DownloadProgress['who'];
const MB = 1e6, MOONSHINE_MB = 62;
const SPEECH_MB: Record<SpeechModel, number> = { fast: 48, base: 76, small: 248 };
const PART_MB: Record<Exclude<Part, 'stt'>, number> = { vad: 2.2, spk: 6.6, tts: 8.4 };

/** O tamanho mínimo do que vai baixar: os arquivos aparecem um de cada vez, e sem isso o primeiro, pequeno, já daria 100%. */
export const expectedMb = (parts: Part[], stt: SpeechModel, language: VoiceLanguage): number =>
  parts.reduce((sum, part) => sum + (part !== 'stt' ? PART_MB[part] : language === 'en' && !usesWhisper(language, stt) ? MOONSHINE_MB : SPEECH_MB[stt]), 0);

/** Soma os arquivos dessas partes. */
export function loadingOf(files: Iterable<DownloadProgress>, parts: Part[], minimumMb: number): Loading {
  let loaded = 0, known = 0;
  for (const file of files) if (parts.includes(file.who)) { loaded += Math.min(file.loaded, file.total); known += file.total; }
  const total = Math.max(known, minimumMb * MB), opening = known > 0 && loaded === known && known >= minimumMb * MB * .97;
  return { percent: opening ? 100 : Math.min(99, Math.floor(loaded / total * 100)), loadedMb: Math.round(loaded / MB), totalMb: Math.round((opening ? known : total) / MB), opening };
}
