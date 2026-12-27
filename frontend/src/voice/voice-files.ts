// Os arquivos da voz que o navegador guarda (modelos, runtime e listas de fonemas). Se um deles estraga, a voz emperra toda vez,
// porque o navegador abre sempre a mesma cópia: aqui é onde ela é jogada fora, para baixar de novo.

/** listas pequenas, guardadas por workers/transformers.ts */
export const SMALL_FILES = 'forja-voz';
/** os modelos e o runtime, guardados pelo Transformers.js */
const MODELS = 'transformers-cache';

/** Apaga do aparelho os arquivos da voz (ou só os do endereço pedido). O que estiver aberto continua funcionando. */
export async function forgetVoiceFiles(address = /./): Promise<void> {
  for (const name of [MODELS, SMALL_FILES]) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) if (address.test(request.url)) await cache.delete(request);
  }
}

/** Tem som de verdade? Um arquivo estragado pode abrir sem erro e devolver silêncio. */
export const isAudible = (audio: Float32Array): boolean => audio.some(sample => Math.abs(sample) > 0.01) && audio.every(Number.isFinite);
