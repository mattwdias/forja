import { Injectable, type InputSignalWithTransform, type Type, signal } from '@angular/core';
import { type ConfirmQuestion, ConfirmDialog } from './confirm-dialog';

/** Entradas de um componente com input(): { nome: valor }. */
export type InputsOf<T> = { [K in keyof T as T[K] extends InputSignalWithTransform<any, any> ? K : never]?: T[K] extends InputSignalWithTransform<any, infer V> ? V : never };
export interface ModalOptions<T> {
  inputs?: InputsOf<T>;
  /** janela larga */
  wide?: boolean;
  /** clicar fora não fecha */
  sticky?: boolean;
}
interface OpenModal { id: number; component: Type<unknown>; inputs: Record<string, unknown>; wide: boolean; sticky: boolean }

/** Uma janela por vez: abrir outra troca a que está na tela. */
@Injectable({ providedIn: 'root' })
export class ModalService {
  private nextId = 0;
  private readonly openModal = signal<OpenModal | null>(null);
  readonly current = this.openModal.asReadonly();

  /** Devolve como fechar só esta janela: não faz nada se a pessoa já fechou ou abriu outra. Responde se ela ainda estava aberta. */
  open<T>(component: Type<T>, { inputs = {}, wide = false, sticky = false }: ModalOptions<T> = {}): () => boolean {
    const id = this.nextId++;
    this.openModal.set({ id, component, inputs, wide, sticky });
    return () => {
      const open = this.openModal()?.id === id;
      if (open) this.close();
      return open;
    };
  }
  close(): void { this.openModal.set(null); }

  /** Fecha quando a gravação der certo; se a API recusar, a janela fica com o que a pessoa escreveu. */
  async closeAfter(write: Promise<unknown>): Promise<boolean> {
    const saved = (await write) != null;
    if (saved) this.close();
    return saved;
  }

  /** Pergunta antes de fazer algo sem volta. Fechar a janela conta como "não". */
  confirm(question: ConfirmQuestion): Promise<boolean> {
    return new Promise(answer => this.open(ConfirmDialog, { inputs: { question, answer } }));
  }
}
