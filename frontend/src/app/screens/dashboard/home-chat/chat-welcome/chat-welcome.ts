import { Component, computed, inject, output } from '@angular/core';
// import { RouterLink } from '@angular/router';
import { PERSONA_STARTERS } from '../../../../model/assistant-labels';
import { PersonaService } from '../../../../service/persona.service';
import { StateService } from '../../../../service/state.service';
// import { Icon } from '../../../../ui/icon/icon';
import { HomeChatService } from '../home-chat.service';

/** Conversa vazia: com quem falar e por onde começar. */
@Component({ selector: 'sigo-chat-welcome', /* imports: [Icon, RouterLink], */ templateUrl: './chat-welcome.html', host: { class: 'as-empty' } })
export class ChatWelcome {
  readonly suggested = output<string>();
  readonly personaChosen = output();
  protected readonly chat = inject(HomeChatService);
  protected readonly personas = inject(PersonaService).list;
  protected readonly life = inject(StateService).life;

  protected readonly persona = computed(() => this.personas().find(({ id }) => id === this.chat.persona()?.id));
  protected readonly personaIntro = computed(() => {
    const notes = this.persona()?.knowledge.notes ?? 0;
    const base = notes ? `Responde com base em ${notes} ${notes === 1 ? 'nota sua' : 'notas suas'}.` : 'Sem notas ligadas: responde só com o prompt dela.';
    return `${base} Não mexe nos dados do app: para isso, fale com o Sigo.`;
  });
  protected readonly starters = computed(() => {
    const persona = this.persona();
    if (persona) return PERSONA_STARTERS[persona.template ?? ''] ?? [];
    return ['Me guia no dia', 'Por onde eu começo?', 'Como está meu dia?', 'O que falta no checklist?', 'Me lembra de beber água daqui a 30 minutos', 'Próximas ações', 'Minhas metas',
      this.life().isOn('notes') ? 'O que eu escrevi sobre carreira?' : 'Minha rotina de amanhã', 'Ajuda'];
  });

  protected choose(id: string | null): void { this.chat.choosePersona(id); this.personaChosen.emit(); }
}
