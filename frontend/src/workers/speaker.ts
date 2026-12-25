import { type Voiceprint, unit } from '../voice/voiceprint';
import type { FileProgress, Model, Tensor, Transformers } from './transformers';

const REPOSITORY = 'onnx-community/wespeaker-voxceleb-resnet34-LM';

/** Reconhece quem fala pelo timbre: WeSpeaker ResNet34 (CC BY 4.0), 7 MB, sempre no processador. */
export class SpeakerModel {
  private constructor(private readonly prepare: (audio: Float32Array) => Promise<Record<string, Tensor>>, private readonly model: Model<{ last_hidden_state: Tensor }>) {}

  static async load(library: Transformers, progress_callback: (progress: FileProgress) => void): Promise<SpeakerModel> {
    const prepare = await library.AutoProcessor.from_pretrained(REPOSITORY, {});
    return new SpeakerModel(prepare, await library.AutoModel.from_pretrained<{ last_hidden_state: Tensor }>(REPOSITORY, { device: 'wasm', dtype: 'q8', progress_callback }));
  }
  async signature(audio: Float32Array): Promise<Voiceprint> { return unit((await this.model(await this.prepare(audio))).last_hidden_state.data); }
}
