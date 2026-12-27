import { forgetVoiceFiles } from './voice-files';

const LAST_REPAIR = 'sigo.voz.conserto', REPAIR_EVERY_MS = 24 * 3600_000;

/**
 * Apaga os arquivos para baixar de novo, se isso puder ajudar. Uma vez por dia: num aparelho que não roda o modelo, cada
 * tentativa seria um download à toa. E só com o servidor respondendo: sem internet, a cópia guardada é a única que há.
 */
export async function repairVoiceFiles(address: RegExp, probe: string): Promise<boolean> {
  try {
    if (Date.now() - Number(localStorage.getItem(LAST_REPAIR) ?? 0) < REPAIR_EVERY_MS) return false;
    if (!(await fetch(probe, { cache: 'no-store', credentials: 'omit' })).ok) return false;
    await forgetVoiceFiles(address);
    localStorage.setItem(LAST_REPAIR, String(Date.now()));
    return true;
  } catch { return false; }
}
