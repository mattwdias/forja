// Cérebro local: entende frases comuns sem nenhuma IA e responde usando as mesmas ferramentas (tools.ts).
// Atende quando não há IA ligada, ou quando ela falha.
import { findModule, isModuleOn } from '../../game/app-modules.ts';
import { isEn } from '../../lib/lang.ts';
import { plain } from '../../lib/util.ts';
import type { Answer, Turn } from '../brain.ts';
import type { UsedTool } from '../roles/role.ts';
import { runTool } from '../tools.ts';
import { english } from './english.ts';
import type { LocalAnswer, Outage, Talk } from './intent.ts';
import { portuguese } from './portuguese.ts';

// muletas no começo da fala ("espera, me lembra de...", "então, como está meu dia?") não mudam o pedido
const FILLER = /^(?:(?:espera|pera[ií]?|ah+|hum+|hmm+|ent[aã]o|olha|ok|okay|ei|tipo|ali[aá]s|por favor)[\s,.!?-]+)+/i;

export function answerLocally({ context, text, attachments }: Turn, outage?: Outage): Answer {
  const language = isEn() ? english : portuguese, files = attachments.map(file => file.name), tools: UsedTool[] = [];
  const answer = (intent: string, { text, suggestions = [], created = [], links = [] }: LocalAnswer): Answer =>
    ({ intent, text: files.length ? `${text}\n\n${language.attachmentsSaved(files)}` : text, brain: 'local', tools, suggestions, created, links });

  const everything = text.trim(), said = everything.replace(FILLER, '') || everything, heard = plain(said).replace(/[’']/g, "'").replace(/[!?.]+$/, '').trim();
  if (!everything && files.length) return { ...answer('attachments', { text: '' }), text: language.attachmentsSaved(files) };
  if (!heard) return answer('silence', { text: language.silence });

  const talk: Talk = { user: context.user, outage, voice: context.source === 'voice', said, heard, use: (name, ...[args = {}]) => {
    const result = runTool(context, name, args as Parameters<typeof runTool<typeof name>>[2]);
    tools.push({ name, args, result });
    return result;
  } };
  let moduleOff: string | undefined;
  for (const { id, pattern, module, answer: reply } of language.intents) {
    const match = pattern.exec(heard);
    if (match && module && !isModuleOn(context.user, module)) moduleOff ??= module;
    else if (match) {
      const found = reply(talk, match);
      if (found) return answer(id, found);
    }
  }
  return moduleOff ? answer('module_off', language.moduleOff(findModule(moduleOff)!.name)) : answer('fallback', language.fallback(talk));
}
