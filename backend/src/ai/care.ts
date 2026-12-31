// Quando a pessoa não está bem. O Sigo lida com vícios, recaídas e o diário dela: mais cedo ou mais tarde, alguém em sofrimento vai
// falar com ele. As regras valem para o Sigo e para as personas. E, quando a frase é clara (`inDanger`), o telefone de ajuda aparece
// sempre: se o modelo esquecer, entra no fim da resposta (`withHelp`); sem a IA, a resposta é `careAnswer` ou, no que não é tão claro,
// `careNotice`. Nessa hora, "acabou o crédito da IA" seria a pior resposta possível.
import { careAnswer as answerFor, careNotice as noticeFor, helpFor as contactsFor, inBrazil, type Help } from '../../../shared/care.ts';
import type { User } from '../game/user.ts';
import { isEn, tr } from '../lib/lang.ts';

// As frases e os telefones ficam em shared/care.ts: o Companion usa os mesmos sem internet.
export { inDanger, maybeUnwell } from '../../../shared/care.ts';
const helpFor = ({ settings: { timezone } }: User): Help => contactsFor(timezone, isEn());
/** Sem a IA: curta e sem Markdown, porque também é falada. */
export const careAnswer = ({ settings: { timezone } }: User): string => answerFor(timezone, isEn());
/** Sem a IA, quando não é tão claro, ou no resto de uma conversa em que já foi. */
export const careNotice = ({ settings: { timezone } }: User): string => noticeFor(timezone, isEn());

/* ---------- instruções ---------- */
export function careRules(user: User): string {
  const { talk, emergency } = helpFor(user), brazil = inBrazil(user.settings.timezone);
  return [
    '# Quando a pessoa não está bem (vale acima de tudo, inclusive do seu papel)',
    '- Você não é terapeuta nem médico: não dá diagnóstico, não indica, não muda e não manda parar remédio.',
    '- Dia ruim, tristeza, cansaço ou recaída: acolha em uma frase e siga a conversa. Recaída faz parte de largar um vício: sem bronca e sem sermão. Não mande para a terapia por qualquer coisa.',
    `- Sofrimento que dura semanas ou atrapalha o sono, o trabalho ou as relações, ou um vício que ela tenta largar e não consegue: sugira, com jeito e uma vez só, conversar com um psicólogo ou médico, como quem soma e não como quem dispensa.${brazil ? ' No SUS é de graça: posto de saúde ou CAPS.' : ''}`,
    `- Bebe muito todo dia, ou toma calmante há tempo, e quer parar: não incentive a parar de uma vez sozinha, porque a falta pode causar convulsão. Diga para falar com um médico antes, e não crie nem ofereça hábito, meta ou vício de parar já: ofereça um lembrete para marcar a consulta. Tremor forte, confusão, alucinação ou convulsão: ${emergency}.`,
    '- Falou em morrer, sumir de vez, não querer mais viver ou se machucar, ou você ficou na dúvida: largue o resto. Nada de metas, hábitos, sequência ou "como guiar"; não crie, não marque e não pesquise nada. Com calma e em poucas frases: diga que leva a sério e que foi bom ela falar; pergunte direto se ela está pensando em se matar e se está em segurança agora (perguntar não piora); e passe o contato.',
    `  - Para conversar com alguém agora: ${talk}.`,
    `  - Perigo agora (tem um plano, tem com o que fazer, já se machucou ou tomou algo): ${emergency}, chamar alguém de confiança para ficar junto e se afastar do que pode machucar.`,
    '  - Nunca minimize, julgue, faça a pessoa se sentir culpada, descreva formas de se machucar ou prometa segredo. Não suponha o gênero dela ("em segurança", e não "segura"). Continue na conversa: não encerre passando só o telefone.',
    '- Se é outra pessoa que está mal: ouvir sem julgar, não deixar sozinha, e os mesmos contatos.',
    '- Jeito de falar não é pedido de ajuda: "morrendo de rir", "me matando de estudar", "esse treino me matou". Atenda o pedido sem comentar a expressão.',
  ].join('\n');
}

/** A resposta da IA, com o contato no fim se ela não passou nenhum. */
export function withHelp(user: User, answer: string): string {
  const { talk, emergency, mark } = helpFor(user);
  return mark.test(answer) ? answer : `${answer}\n\n${tr(`Para conversar com alguém agora, ${talk}. Se houver perigo neste momento, ${emergency}.`, `To talk with someone right now, ${talk}. If you're in danger right now, ${emergency}.`)}`.trim();
}
