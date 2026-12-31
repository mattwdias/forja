// Um navegador de mentira, com o que o modo voz usa: microfone, alto-falante e os workers de voz. O ouvido é o de
// verdade (listener.ts); só os modelos são trocados. Cada quadro do microfone diz quem fala e qual palavra: a "transcrição" lê de volta.
type Listener = {
  strict: boolean; filter: object | null; recognizer: object | null; listen(on: boolean): void; push(frame: Float32Array): void;
};
type NewListener = new (detector: object, speechToText: object, post: (event: { type: string }) => void) => Listener;

/** `ECHO`: a voz dele que sobrou no microfone, fraca demais para o detector ter certeza. */
export const ME = 1, TV = 2, ECHO = 3, NOBODY = 0;
const CERTAINTY = { [ME]: 1, [TV]: 1, [ECHO]: 0.7, [NOBODY]: 0 } as Record<number, number>;
const FRAMES_PER_WORD = 12, SILENCE = 24; // 0,4 s por palavra; 0,8 s de silêncio encerram a fala
const pause = () => new Promise(resolve => setImmediate(resolve));

/** O alto-falante: `playing` são as frases tocando ou na fila. */
export const speaker = {
  playing: [] as { sentence: number; onended: (() => void) | null }[],
  /** tudo o que já começou a tocar, na ordem */
  started: [] as number[],
  finish(): void { for (const source of speaker.playing.splice(0)) source.onended?.(); },
};
const parameter = { value: 0, setValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {}, exponentialRampToValueAtTime() {} };
const node = () => ({ gain: parameter, frequency: parameter, port: { postMessage() {} }, connect: (next: unknown) => next, disconnect() {}, start() {}, stop() {} });
class FakeAudioContext {
  state = 'running'; currentTime = 0; destination = node();
  audioWorklet = { addModule: async () => undefined };
  createGain = node; createOscillator = node; createMediaStreamSource = node;
  createBuffer(_channels: number, length: number, rate: number) { return { duration: length / rate, sentence: 0, copyToChannel(samples: Float32Array) { this.sentence = samples[0]!; } }; }
  createBufferSource() {
    const source = {
      ...node(), buffer: null as { sentence: number } | null, sentence: 0, onended: null as (() => void) | null,
      start() { source.sentence = source.buffer!.sentence; speaker.playing.push(source); speaker.started.push(source.sentence); },
      stop() { speaker.playing = speaker.playing.filter(other => other !== source); },
    };
    return source;
  }
  async resume() {}
  async close() {}
}

const signature = (who: number) => Array.from({ length: 256 }, (_, i) => Number(i === who));
let NewEar: NewListener;
export const useListener = (listener: NewListener): void => { NewEar = listener; };

export const microphone = {
  ear: null as Listener | null,
  /** Fala as palavras de `phrase`, a partir da `from`, com silêncio no fim se `end`. `frames`: só o começo, neste tanto de quadros. */
  async say(who: number, phrase: string, { frames = Infinity, skip = 0, end = true } = {}): Promise<void> {
    const words = phrase.split(' ').flatMap((word, i, all) => Array.from({ length: FRAMES_PER_WORD }, () => [who, i, all.length, vocabulary(word)]));
    for (const frame of words.slice(skip, skip + frames)) await microphone.hear(frame);
    if (end && frames === Infinity) for (let i = 0; i < SILENCE; i++) await microphone.hear([NOBODY, 0, 0, 0]);
  },
  async hear([who, position, , word]: number[]): Promise<void> {
    const frame = new Float32Array(512);
    frame.set([who!, position!, word!]);
    microphone.ear!.push(frame);
    await pause();
  },
};
const known: string[] = [''];
function vocabulary(word: string): number { if (!known.includes(word)) known.push(word); return known.indexOf(word); }

/** Os dois workers: o ouvido, com o Listener de verdade, e a boca, que devolve cada frase na hora. */
class FakeWorker {
  onmessage?: (event: { data: object }) => void;
  private readonly isEar: boolean;
  constructor(url: string) { this.isEar = url.includes('ouvido'); }
  terminate(): void { this.onmessage = undefined; }
  private post(data: object): void { this.onmessage?.({ data }); }
  postMessage(command: { type: string; on: boolean; filter: object | null; id: number; i: number }): void {
    const { type } = command;
    if (type === 'init') {
      if (this.isEar) this.openEar(command.filter);
      setTimeout(() => this.post({ type: 'ready', device: 'wasm' }));
    } else if (type === 'say') setTimeout(() => this.post({ type: 'audio', id: command.id, i: command.i, audio: new Float32Array(2000).fill(command.i + 1), sr: 1000, ms: 0 }));
    else if (type === 'listen') microphone.ear!.listen(command.on);
    else if (type === 'strict') microphone.ear!.strict = command.on;
    else if (type === 'filter') microphone.ear!.filter = command.filter;
  }
  private openEar(filter: object | null): void {
    const words = (audio: Float32Array) => Array.from({ length: audio.length / 512 }, (_, i) => audio.subarray(i * 512, i * 512 + 3)).filter(frame => frame[0] !== NOBODY);
    microphone.ear = new NewEar(
      { reset() {}, probability: async (frame: Float32Array) => CERTAINTY[frame[0]!] },
      { transcribe: async (audio: Float32Array) => words(audio).filter((frame, i, all) => frame[1] !== all[i - 1]?.[1]).map(frame => known[frame[2]!]).join(' ') },
      event => this.post(event),
    );
    microphone.ear.filter = filter;
    microphone.ear.recognizer = { signature: async (audio: Float32Array) => { const frames = words(audio); return signature(frames.filter(frame => frame[0] === ME).length * 2 > frames.length ? ME : TV); } };
  }
}

const saved = new Map<string, string>();
export const calibrated = (on: boolean): void => {
  if (on) saved.set('sigo.voz.assinatura', JSON.stringify({ model: 'wespeaker-resnet34-lm', print: signature(ME) })); else saved.delete('sigo.voz.assinatura');
};
/** `sigo`: o endereço da API. Chame antes de carregar os serviços. */
export function openBrowser(sigo: string): void {
  saved.set('forja.voz', JSON.stringify({ v: 5, wake: false })); // sem precisar dizer "Sigo"
  const globals = {
    window: globalThis, addEventListener() {}, isSecureContext: true, location: { pathname: `${sigo}/`, hash: '' }, screen: { width: 1440, height: 900 },
    document: { visibilityState: 'visible', addEventListener() {} },
    navigator: { userAgent: 'teste', platform: 'teste', maxTouchPoints: 0, language: 'pt-BR', mediaDevices: { getUserMedia: async () => ({ getAudioTracks: () => [], getTracks: () => [] }) } },
    localStorage: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value), removeItem: (key: string) => saved.delete(key) },
    speechSynthesis: { cancel() {}, resume() {}, getVoices: () => [], speak() {}, addEventListener() {} }, SpeechSynthesisUtterance: class {},
    AudioContext: FakeAudioContext, AudioWorkletNode: class { constructor() { Object.assign(this, node()); } }, Worker: FakeWorker,
  };
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}
