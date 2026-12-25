// O áudio como o Bem-te-vi foi treinado para ouvir: cortado nas pausas, sem silêncio digital e em 80 faixas de frequência (mel).

const WINDOW = 400, HOP = 160, BINS = WINDOW / 2 + 1, BANDS = 80, RATE = 16000; // 25 ms a cada 10 ms

/* ---------- cortar ---------- */
const MIN_PART = 8, MAX_PART = 16; // segundos
const PAUSE = 0.25, STEP = 0.05;

/** Fala comprida vai em partes de até 16 s, cortadas no ponto mais quieto: o modelo não viu nada maior, e a memória cresce com o tamanho. */
export function splitAtPauses(audio: Float32Array, rate: number): Float32Array[] {
  const parts: Float32Array[] = [];
  let start = 0;
  while (audio.length - start > MAX_PART * rate) {
    const cut = quietest(audio, start + MIN_PART * rate, start + MAX_PART * rate, rate);
    parts.push(audio.subarray(start, cut));
    start = cut;
  }
  return [...parts, audio.subarray(start)];
}
function quietest(audio: Float32Array, from: number, to: number, rate: number): number {
  const size = PAUSE * rate;
  let best = to, least = Infinity;
  for (let at = from; at + size <= to; at += STEP * rate) {
    let energy = 0;
    for (let i = at; i < at + size; i++) energy += audio[i] * audio[i];
    if (energy < least) { least = energy; best = at + size / 2; }
  }
  return best;
}

const SILENCE = 1e-4, KEPT = 1600, NOISE = 3.5e-4;
/** Tira o silêncio total das pontas e põe um chiado mínimo no resto: zeros exatos (o redutor de ruído do navegador) não existiam no treino. */
export function withFloor(audio: Float32Array): Float32Array {
  const isSound = (sample: number) => Math.abs(sample) > SILENCE, first = audio.findIndex(isSound);
  if (first < 0) return audio;
  const sound = audio.slice(Math.max(0, first - KEPT), audio.findLastIndex(isSound) + KEPT);
  return sound.includes(0) ? sound.map(sample => sample + (Math.random() * 2 - 1) * NOISE) : sound;
}

/* ---------- espectro ---------- */
const LINEAR = 200 / 3, BEND = 1000, LOG_STEP = Math.log(6.4) / 27; // escala mel de Slaney
const toMel = (hz: number) => (hz < BEND ? hz / LINEAR : BEND / LINEAR + Math.log(hz / BEND) / LOG_STEP);
const toHz = (mel: number) => (mel < BEND / LINEAR ? mel * LINEAR : BEND * Math.exp(LOG_STEP * (mel - BEND / LINEAR)));

/** Cada faixa é um triângulo sobre as frequências vizinhas. */
function filters(): { first: number; weights: Float32Array }[] {
  const edges = Array.from({ length: BANDS + 2 }, (_, i) => toHz(toMel(RATE / 2) * i / (BANDS + 1)));
  return Array.from({ length: BANDS }, (_, band) => {
    const [low, middle, high] = edges.slice(band, band + 3);
    const all = Float32Array.from({ length: BINS }, (_, bin) => { const hz = bin * RATE / WINDOW; return Math.max(0, Math.min((hz - low) / (middle - low), (high - hz) / (high - middle))) * 2 / (high - low); });
    const first = Math.max(0, all.findIndex(weight => weight > 0));
    return { first, weights: all.slice(first, all.findLastIndex(weight => weight > 0) + 1) };
  });
}

export class Spectrum {
  private readonly bands = filters();
  private readonly hann = Float64Array.from({ length: WINDOW }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WINDOW));
  private readonly cos = Float64Array.from({ length: WINDOW }, (_, i) => Math.cos(2 * Math.PI * i / WINDOW));
  private readonly sin = Float64Array.from({ length: WINDOW }, (_, i) => Math.sin(2 * Math.PI * i / WINDOW));

  /** Uma linha de 80 faixas a cada 10 ms, em logaritmo, com média 0 e desvio 1. */
  of(audio: Float32Array): { data: Float32Array; frames: number; bands: number } {
    const frames = Math.floor(audio.length / HOP) + 1, data = new Float32Array(frames * BANDS), power = new Float64Array(BINS);
    for (let frame = 0; frame < frames; frame++) {
      this.measure(audio, frame * HOP - WINDOW / 2, power);
      this.bands.forEach(({ first, weights }, band) => {
        let total = 0;
        for (let i = 0; i < weights.length; i++) total += power[first + i] * weights[i];
        data[frame * BANDS + band] = Math.log(Math.max(total, 1e-6));
      });
    }
    const mean = data.reduce((total, value) => total + value, 0) / data.length;
    const deviation = Math.sqrt(data.reduce((total, value) => total + (value - mean) ** 2, 0) / data.length + 1e-5);
    return { data: data.map(value => (value - mean) / deviation), frames, bands: BANDS };
  }
  /** A força de cada frequência na janela. Somar as pontas antes (x[i] ± x[400-i]) corta metade das contas. */
  private measure(audio: Float32Array, start: number, power: Float64Array): void {
    const { hann, cos, sin } = this, half = WINDOW / 2, even = new Float64Array(half + 1), odd = new Float64Array(half + 1);
    const at = (i: number) => (audio[start + i] ?? 0) * hann[i];
    even[0] = at(0); even[half] = at(half);
    for (let i = 1; i < half; i++) { const a = at(i), b = at(WINDOW - i); even[i] = a + b; odd[i] = a - b; }
    for (let bin = 0; bin < BINS; bin++) {
      let real = 0, imaginary = 0;
      for (let i = 0, angle = 0; i <= half; i++) { real += even[i] * cos[angle]; imaginary += odd[i] * sin[angle]; angle += bin; if (angle >= WINDOW) angle -= WINDOW; }
      power[bin] = real * real + imaginary * imaginary;
    }
  }
}
