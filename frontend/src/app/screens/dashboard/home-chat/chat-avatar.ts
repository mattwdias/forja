import { Component, inject } from '@angular/core';
import { Icon } from '../../../ui/icon/icon';
import { HomeChatService } from './home-chat.service';

/** Com quem é a conversa: o ícone da persona ou a faísca do Sigo. */
@Component({
  selector: 'sigo-chat-avatar',
  imports: [Icon],
  host: { class: 'as-av' },
  template: `@if (chat.persona()?.icon; as icon) { <span>{{ icon }}</span> } @else { <sigo-icon name="sparkle" [size]="15" /> }`,
})
export class ChatAvatar { protected readonly chat = inject(HomeChatService); }
