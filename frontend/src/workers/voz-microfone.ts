// AudioWorklet: reduz o microfone para 16 kHz e manda quadros de 512 amostras direto para o worker do ouvido.
import { FRAME_SAMPLES, SAMPLE_RATE } from '../voice/protocol';

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

class SigoMic extends AudioWorkletProcessor {
  private readonly ratio = sampleRate / SAMPLE_RATE;
  private position = 0;
  private sum = 0;
  private count = 0;
  private frame = new Float32Array(FRAME_SAMPLES);
  private filled = 0;
  private ear: MessagePort | null = null;

  constructor() {
    super();
    this.port.onmessage = ({ data }: MessageEvent<{ port?: MessagePort }>) => { if (data.port) this.ear = data.port; };
  }

  process([input]: Float32Array[][]): boolean {
    const channel = input?.[0];
    if (!channel || !this.ear) return true;
    for (const sample of channel) {
      this.sum += sample;
      this.count++;
      if (++this.position < this.ratio) continue;
      this.position -= this.ratio;
      this.push(this.sum / this.count);
      this.sum = this.count = 0;
    }
    return true;
  }

  private push(sample: number): void {
    this.frame[this.filled++] = sample;
    if (this.filled < FRAME_SAMPLES) return;
    this.ear!.postMessage(this.frame, [this.frame.buffer]);
    this.frame = new Float32Array(FRAME_SAMPLES);
    this.filled = 0;
  }
}
registerProcessor('sigo-mic', SigoMic);
