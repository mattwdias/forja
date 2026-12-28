import { isChromium } from './device';

interface Microphone { stream: MediaStream; source: MediaStreamAudioSourceNode; frames: AudioWorkletNode; mute: GainNode }

const CONNECTION_TIMEOUT_MS = 4000;
const LADDER = [523, 659, 784, 1047];

/**
 * O som do modo voz: microfone → ouvido e voz → alto-falante. Crie dentro do toque da pessoa (exigência do iPhone).
 *
 * No Chrome, o cancelamento de eco do microfone só enxerga o som que sai por WebRTC. A voz do Sigo passa por uma conexão
 * local (uma ponta fala com a outra, no mesmo aparelho): o eco some do microfone e dá para interromper falando, mesmo sem
 * fone. Safari e Firefox já cancelam o eco de tudo que a página toca.
 */
export class VoiceAudio {
  readonly context = new AudioContext({ latencyHint: 'interactive' });
  /** ligue aqui o que deve sair pelo alto-falante */
  readonly voice = this.context.createGain();
  /** termina quando a saída sem eco abriu (ou não deu) */
  readonly ready: Promise<void>;
  private output: AudioNode = this.context.destination;
  private microphone: Microphone | null = null;
  private workletLoaded = false;
  /** mutado: o microfone segue ligado, mas manda silêncio para o ouvido */
  private muted = false;
  /** precisa continuar referenciado: sem isso o navegador recolhe a conexão no meio da fala */
  protected loop: { near: RTCPeerConnection; far: RTCPeerConnection; player: HTMLAudioElement } | null = null;

  constructor(private readonly basePath: string, private readonly onOutputChange: () => void = () => undefined) {
    this.voice.connect(this.output);
    // no iPhone, a voz do sistema ou uma ligação interrompe o áudio da página; sem retomar, o microfone fica aberto e surdo
    this.context.onstatechange = () => { if (this.microphone && !this.running) void this.resume(); };
    this.ready = this.openEchoSafeOutput();
  }

  /** o som sai direto no alto-falante, sem o truque do eco */
  get direct(): boolean { return this.output === this.context.destination; }
  get running(): boolean { return this.context.state === 'running'; }
  get listening(): boolean { return !!this.microphone; }
  get microphoneMuted(): boolean { return this.muted; }
  /** Muta sem fechar o microfone: a faixa de áudio fica desligada, e a conversa segue no mesmo ponto. */
  setMicrophoneMuted(on: boolean): void {
    this.muted = on;
    this.microphone?.stream.getAudioTracks().forEach(track => { track.enabled = !on; });
  }
  async resume(): Promise<void> { if (!this.running && this.context.state !== 'closed') await this.context.resume().catch(() => undefined); }

  /** Liga o microfone e devolve o canal com os quadros a 16 kHz, para mandar ao ouvido. */
  async openMicrophone(): Promise<void> {
    if (this.microphone) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    stream.getAudioTracks().forEach(track => { track.enabled = !this.muted; });
    if (!this.workletLoaded) { await this.context.audioWorklet.addModule(this.basePath + '/voz-microfone.js'); this.workletLoaded = true; }
    const source = this.context.createMediaStreamSource(stream), frames = new AudioWorkletNode(this.context, 'sigo-mic', { numberOfOutputs: 1 });
    const mute = this.context.createGain();
    mute.gain.value = 0;
    source.connect(frames).connect(mute).connect(this.context.destination); // ligado ao destino para o navegador processar
    this.microphone = { stream, source, frames, mute };
  }
  /** Canal direto microfone → worker, sem passar pela página. Chame de novo se o worker for trocado. */
  microphonePort(): MessagePort | null {
    if (!this.microphone) return null;
    const { port1, port2 } = new MessageChannel();
    this.microphone.frames.port.postMessage({ port: port1 }, [port1]);
    return port2;
  }
  closeMicrophone(): void {
    if (!this.microphone) return;
    const { stream, source, frames, mute } = this.microphone;
    stream.getTracks().forEach(track => track.stop());
    [source, frames, mute].forEach(node => node.disconnect());
    this.microphone = null;
  }

  /** Solta tudo. Depois disso, crie outro. */
  close(): void {
    this.closeMicrophone();
    this.loop?.near.close();
    this.loop?.far.close();
    this.loop = null;
    void this.context.close().catch(() => undefined);
  }

  /** Dois tons curtos: subindo, acordou; descendo, voltou a dormir. */
  chime(kind: 'wake' | 'sleep'): void {
    this.play(kind === 'wake' ? [[660, 0], [990, 0.09]] : [[700, 0], [470, 0.1]], 0.12);
  }
  /** Um degrau vencido: a cada um, a escada de notas sobe mais (dó, mi, sol, dó). */
  climb(step: number): void { this.play(LADDER.slice(0, step).map((frequency, i) => [frequency, i * 0.1]), 0.2); }

  private play(notes: number[][], loudness: number): void {
    const start = this.context.currentTime + 0.01;
    for (const [frequency, delay] of notes) {
      const tone = this.context.createOscillator(), volume = this.context.createGain(), at = start + delay;
      tone.type = 'sine';
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.0001, at);
      volume.gain.exponentialRampToValueAtTime(loudness, at + 0.015);
      volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
      tone.connect(volume).connect(this.output);
      tone.start(at);
      tone.stop(at + 0.2);
    }
  }

  private setOutput(output: AudioNode): void {
    this.voice.disconnect();
    this.output = output;
    this.voice.connect(output);
    this.onOutputChange();
  }

  private async openEchoSafeOutput(): Promise<void> {
    if (!isChromium() || !window.RTCPeerConnection) return;
    try {
      const destination = this.context.createMediaStreamDestination(), near = new RTCPeerConnection(), far = new RTCPeerConnection();
      const player = new Audio();
      player.autoplay = true;
      let playing: Promise<boolean> = Promise.resolve(true);
      far.ontrack = ({ streams }) => { player.srcObject = streams[0]; playing = player.play().then(() => true, () => false); };
      await connect(near, far, destination.stream);
      if (!(await isConnected(near)) || !(await playing)) {
        console.warn(`voz: a conexão local de áudio não abriu (${near.iceConnectionState}). Tocando direto, sem o truque do eco.`);
        near.close(); far.close();
        return;
      }
      near.oniceconnectionstatechange = () => {
        if (!/failed|disconnected|closed/.test(near.iceConnectionState) || this.direct) return;
        console.warn(`voz: conexão local ${near.iceConnectionState}. Tocando direto, sem o truque do eco.`);
        this.setOutput(this.context.destination);
      };
      this.loop = { near, far, player };
      this.setOutput(destination);
    } catch (error) { console.warn('voz: saída com cancelamento de eco indisponível', error); }
  }
}

async function connect(near: RTCPeerConnection, far: RTCPeerConnection, stream: MediaStream): Promise<void> {
  near.onicecandidate = ({ candidate }) => { if (candidate) far.addIceCandidate(candidate).catch(() => undefined); };
  far.onicecandidate = ({ candidate }) => { if (candidate) near.addIceCandidate(candidate).catch(() => undefined); };
  stream.getTracks().forEach(track => near.addTrack(track, stream));
  const offer = await near.createOffer();
  await near.setLocalDescription(offer);
  await far.setRemoteDescription(offer);
  const answer = await far.createAnswer(), codec = answer.sdp?.match(/a=rtpmap:(\d+) opus\/48000/i)?.[1];
  if (codec) answer.sdp = answer.sdp!.replace(new RegExp(`(a=fmtp:${codec} [^\\r\\n]*)`), '$1;maxaveragebitrate=128000;usedtx=0');
  await far.setLocalDescription(answer);
  await near.setRemoteDescription(answer);
}

/** A conexão local pode não abrir (rede, VPN, firewall): aí a voz sairia muda. */
function isConnected(connection: RTCPeerConnection): Promise<boolean> {
  return new Promise(resolve => {
    const timeout = setTimeout(() => resolve(false), CONNECTION_TIMEOUT_MS);
    const finish = (connected: boolean) => { clearTimeout(timeout); resolve(connected); };
    const check = () => {
      if (/connected|completed/.test(connection.iceConnectionState) && connection.iceConnectionState !== 'disconnected') finish(true);
      else if (/failed|closed/.test(connection.iceConnectionState)) finish(false);
    };
    connection.oniceconnectionstatechange = check;
    check();
  });
}
