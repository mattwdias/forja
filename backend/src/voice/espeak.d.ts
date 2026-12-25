declare module '@echogarden/espeak-ng-emscripten' {
  export interface EspeakWorker { set_voice(name: string): void; text_to_phonemes(text: string, separated: 1): object }
  export interface EspeakModule { eSpeakNGWorker: new () => EspeakWorker; HEAPU8: Uint8Array; getPointer(result: object): number; _free(pointer: number): void }
  export default function create(): Promise<EspeakModule>;
}
