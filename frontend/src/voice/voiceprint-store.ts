import type { Voiceprint } from './voiceprint';

/** A assinatura da voz fica só neste aparelho, e o áudio da calibragem não é guardado. */
const STORAGE_KEY = 'sigo.voz.assinatura', SIZE = 256;
/** Muda se o modelo mudar: a assinatura de um não serve no outro. */
const MODEL = 'wespeaker-resnet34-lm';

export function loadVoiceprint(): Voiceprint | null {
  try {
    const { model, print } = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as { model?: string; print?: Voiceprint };
    return model === MODEL && print?.length === SIZE && print.every(Number.isFinite) ? print : null;
  } catch { return null; }
}
export function saveVoiceprint(print: Voiceprint): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ model: MODEL, print: print.map(value => +value.toFixed(5)) })); } catch { /* navegação privada: vale até fechar */ }
}
export function forgetVoiceprint(): void { try { localStorage.removeItem(STORAGE_KEY); } catch { /* idem */ } }
