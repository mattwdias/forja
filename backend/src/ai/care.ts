// Quando a pessoa não está bem. O Sigo lida com vícios, recaídas e o diário dela: mais cedo ou mais tarde, alguém em sofrimento vai
// falar com ele. As regras valem para o Sigo e para as personas. E, quando a frase é clara (`inDanger`), o telefone de ajuda aparece
// sempre: se o modelo esquecer, entra no fim da resposta (`withHelp`); sem a IA, a resposta é `careAnswer` ou, no que não é tão claro,
// `careNotice`. Nessa hora, "acabou o crédito da IA" seria a pior resposta possível.
import type { User } from '../game/user.ts';
import { isEn, tr } from '../lib/lang.ts';
import { plain } from '../lib/util.ts';

/* ---------- a quem ligar ---------- */
// O país sai do fuso, e não da língua: brasileiro que usa o app em inglês continua no Brasil.
const BRAZIL = /^America\/(Sao_Paulo|Manaus|Belem|Rio_Branco|Porto_Acre|Noronha|Fortaleza|Recife|Bahia|Maceio|Araguaina|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Santarem|Eirunepe)$|^Brazil\//;
const USA = /^America\/(New_York|Chicago|Denver|Phoenix|Los_Angeles|Anchorage|Detroit|Boise|Juneau|Sitka|Nome|Adak|Menominee|Metlakatla|Yakutat|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)$|^Pacific\/Honolulu$|^US\//;

interface Help { /** conversar com alguém agora */ talk: string; /** perigo neste momento */ emergency: string; /** o que mostra que a resposta já indicou ajuda */ mark: RegExp }
function helpFor({ settings: { timezone } }: User): Help {
  const noCountry = !timezone.includes('/');
  if (BRAZIL.test(timezone) || (noCountry && !isEn())) return { talk: tr('ligue 188 (CVV), de graça e a qualquer hora', 'call 188 (CVV, in Portuguese), free and at any hour'), emergency: tr('ligue 192 (SAMU)', 'call 192 (SAMU)'), mark: /\b188\b/ };
  if (USA.test(timezone) || noCountry) return { talk: tr('ligue ou mande mensagem para 988, de graça e a qualquer hora', 'call or text 988, free and at any hour'), emergency: tr('ligue 911', 'call 911'), mark: /\b988\b/ };
  return { talk: tr('procure a linha de apoio do seu país em findahelpline.com', 'find a helpline in your country at findahelpline.com'), emergency: tr('ligue para a emergência do seu país', 'call your local emergency number'), mark: /findahelpline/i };
}

/* ---------- instruções ---------- */
export function careRules(user: User): string {
  const { talk, emergency } = helpFor(user), brazil = BRAZIL.test(user.settings.timezone);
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

/* ---------- a rede de segurança ---------- */
// Só frases claras, ditas pela própria pessoa, nas duas línguas. O que é ambíguo ("queria sumir") fica com o modelo, que lê a conversa.
const END = String.raw`(?= *(?:$|[.,;:!?\n]|nao\b|e\b|porque\b|pq\b|and\b|because\b))`;
const WANTS = String.raw`(?<!\b(?:nao|nunca) )\b(?:quero|queria|vou|vontade de|pens\w+ em|ideias? de|tentei|tentar|tentando|planej\w+) (?:\w+ )?`;
const WANTS_EN = String.raw`(?<!\b(?:don'?t|not|never) )\b(?:want(?:ed)? to|wanna|going to|gonna|(?:thinking|thoughts?|thought) (?:about|of)|tried to|planning to|feel like) (?:just )?`;
const DANGER = [
  WANTS + String.raw`(?:me matar|me suicidar|cometer suicidio|tirar (?:a )?minha (?:propria )?vida|acabar com (?:a )?minha vida|me enforcar|me machucar|me ferir|me jogar (?:da (?:ponte|janela|sacada|varanda)|do (?:predio|viaduto)|na frente))\b(?! de (?!uma vez))`,
  String.raw`(?<!\bnao )\b(?:quero|queria|vontade de|preferia) (?:\w+ )?morrer\b(?! (?:de (?!uma vez)|velh))`,
  String.raw`\b(?:queria|preferia) (?:estar mort[oa]|nao existir|nao ter nascido)\b`,
  String.raw`\bnao (?:quero|queria|aguento|consigo|tenho vontade de) (?:mais )?(?:viver|existir|estar viv[oa])(?: mais)?` + END,
  String.raw`\b(?:pens\w+|ideias?|vontade) (?:em|de|no|sobre) (?:o )?suicidio\b|\b(?:pensamentos?|ideias?) suicidas?\b`,
  String.raw`\btomei (?:um monte de|muitos|todos os|varios|uma cartela (?:inteira )?de) (?:meus )?(?:remedios?|comprimidos?|calmantes?)\b`,
  WANTS_EN + String.raw`(?:kill(?:ing)?|hurt(?:ing)?|harm(?:ing)?) myself\b(?! (?:at|over|with|laughing|training|working|trying))`,
  WANTS_EN + String.raw`(?:end(?:ing)?|tak(?:e|ing)) my (?:own )?life\b`,
  String.raw`(?<!\b(?:don'?t|not) )\b(?:want(?:ed)? to|wanna) (?:just )?die\b(?! (?:of|from|laughing|old))|\bwish i (?:was|were) dead\b|\bbetter off dead\b`,
  String.raw`\b(?:don'?t|do not) (?:want to|wanna) (?:live|be alive|exist)(?: any ?more)?` + END,
  String.raw`\b(?:i'?m|i am|feel|feeling) suicidal\b|\bsuicidal thoughts\b|\b(?:thinking|thoughts?) (?:about|of) suicide\b`,
  String.raw`\bi (?:just )?(?:overdosed|took (?:all|too many|a bunch of|a whole bottle of) (?:of )?(?:my |the )?(?:pills|meds))\b`,
].map(pattern => new RegExp(pattern));

// Pode ser sofrimento, ou alguém falando de outra pessoa. Só conta sem a IA, que é quem saberia ler a conversa.
const MAYBE = [
  String.raw`\b(?:quero|queria|vontade de) (?:so )?(?:sumir|desaparecer)\b(?! (?:com|d[aeo]s?|uns|por)\b)|\bnada (?:mais )?faz sentido\b|\bnao aguento mais` + END,
  String.raw`\b(?:sou um peso|perdi a esperanca|sem esperanca|sem saida|estou desesperad[oa]|to desesperad[oa]|crise de panico|depressao|deprimid[oa]|me cort(?:ar|o|ei) (?:de proposito|para aliviar))\b|\bnao (?:to|estou|tou) (?:nada )?bem\b`,
  String.raw`\bse (?:matar|matou|suicidar|suicidou|machucar de proposito)\b|\b(?:quer|queria|disse que vai) morrer\b(?! de (?!uma vez))|\bsuicidio\b`,
  String.raw`\b(?:want to|wanna) disappear\b|\bi can'?t (?:take (?:it|this)|go on) any ?more\b|\bnothing makes sense\b|\b(?:hopeless|depressed|panic attack)\b|\b(?:i'?m|i am) not (?:ok|okay|doing well)\b`,
  String.raw`\b(?:kill|hurt|harm) (?:himself|herself|themselves|themself)\b|\bsuicide\b(?! squad)`,
].map(pattern => new RegExp(pattern));

const heardIn = (patterns: RegExp[], text: string): boolean => {
  const heard = plain(text).replace(/[’‘]/g, "'").replace(/ +/g, ' ');
  return patterns.some(pattern => pattern.test(heard));
};
/** A pessoa disse, com clareza, que quer morrer ou se machucar. */
export const inDanger = (text: string): boolean => heardIn(DANGER, text);
/** Pode ser que ela, ou alguém de quem ela fala, não esteja bem. */
export const maybeUnwell = (text: string): boolean => heardIn(MAYBE, text);
/** A resposta da IA, com o contato no fim se ela não passou nenhum. */
export function withHelp(user: User, answer: string): string {
  const { talk, emergency, mark } = helpFor(user);
  return mark.test(answer) ? answer : `${answer}\n\n${tr(`Para conversar com alguém agora, ${talk}. Se houver perigo neste momento, ${emergency}.`, `To talk with someone right now, ${talk}. If you're in danger right now, ${emergency}.`)}`.trim();
}
/** Sem a IA: curta e sem Markdown, porque também é falada. */
export function careAnswer(user: User): string {
  const { talk, emergency } = helpFor(user);
  return tr(
    `Sinto muito que esteja tão difícil, e foi bom você falar. Você está em segurança agora? Se houver perigo neste momento, ${emergency} e chame alguém de confiança para ficar com você. Para conversar com uma pessoa agora, ${talk}.`,
    `I'm so sorry it's this hard, and I'm glad you said it. Are you safe right now? If you're in danger, ${emergency} and ask someone you trust to stay with you. To talk with a person right now, ${talk}.`,
  );
}
/** Sem a IA, quando não é tão claro, ou no resto de uma conversa em que já foi: diz a verdade e aponta para uma pessoa. */
export function careNotice(user: User): string {
  const { talk, emergency } = helpFor(user);
  return tr(
    `Li o que você escreveu e levo a sério. Só que estou sem a minha IA agora, e assim não consigo conversar direito sobre isso. Se você, ou quem você conhece, não está bem, vale falar com uma pessoa: ${talk}. Se houver perigo neste momento, ${emergency}.`,
    `I read what you wrote and I take it seriously. But I don't have my AI right now, so I can't really talk this through with you. If you, or someone you know, isn't doing well, please talk to a person: ${talk}. If there's danger right now, ${emergency}.`,
  );
}
