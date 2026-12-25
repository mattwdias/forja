import { Component, ElementRef, inject, input, linkedSignal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { PersonaSource } from '../../../model/assistant.types';
import { PersonaService } from '../../../service/persona.service';
import { ToastService } from '../../../service/toast.service';
import { Field } from '../../../ui/field/field';
import { ModalHead } from '../../../ui/modal/modal-parts';
import { ModalService } from '../../../ui/modal/modal.service';
import { KnowledgePicker } from '../knowledge-picker/knowledge-picker';

/** Uma persona nova (do zero ou de um modelo) ou, com `id`, uma já salva. */
export interface PersonaDraft { id?: string; name: string; icon: string; prompt: string; template?: string; sources: PersonaSource[] }

/** Quem a persona é, como responde e o que ela sabe. */
@Component({ selector: 'sigo-persona-editor', imports: [Field, FormsModule, KnowledgePicker, ModalHead], templateUrl: './persona-editor.html' })
export class PersonaEditor {
  readonly draft = input.required<PersonaDraft>();
  protected readonly modal = inject(ModalService);
  private readonly personas = inject(PersonaService);
  private readonly toast = inject(ToastService);
  private readonly nameField = viewChild.required<ElementRef<HTMLInputElement>>('nameField');
  protected readonly name = linkedSignal(() => this.draft().name);
  protected readonly icon = linkedSignal(() => this.draft().icon);
  protected readonly prompt = linkedSignal(() => this.draft().prompt);
  protected readonly sources = linkedSignal(() => this.draft().sources);

  protected async save(): Promise<void> {
    const { id, template = null } = this.draft(), name = this.name().trim();
    if (!name) { this.toast.show({ text: 'Dê um nome à persona.', bad: true }); return this.nameField().nativeElement.focus(); }
    try {
      await this.personas.save({ name, icon: this.icon().trim(), prompt: this.prompt(), sources: this.sources(), ...(id ? {} : { template }) }, id);
      this.modal.close();
      this.toast.show(id ? 'Persona salva' : `${name} criada`);
    } catch (error) { this.toast.error(error); }
  }
}
