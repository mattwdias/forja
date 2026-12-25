// Um papel da IA: o Sigo (assistente do app) ou uma persona. O cérebro (brain.ts) conduz a conversa igual para os dois.
import type { ToolDefinition } from '../app-tools.ts';
import type { UserMessage } from '../llm.ts';

export interface UsedTool { name: string; args: Record<string, unknown>; result: unknown }
export interface Role {
  name: string;
  intent: 'ai' | 'persona';
  /** As instruções. A parte fixa vem primeiro: servidores com cache de prefixo não a reprocessam. */
  instructions(summary: string): string;
  tools: ToolDefinition[];
  run(name: string, args: Record<string, unknown>): Promise<unknown>;
  /** quantos caracteres da resposta de cada ferramenta vão para o modelo */
  maxResult: number;
  /** como resumir a conversa quando ela fica longa */
  summaryPrompt: string;
  /** Resposta que parece inventada? O que dizer ao modelo para ele corrigir (uma vez por mensagem). */
  recheck(answer: string, used: UsedTool[]): Recheck | null;
}
export interface Recheck { why: string; request: string; /** o modelo relê o próprio rascunho? */ keepDraft: boolean }

export const system = (content: string): UserMessage => ({ role: 'system', content });
export const VOICE_RULE = '- Esta conversa é por voz: responda em 1 a 3 frases curtas, sem Markdown, listas, emojis ou links. Escreva como se fala.';
/** Vale para o que se fala e para o que se digita. */
export const UNDERSTAND_RULES = [
  '- Entenda a intenção, não a letra. A pessoa digita com erro, sem acento e abreviado ("oq", "hj", "qnt"), quase nunca põe vírgula, e o microfone troca palavras. Leia cada mensagem como resposta à última coisa que você disse e fique com a leitura que encaixa. Não corrija nem comente o erro.',
  '- "não" ou "sim" no começo costuma ser a resposta, com a vírgula faltando. Você ofereceu ajuda e veio "não tô de boa": é "não, tô de boa" (recusou, e está bem). Já "não tô bem" ou "não tô nada bem" é tristeza mesmo.',
  '- Palavra que não existe ou não combina com o assunto: troque pela que tem o som ou a escrita parecida e faz sentido ali (ex.: "o Aberoi desse temido da Marvel" = "o herói destemido da Marvel"; "revisar o pulo riquece" = "revisar o pull request"). Leia em voz alta, juntando os pedaços: muitas são termos de trabalho em inglês escritos como soam em português. Nunca repita, crie nem salve a palavra estranha, nem pergunte "é isso?" com ela: use a que você entendeu, e deixe ela aparecer na resposta para a pessoa conferir.',
  '- Só crie ou marque com um palpite quando ele é óbvio: o som bate com a palavra inteira e nenhuma outra caberia. Na dúvida entre duas, ou sem palpite bom, não crie nem marque nada: pergunte só sobre a parte que faltou, com o seu melhor palpite ("Revisar o quê? Entendi pull request, é isso?"). Lembrete ou nota com a palavra errada é pior que uma pergunta.',
];
