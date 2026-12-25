// Bem-te-vi: reconhecimento de fala só em português do Brasil (marcelolx/bemtevi, Apache 2.0), 48 MB, sempre no processador.
// São três modelos: o encoder ouve a fala inteira, e o decoder e o joint escrevem, pedaço por pedaço, enquanto percorrem o áudio.
// O preparo do áudio repete o do treino (bemtevi/frontend.py e runtime.py no GitHub do autor): mudou lá, mude aqui.
import { SAMPLE_RATE } from '../voice/protocol';
import { numbersToDigits } from '../voice/spoken-numbers';
import type { Transcribes } from './listener';
import { splitAtPauses, Spectrum, withFloor } from './speech-audio';
import { cachedFile, type FileProgress, type Model, type Tensor, type Transformers } from './transformers';

export const BEM_TE_VI = 'marcelolx/bemtevi';
const STATE = 512, MAX_PIECES_PER_STEP = 5;
const BLANK = 0;

interface Encoded { enc_proj: Tensor; enc_lens: { data: BigInt64Array } }
interface Decoded { pred_proj: Tensor; h_out: Tensor; c_out: Tensor }
interface Models { encoder: Model<Encoded>; decoder: Model<Decoded>; joint: Model<{ logits: Tensor }> }

export class BemTeVi implements Transcribes {
  private readonly spectrum = new Spectrum();
  /** o decoder antes da primeira palavra: igual em toda fala */
  private beginning: Promise<Decoded> | null = null;

  private constructor(private readonly library: Transformers, private readonly models: Models, private readonly pieces: string[]) {}

  static async load(library: Transformers, progress_callback: (progress: FileProgress) => void): Promise<BemTeVi> {
    const open = <Output>(model_file_name: string) => library.AutoModel.from_pretrained<Output>(BEM_TE_VI, { config: { model_type: 'custom' }, model_file_name, dtype: 'fp32', device: 'wasm', progress_callback });
    const pieces = piecesOf(new Uint8Array(await (await cachedFile(BEM_TE_VI, 'tokenizer/ptbr_unigram_1024.model')).arrayBuffer()));
    // um de cada vez: abertos juntos, o pico de memória soma
    const models = { encoder: await open<Encoded>('encoder_w4a8'), decoder: await open<Decoded>('decoder_step_w4a8'), joint: await open<{ logits: Tensor }>('joint_out_w4a8') };
    return new BemTeVi(library, models, pieces);
  }

  async transcribe(audio: Float32Array): Promise<string> {
    const parts: string[] = [];
    for (const part of splitAtPauses(audio, SAMPLE_RATE)) parts.push(await this.write(withFloor(part)));
    const text = numbersToDigits(parts.join(' ').replace(/\s+/g, ' ').trim());
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  private async write(audio: Float32Array): Promise<string> {
    const { Tensor } = this.library, { data, frames, bands } = this.spectrum.of(audio);
    const { enc_proj, enc_lens } = await this.models.encoder({ feats: new Tensor('float32', data, [1, frames, bands]), mel_lens: new Tensor('int64', BigInt64Array.from([BigInt(frames)]), [1]) });
    let state = await (this.beginning ??= this.next(BLANK));
    const written: number[] = [];
    for (let step = 0; step < Number(enc_lens.data[0]); step++) {
      const heard = new Tensor('float32', enc_proj.data.slice(step * STATE, (step + 1) * STATE), [1, STATE]);
      for (let i = 0; i < MAX_PIECES_PER_STEP; i++) {
        const piece = likeliest((await this.models.joint({ enc_frame: heard, pred_step: state.pred_proj })).logits.data);
        if (piece === BLANK) break;
        written.push(piece);
        state = await this.next(piece, state);
      }
    }
    return written.map(piece => this.pieces[piece] ?? '').join('').replaceAll('▁', ' ');
  }
  private next(piece: number, previous?: Decoded): Promise<Decoded> {
    const { Tensor } = this.library, empty = () => new Tensor('float32', new Float32Array(STATE), [1, 1, STATE]);
    return this.models.decoder({ tok: new Tensor('int64', BigInt64Array.from([BigInt(piece)]), [1, 1]), h_in: previous?.h_out ?? empty(), c_in: previous?.c_out ?? empty() });
  }
}

function likeliest(scores: Float32Array): number {
  let best = 0;
  for (let i = 1; i < scores.length; i++) if (scores[i] > scores[best]) best = i;
  return best;
}

/** Os pedaços de palavra, lidos do arquivo do SentencePiece (protobuf: a lista é o campo 1, e o texto de cada um, o campo 1 dele). */
export function piecesOf(file: Uint8Array): string[] {
  const decoder = new TextDecoder();
  return fieldsOf(file).filter(({ id }) => id === 1).map(({ bytes }) => decoder.decode(fieldsOf(bytes).find(({ id }) => id === 1)?.bytes));
}
/** Os campos de texto; os números (peso e tipo de cada pedaço) são pulados. */
function fieldsOf(bytes: Uint8Array): { id: number; bytes: Uint8Array }[] {
  const fields: { id: number; bytes: Uint8Array }[] = [];
  let at = 0;
  const number = () => { for (let value = 0, unit = 1; ; unit *= 128) { const byte = bytes[at++]; value += (byte & 127) * unit; if (byte < 128) return value; } };
  while (at < bytes.length) {
    const key = number(), kind = key % 8;
    if (kind === 0) { number(); continue; }
    const size = kind === 2 ? number() : kind === 5 ? 4 : 8;
    if (kind === 2) fields.push({ id: Math.floor(key / 8), bytes: bytes.subarray(at, at + size) });
    at += size;
  }
  return fields;
}
