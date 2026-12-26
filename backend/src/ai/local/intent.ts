// O vocabulário do cérebro local: uma língua é uma lista de intenções, cada uma com a frase que a dispara e a resposta.
import type { CreatedItem } from '../../../../shared/api.types.ts';
import type { User } from '../../game/user.ts';
import type { ToolArgs, ToolName, ToolResult } from '../tools.ts';

/** Por que a IA, que está ligada, não respondeu: acabou o crédito, ou outra falha. */
export type Outage = 'credit' | 'failure';
export interface Talk {
  user: User;
  /** vazio = o servidor não tem IA */
  outage?: Outage;
  /** a resposta vai ser ouvida: curta e sem listas */
  voice: boolean;
  /** o que a pessoa disse */
  said: string;
  /** o mesmo, sem acentos, maiúsculas nem pontuação no fim (é o que as intenções comparam) */
  heard: string;
  use: <N extends ToolName>(name: N, ...args: Record<never, never> extends ToolArgs<N> ? [args?: ToolArgs<N>] : [args: ToolArgs<N>]) => ToolResult<N>;
}
export interface LocalAnswer { text: string; suggestions?: string[]; created?: CreatedItem[]; links?: { type: string; id: string; title: string }[] }
export interface Intent {
  id: string;
  pattern: RegExp;
  /** só vale com esta tela ligada */
  module?: string;
  /** null = não era bem isso: tenta a próxima intenção */
  answer: (talk: Talk, match: RegExpExecArray) => LocalAnswer | null;
}
export interface Language {
  intents: Intent[];
  silence: string;
  moduleOff: (moduleName: string) => LocalAnswer;
  /** não entendeu: procura o assunto nos dados; se a IA caiu, só avisa (a busca devolveria notas sem relação com a conversa) */
  fallback: (talk: Talk) => LocalAnswer;
  attachmentsSaved: (names: string[]) => string;
}

export const bullets = (lines: string[]): string => lines.map(line => `- ${line}`).join('\n');
export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
export const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);
export const withoutQuestionMark = (text: string): string => text.replace(/\?$/, '').trim();
/** "a, b e c (e mais 2)" */
export const listWith = (and: string, more: (count: number) => string) => (items: string[], max = 5): string => {
  const shown = items.slice(0, max), last = shown.pop() ?? '';
  return `${shown.length ? `${shown.join(', ')} ${and} ` : ''}${last}${items.length > max ? ` (${more(items.length - max)})` : ''}`;
};
