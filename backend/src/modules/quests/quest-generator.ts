// "Gerar quest": sugere uma quest nova (rascunho, não salva). Com a IA ligada, ela escreve a partir da identidade, das
// metas e das últimas quests da pessoa; sem IA, ou se ela falhar, sorteia uma das prontas (ready-quests.ts).
// Quem escolhe a categoria e a dificuldade é o servidor, não o modelo: a dificuldade sobe quando a pessoa vem
// concluindo e desce quando abandona, em degraus (exposição gradual). Nada de busca na web: a IA usa o que sabe
// e não inventa data, endereço nem link de evento.
import type { Difficulty, QuestCategory, QuestDraft } from '../../../../shared/api.types.ts';
import { aiEnabled, complete } from '../../ai/llm.ts';
import { rowsOf } from '../../db/db.ts';
import type { QuestRow } from '../../db/tables.ts';
import { DIFFICULTIES, LIFE_AREAS, QUEST_CATEGORIES, QUEST_CATEGORY_IDS } from '../../game/catalog.ts';
import { sustainedTexts } from '../../game/identity.ts';
import { today, type User } from '../../game/user.ts';
import { addDays } from '../../lib/dates.ts';
import { isEn, tr } from '../../lib/lang.ts';
import { clamp, isObject, messageOf, plain } from '../../lib/util.ts';
import { READY_QUESTS_EN } from './ready-quests-en.ts';
import { READY_QUESTS, type ReadyQuest } from './ready-quests.ts';

interface Wish { category?: QuestCategory; difficulty?: Difficulty; exclude?: unknown[]; avoid_categories?: unknown[] }
interface Plan { category: QuestCategory; difficulty: Difficulty; history: QuestRow[]; shown: string[]; avoid: Set<string> }

export async function generateQuest(user: User, { category, difficulty, exclude = [], avoid_categories = [] }: Wish): Promise<QuestDraft> {
  const history = rowsOf('quests', user, 'ORDER BY COALESCE(completed_at, created_at) DESC LIMIT 30');
  const shown = exclude.map(String).filter(Boolean).slice(0, 20);
  const plan: Plan = {
    category: category ?? pickCategory(history, avoid_categories), difficulty: difficulty ?? nextDifficulty(history),
    history, shown, avoid: new Set([...history.map(quest => quest.title), ...shown].map(titleKey)),
  };
  if (!aiEnabled) return fromList(user, plan);
  try {
    const idea = parseIdea(await complete([{ role: 'system', content: SYSTEM }, { role: 'user', content: describe(user, plan) }], { max_tokens: 700, temperature: 0.9 }));
    if (plan.avoid.has(titleKey(idea.title))) throw new Error('a IA repetiu uma quest');
    return toDraft(user, { ...idea, category: plan.category, difficulty: plan.difficulty }, 'ai');
  } catch (error) { return { ...fromList(user, plan), ai_error: messageOf(error) }; }
}

/* ---------- o que pedir ---------- */
/** Sem histórico começa fácil; 3 concluídas seguidas sobem um degrau; a última abandonada desce um. Lendária só se pedir. */
function nextDifficulty(history: QuestRow[]): Difficulty {
  const finished = history.filter(quest => quest.status !== 'active').slice(0, 5), lastDone = finished.find(quest => quest.status === 'completed');
  let step = lastDone ? DIFFICULTIES.indexOf(lastDone.difficulty) : 0;
  if (finished[0]?.status === 'abandoned') step--;
  else if (finished.length >= 3 && finished.slice(0, 3).every(quest => quest.status === 'completed')) step++;
  return DIFFICULTIES[clamp(step, 0, DIFFICULTIES.indexOf('hard'))]!;
}
/** Uma diferente das duas últimas quests e dos rascunhos que a pessoa acabou de ver. */
function pickCategory(history: QuestRow[], skip: unknown[]): QuestCategory {
  const recent = [...history.slice(0, 2).map(quest => quest.category), ...skip], left = QUEST_CATEGORY_IDS.filter(category => !recent.includes(category));
  return pickOne(left.length ? left : QUEST_CATEGORY_IDS);
}
const pickOne = <T>(options: T[]): T => options[Math.floor(Math.random() * options.length)]!;
const titleKey = (title: string): string => plain(title).replace(/[^a-z0-9]+/g, ' ').trim();
const cityOf = (user: User): string => String(user.settings.city || '').trim();

type Idea = Pick<ReadyQuest, 'title' | 'detail' | 'steps' | 'days'>;
const toDraft = (user: User, quest: Idea & Pick<ReadyQuest, 'category' | 'difficulty'>, source: QuestDraft['source']): QuestDraft => ({
  title: quest.title, detail: quest.detail, difficulty: quest.difficulty, category: quest.category, repeat: 'once',
  steps: quest.steps.slice(0, 6), due_day: addDays(today(user), clamp(Math.round(quest.days) || 7, 1, 90)), source,
});

/* ---------- sem IA: as quests prontas ---------- */
function fromList(user: User, { category, difficulty, avoid }: Plan): QuestDraft {
  const inCategory = READY_QUESTS.filter(quest => quest.category === category), fresh = inCategory.filter(quest => !avoid.has(titleKey(quest.title)));
  const pool = fresh.length ? fresh : inCategory;
  const distance = (quest: ReadyQuest) => Math.abs(DIFFICULTIES.indexOf(quest.difficulty) - DIFFICULTIES.indexOf(difficulty)), nearest = Math.min(...pool.map(distance));
  const picked = pickOne(pool.filter(quest => distance(quest) === nearest));
  const [title, detail, steps] = isEn() ? READY_QUESTS_EN[READY_QUESTS.indexOf(picked)]! : [picked.title, picked.detail, picked.steps];
  const city = cityOf(user), place = city ? tr('em ', 'in ') + city : tr('na sua cidade', 'in your city');
  const fill = (text: string) => text.replaceAll('{em_cidade}', place);
  return toDraft(user, { ...picked, title, detail: fill(detail), steps: steps.map(fill) }, 'local');
}

/* ---------- com IA ---------- */
const SYSTEM = [
  'Você cria UMA quest da vida real para o Sigo, um app de vida gamificado. Quest é um desafio fora da zona de conforto que faz a pessoa crescer: mais coragem, mais conexão com gente, mais saúde, mais responsabilidade.',
  'Regras:',
  '- Concreta e verificável: dá para dizer se fez ou não. O título começa com um verbo e tem até 60 caracteres.',
  '- Curta: o detail tem 1 ou 2 frases (até 220 caracteres) com o que conta como feito e por que isso faz crescer. De 2 a 4 passos, cada um com até 10 palavras, na ordem em que se faz.',
  '- Não suponha nada da vida da pessoa além do que está aqui: filhos, relacionamento, emprego, chefe, carro, dinheiro.',
  '- Segura, legal e de graça ou barata. Nunca constranger, enganar ou pressionar outra pessoa; o "não" de alguém se respeita.',
  '- Do tamanho da dificuldade pedida: fácil = até 30 minutos e pouco desconforto; normal = uma saída, uma conversa ou um dia de esforço; difícil = coragem de verdade ou várias horas ao longo de dias ou semanas; lendária = um marco grande.',
  '- Conversar com desconhecidos costuma ser bem melhor do que a gente imagina: vale propor.',
  '- Amizade nasce de tempo repetido com as mesmas pessoas (umas 50 horas até virar amizade casual). Para fazer amigos, proponha voltar ao mesmo grupo ou à mesma pessoa várias vezes, não um encontro só.',
  '- Use a identidade e as metas da pessoa para escolher o tema. Não repita nem se pareça com as quests já feitas ou sugeridas.',
  '- Evento: sugira um tipo de evento que costuma existir na cidade (feira, corrida de rua, meetup, sarau, jogo, palestra); achar o evento é o primeiro passo.',
  '- Sem nomes próprios de lugares, trilhas, lojas, empresas, grupos ou sites: diga o tipo ("um parque", "uma trilha perto da cidade", "um grupo de corrida"). Pode citar a cidade da pessoa e, para achar eventos, Sympla, Meetup e Instagram. Não invente data, endereço, preço nem link.',
  'Responda só com um objeto JSON, sem nada antes nem depois:',
  '{"title": "...", "detail": "1 ou 2 frases", "steps": ["...", "..."], "days": prazo em dias, de 1 a 30}',
].join('\n');

const DIFFICULTY_NAMES: Record<Difficulty, string> = { easy: 'fácil', normal: 'normal', hard: 'difícil', legendary: 'lendária' };
const STATUS_NAMES: Record<QuestRow['status'], string> = { active: 'ativa', completed: 'concluída', abandoned: 'abandonada' };

function describe(user: User, { category, difficulty, history, shown }: Plan): string {
  const { who_i_am, i_sustain, i_reject } = user.settings.identity, list = (items: string[]) => (items ?? []).filter(Boolean).join('; ');
  const goals = rowsOf('goals', user, "AND status='active' ORDER BY created_at DESC LIMIT 8"), [name, about] = QUEST_CATEGORIES[category];
  return [
    `Categoria: ${name} (${about})`,
    `Dificuldade: ${DIFFICULTY_NAMES[difficulty]}`,
    `Cidade: ${cityOf(user) || 'não informada'}`,
    who_i_am && `Quem a pessoa quer ser: ${who_i_am}`,
    list(sustainedTexts(i_sustain)) && `O que ela sustenta: ${list(sustainedTexts(i_sustain))}`,
    list(i_reject) && `O que ela rejeita: ${list(i_reject)}`,
    goals.length && `Metas ativas: ${goals.map(goal => `${goal.title} (${LIFE_AREAS[goal.area]})`).join('; ')}`,
    history.length && `Quests da pessoa (não repetir): ${history.slice(0, 20).map(quest => `${quest.title} (${STATUS_NAMES[quest.status]})`).join('; ')}`,
    shown.length && `Já sugeridas agora (não repetir): ${shown.join('; ')}`,
    isEn() && 'IMPORTANT: the person uses the app in American English. Write title, detail and steps in natural American English. For finding events, mention Eventbrite, Meetup and Instagram (not Sympla).',
  ].filter(Boolean).join('\n');
}

/** O JSON da resposta, mesmo com cerca de código ou texto em volta. */
function parseIdea(answer: string): Idea {
  const text = answer.replace(/```(json)?/gi, ''), start = text.indexOf('{'), end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('a IA não devolveu JSON');
  const idea = JSON.parse(text.slice(start, end + 1)) as { title?: unknown; detail?: unknown; steps?: unknown; days?: unknown };
  const title = String(idea.title || '').trim().replace(/\.$/, '');
  const steps = (Array.isArray(idea.steps) ? idea.steps : []).map(step => String((isObject(step) ? step.title : step) || '').trim()).filter(Boolean);
  if (title.length < 4 || !steps.length) throw new Error('a IA devolveu uma quest incompleta');
  return { title: cut(title, 90), detail: cut(String(idea.detail || '').trim(), 400), steps: steps.slice(0, 5).map(step => cut(step, 110)), days: clamp(Math.round(Number(idea.days)) || 7, 1, 60) };
}
/** Corta no fim de uma palavra, se der. */
function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const space = text.lastIndexOf(' ', max - 1);
  return text.slice(0, space > max / 2 ? space : max - 1).replace(/[\s,;:.—–-]+$/, '') + '…';
}
