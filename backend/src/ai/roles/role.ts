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
