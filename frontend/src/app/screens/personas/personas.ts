import { Component, ViewEncapsulation, inject, resource } from '@angular/core';
import { plural, thousands } from '../../core/format';
import type { PersonaDto, PersonaKnowledge, PersonaTemplate } from '../../model/assistant.types';
import { ConnectionService } from '../../service/connection.service';
import { NavigationService } from '../../service/navigation.service';
import { PersonaService } from '../../service/persona.service';
import { StateService } from '../../service/state.service';
import { ToastService } from '../../service/toast.service';
import { Empty } from '../../ui/empty/empty';
import { Icon } from '../../ui/icon/icon';
import { ModalService } from '../../ui/modal/modal.service';
import { PageHead } from '../../ui/page-head/page-head';
import { HomeChatService } from '../dashboard/home-chat/home-chat.service';
import { type PersonaDraft, PersonaEditor } from './persona-editor/persona-editor';

const SUGGESTIONS_SHOWN = 4;

/** Assistentes com um papel próprio (professor, personal, engenheiro…) e notas ligadas como base de conhecimento. */
@Component({
  selector: 'sigo-personas',
  imports: [Empty, Icon, PageHead],
  templateUrl: './personas.html',
  styleUrl: './personas.scss',
  encapsulation: ViewEncapsulation.None,
})
export class Personas {
  protected readonly personas = inject(PersonaService);
  protected readonly chat = inject(HomeChatService);
  private readonly modal = inject(ModalService);
  private readonly navigation = inject(NavigationService);
  private readonly toast = inject(ToastService);
  protected readonly life = inject(StateService).life;
  protected readonly templates = resource({ loader: () => this.personas.templates() });

  constructor() {
    const connection = inject(ConnectionService);
    this.load();
    connection.whenBack(() => this.load());
    connection.reloadWhenBack(this.templates);
  }
  private load(): void { if (this.life().isOn('assistant')) this.personas.load().catch(error => this.toast.error(error)); }

  protected describe({ notes, tokens, mode, private_skipped }: PersonaKnowledge): string {
    if (!notes) return 'Sem notas ligadas';
    const hidden = private_skipped ? ` · ${private_skipped} ${plural(private_skipped, 'privada', 'privadas')} de fora` : '';
    return `${notes} ${plural(notes, 'nota', 'notas')} · ~${thousands(tokens)} tokens · ${mode === 'inline' ? 'vão inteiras para a IA' : 'a IA busca nelas'}${hidden}`;
  }
  protected suggestion({ suggested_sources: sources }: PersonaTemplate): string {
    const names = sources.slice(0, SUGGESTIONS_SHOWN).map(source => source.label).join(', ');
    return `Sugere ${sources.length} ${plural(sources.length, 'nota sua', 'notas suas')}: ${names}${sources.length > SUGGESTIONS_SHOWN ? '…' : ''}`;
  }

  /** Abre o chat do Início numa conversa nova. null: o Sigo. */
  protected async talk(persona: string | null): Promise<void> { this.chat.talkTo(persona); await this.navigation.go('dashboard'); }

  protected edit(draft: PersonaDraft): void { this.modal.open(PersonaEditor, { inputs: { draft }, wide: true, sticky: true }); }
  protected async editSaved({ id }: PersonaDto): Promise<void> {
    try { const { name, icon, prompt = '', sources } = await this.personas.get(id); this.edit({ id, name, icon, prompt, sources }); }
    catch (error) { this.toast.error(error); }
  }
  protected useTemplate({ name, icon, prompt, key, suggested_sources }: PersonaTemplate): void { this.edit({ name, icon, prompt, template: key, sources: suggested_sources }); }
  protected async remove(persona: PersonaDto): Promise<void> {
    const text = `"${persona.name}" some. As notas não mudam, e as conversas com ela ficam no histórico, só para leitura.`;
    if (!(await this.modal.confirm({ title: 'Apagar persona?', text, ok: 'Apagar' }))) return;
    try { await this.personas.remove(persona.id); this.toast.show('Persona apagada'); } catch (error) { this.toast.error(error); }
  }
}
