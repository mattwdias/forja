import { Component, computed, input, output } from '@angular/core';
import { mediaUrl } from '../../../../core/base-path';
import { fileIcon, fileSize } from '../../../../core/files';
import { toolText } from '../../../../model/assistant-labels';
import { Icon } from '../../../../ui/icon/icon';
import { Markdown } from '../../../../ui/markdown/markdown';
import { ChatAvatar } from '../chat-avatar';
import { type ChatMessage } from '../home-chat.service';
import { WordsIn } from './words-in';

/** Uma mensagem da conversa: a da pessoa, com os anexos, ou a resposta, com o que a IA consultou e as sugestões. */
@Component({
  selector: 'sigo-chat-message',
  imports: [ChatAvatar, Icon, Markdown, WordsIn],
  templateUrl: './chat-message.html',
  host: { class: 'as-row', '[class.me]': 'mine()' },
})
export class ChatMessageView {
  readonly message = input.required<ChatMessage>();
  readonly suggested = output<string>();

  protected readonly mine = computed(() => this.message().role === 'user');
  protected readonly attachments = computed(() => (this.message().attachments ?? []).map(file => ({
    ...file, url: mediaUrl(file.url), icon: fileIcon(file.mime), sizeText: fileSize(file.size || 0),
    look: /^image\/(?!svg)/.test(file.mime) ? 'photo' : file.mime.startsWith('audio/') ? 'audio' : 'file',
  })));
  protected readonly toolsUsed = computed(() => [...new Set((this.message().tools ?? []).map(toolText))].join(' · '));
}
