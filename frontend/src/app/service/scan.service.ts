import { Injectable, inject } from '@angular/core';
import { AssistantService, isTooBig, type Transcription } from './assistant.service';
import { StateService } from './state.service';
import { ToastService } from './toast.service';

const MAX_FILES = 10;

/** Lê fotos e PDFs com a IA do assistente: páginas de caderno (Notas e Diário) e extratos do banco (Finanças). */
@Injectable({ providedIn: 'root' })
export class ScanService {
  private readonly assistant = inject(AssistantService);
  private readonly store = inject(StateService);
  private readonly toast = inject(ToastService);

  /** null: não dá para ler (o motivo já apareceu num aviso). */
  async readPages(files: File[], kind: 'note' | 'diary'): Promise<Transcription | null> {
    const ready = await this.check(files, { reader: 'lê a página', aiOff: 'Escanear precisa da IA ligada.' });
    return ready ? this.assistant.transcribe(await this.assistant.uploadAll(files.slice(0, MAX_FILES)), kind) : null;
  }

  /** O extrato pode ser lido? Pergunte antes de abrir a janela de espera. */
  canReadStatement(files: File[]): Promise<boolean> {
    return this.check(files, { reader: 'lê o extrato', aiOff: 'Ler o extrato precisa da IA ligada. Sem ela, use Nova entrada.' });
  }
  /** Manda o extrato numa conversa nova, o mesmo caminho do chat: a IA lança cada linha. */
  async readStatement(files: File[]) {
    const attachments = await this.assistant.uploadAll(files.slice(0, MAX_FILES));
    const { data, effects } = await this.assistant.ask({ content: 'Lança esse extrato nas minhas finanças.', attachment_ids: attachments }, () => undefined);
    this.store.celebrate(effects);
    this.store.refresh({ quiet: true }).catch(() => undefined);
    return data;
  }

  private async check(files: File[], { reader, aiOff }: { reader: string; aiOff: string }): Promise<boolean> {
    const problem = !this.store.life().isOn('assistant') ? `Ligue o Assistente em Perfil → Módulos: é a IA dele que ${reader}.`
      : files.some(isTooBig) ? 'Cada PDF ou arquivo pode ter até 4 MB (fotos são reduzidas sozinhas).'
      : (await this.assistant.info().catch(() => null))?.ai_connected ? '' : aiOff;
    if (problem) this.toast.error(problem);
    return files.length > 0 && !problem;
  }
}
