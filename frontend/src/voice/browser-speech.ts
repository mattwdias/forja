/** Reserva: a voz e o reconhecimento do próprio navegador, para quando o aparelho não roda os modelos (ou ainda está baixando). */

interface RecognitionResult { isFinal: boolean; 0: { transcript: string } }
interface Recognition {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult(event: { results: ArrayLike<RecognitionResult> }): void;
  onerror(event: { error: string }): void;
  onend(): void;
  start(): void; stop(): void; abort(): void;
}
type RecognitionClass = new () => Recognition;
const browser = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
const RecognitionImpl = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;

export const hasBrowserRecognition = !!RecognitionImpl;
export const canUseBrowserRecognition = () => hasBrowserRecognition && isSecureContext;

export interface Dictation { result: Promise<{ text: string; error: string }>; stop(): void; abort(): void }

/** Ouve uma fala. null se o navegador não deixou começar. */
export function recognizeOnce(locale: string, onPartial: (text: string) => void): Dictation | null {
  if (!RecognitionImpl) return null;
  const recognition = new RecognitionImpl();
  Object.assign(recognition, { lang: locale, interimResults: true, continuous: false, maxAlternatives: 1 });
  let text = '', error = '';
  const result = new Promise<{ text: string; error: string }>(resolve => {
    recognition.onresult = ({ results }) => { text = Array.from(results, part => part[0].transcript).join(' ').trim(); onPartial(text); };
    recognition.onerror = event => { error = event.error; };
    recognition.onend = () => resolve({ text, error });
  });
  try { recognition.start(); } catch { return null; }
  return { result, stop: () => recognition.stop(), abort: () => recognition.abort() };
}
export const isMicrophoneDenied = (error: string) => error === 'not-allowed' || error === 'service-not-allowed';

/** Tira a marcação e os emojis, que a voz leria em voz alta. */
export const speakable = (text: string) => text
  .replace(/```[\s\S]*?```/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|__|[*`]|#+ /g, '')
  .replace(/^\s*(?:[-•]|\d+[.)])\s+/gm, '').replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, '')
  .replace(/\n+/g, '. ').replace(/\s+/g, ' ').replace(/\.\s*\./g, '.').trim();

const GOOD_VOICES = /natural|neural|premium|enhanced|google|samantha|luciana|felipe|aria|jenny/i;

/** A voz do navegador, na língua do app. */
export class BrowserVoice {
  private readonly synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  private finish: ((completed: boolean) => void) | null = null;

  constructor(private readonly locale: string) { this.synth?.getVoices(); /* a lista carrega em segundo plano */ }

  get available(): boolean { return !!this.synth; }
  /** Uma fala muda dentro do toque libera o som no iPhone. */
  unlock(): void {
    if (!this.synth) return;
    const silent = new SpeechSynthesisUtterance(' ');
    silent.volume = 0;
    this.synth.speak(silent);
  }
  /** false: não falou ou foi interrompida. */
  say(text: string, speed = 1.05): Promise<boolean> {
    const { synth } = this;
    if (!synth || !text) return Promise.resolve(false);
    this.cancel();
    return new Promise(resolve => {
      const speech = new SpeechSynthesisUtterance(speakable(text)), end = () => this.end(true);
      speech.lang = this.locale;
      speech.voice = this.pick(synth.getVoices());
      speech.rate = speed;
      this.finish = resolve;
      speech.onend = speech.onerror = () => { if (this.finish === resolve) end(); };
      synth.speak(speech);
    });
  }
  cancel(): void { if (this.synth && (this.finish || this.synth.speaking)) { const done = this.finish; this.finish = null; this.synth.cancel(); done?.(false); } }

  private end(completed: boolean): void { const done = this.finish; this.finish = null; done?.(completed); }
  private pick(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
    const lang = (voice: SpeechSynthesisVoice) => voice.lang.replace('_', '-').toLowerCase(), wanted = this.locale.toLowerCase();
    const same = voices.filter(voice => lang(voice) === wanted);
    return same.find(voice => GOOD_VOICES.test(voice.name)) ?? same[0] ?? voices.find(voice => lang(voice).startsWith(wanted.slice(0, 2))) ?? null;
  }
}
