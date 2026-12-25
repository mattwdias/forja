/**
 * Celular sem memória fecha a página de repente, sem erro para tratar. Por isso, enquanto a voz está ligada, uma marca fica
 * guardada no aparelho. Quem sai normalmente (encerra a voz, troca de app, fecha a página) apaga a marca; se ela ainda está lá
 * na próxima vez, a página morreu com a voz ligada, e quem chamou deve abrir algo mais leve (`lighter`, em settings.ts).
 */
const MARK = 'sigo.voz.ligada';
let voiceOn = false;

function mark(on: boolean): void {
  try { if (on) localStorage.setItem(MARK, '1'); else localStorage.removeItem(MARK); } catch { /* navegação privada: fica sem a proteção */ }
}

export function voiceStarted(): void { voiceOn = true; mark(true); }
export function voiceStopped(): void { voiceOn = false; mark(false); }

/** A página morreu com a voz ligada? Responde uma vez só. */
export function voiceCrashed(): boolean {
  try { return !voiceOn && localStorage.getItem(MARK) !== null; } catch { return false; } finally { if (!voiceOn) mark(false); }
}

if (typeof document !== 'undefined') {
  // em segundo plano, o celular fecha páginas por rotina: isso não conta
  document.addEventListener('visibilitychange', () => { if (voiceOn) mark(document.visibilityState === 'visible'); });
  addEventListener('pagehide', () => mark(false));
}
