// "Gerar quest": sugere uma quest nova (rascunho, não salva). Com a IA ligada, ela escreve a partir da identidade,
// das metas e das últimas quests da pessoa; sem IA, ou se ela falhar, sorteia uma das quests prontas (quests-prontas.js).
// Quem escolhe a categoria e a dificuldade é o servidor, não o modelo: a dificuldade sobe quando a pessoa vem
// concluindo e desce quando abandona, em degraus (exposição gradual). Nada de busca na web: a IA usa o que sabe
// e não inventa data, endereço nem link de evento.
const { db } = require('../db');
const E = require('../engine');
const { addDays } = require('../util');
const PRONTAS = require('../quests-prontas');
const PRONTAS_EN = require('../quests-prontas-en');
const { isEn, L } = require('../lang');
const ai = require('./brain-ai');

const ORDER = ['easy', 'normal', 'hard', 'legendary'];
const LABEL = { easy: 'fácil', normal: 'normal', hard: 'difícil', legendary: 'lendária' };
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const cut = (s, n) => s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1) > n / 2 ? s.lastIndexOf(' ', n - 1) : n - 1).replace(/[\s,;:.—–-]+$/, '') + '…';

const history = u => db.prepare('SELECT title, category, difficulty, status FROM quests WHERE user_id=? ORDER BY COALESCE(completed_at, created_at) DESC LIMIT 30').all(u.id);

// sem histórico começa fácil; 3 concluídas seguidas sobem um degrau; se a última foi abandonada, desce um. Lendária só se pedir.
function level(rows) {
  const fin = rows.filter(q => q.status !== 'active').slice(0, 5);
  if (!fin.length) return 'easy';
  const last = fin.find(q => q.status === 'completed');
  let i = last ? ORDER.indexOf(last.difficulty) : 0;
  if (fin[0].status === 'abandoned') i--;
  else if (fin.length >= 3 && fin.slice(0, 3).every(q => q.status === 'completed')) i++;
  return ORDER[Math.max(0, Math.min(2, i))];
}
// a pedida, ou uma diferente das duas últimas quests e dos rascunhos que a pessoa acabou de ver
function category(rows, want, skip = []) {
  if (E.QUEST_CATEGORIES[want]) return want;
  const recent = [...rows.slice(0, 2).map(q => q.category), ...skip], all = Object.keys(E.QUEST_CATEGORIES), left = all.filter(c => !recent.includes(c));
  return pickOne(left.length ? left : all);
}

const city = u => String(u.settings.city || '').trim();
const draft = (u, q, source) => ({
  title: q.title, detail: q.detail || '', difficulty: q.difficulty, category: q.category, repeat: 'once',
  steps: q.steps.slice(0, 6), due_day: addDays(E.today(u), Math.max(1, Math.min(90, Math.round(q.days) || 7))), source,
});

/* ---------- sem IA: as quests prontas ---------- */
function fromList(u, { cat, diff, avoid }) {
  let pool = PRONTAS.filter(q => q.category === cat);
  const fresh = pool.filter(q => !avoid.has(norm(q.title))); if (fresh.length) pool = fresh;
  const dist = q => Math.abs(ORDER.indexOf(q.difficulty) - ORDER.indexOf(diff)), best = Math.min(...pool.map(dist));
  let q = pickOne(pool.filter(x => dist(x) === best));
  if (isEn()) { const [title, detail, steps] = PRONTAS_EN[PRONTAS.indexOf(q)]; q = { ...q, title, detail, steps }; }
  const place = city(u) ? L('em ', 'in ') + city(u) : L('na sua cidade', 'in your city'), fill = s => s.replace(/\{em_cidade\}/g, place);
  return draft(u, { ...q, detail: fill(q.detail), steps: q.steps.map(fill) }, 'local');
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

function prompt(u, { cat, diff, rows, shown }) {
  const id = u.settings.identity || {}, list = v => (Array.isArray(v) ? v : []).filter(Boolean).join('; ');
  const goals = db.prepare("SELECT title, area FROM goals WHERE user_id=? AND status='active' ORDER BY created_at DESC LIMIT 8").all(u.id);
  const st = { active: 'ativa', completed: 'concluída', abandoned: 'abandonada' };
  return [
    `Categoria: ${E.QUEST_CATEGORIES[cat][0]} (${E.QUEST_CATEGORIES[cat][1]})`,
    `Dificuldade: ${LABEL[diff]}`,
    `Cidade: ${city(u) || 'não informada'}`,
    id.who_i_am ? `Quem a pessoa quer ser: ${id.who_i_am}` : '',
    list(id.i_sustain) ? `O que ela sustenta: ${list(id.i_sustain)}` : '',
    list(id.i_reject) ? `O que ela rejeita: ${list(id.i_reject)}` : '',
    goals.length ? `Metas ativas: ${goals.map(g => `${g.title} (${E.LIFE_AREAS[g.area] || g.area})`).join('; ')}` : '',
    rows.length ? `Quests da pessoa (não repetir): ${rows.slice(0, 20).map(q => `${q.title} (${st[q.status] || q.status})`).join('; ')}` : '',
    shown.length ? `Já sugeridas agora (não repetir): ${shown.join('; ')}` : '',
    isEn() ? 'IMPORTANT: the person uses the app in American English. Write title, detail and steps in natural American English. For finding events, mention Eventbrite, Meetup and Instagram (not Sympla).' : '',
  ].filter(Boolean).join('\n');
}

// o JSON da resposta, mesmo com cerca de código ou texto em volta
function parse(text) {
  const s = String(text || '').replace(/```(json)?/gi, ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('a IA não devolveu JSON');
  const j = JSON.parse(s.slice(a, b + 1));
  const title = String(j.title || '').trim().replace(/\.$/, ''), steps = (Array.isArray(j.steps) ? j.steps : []).map(x => String(typeof x === 'string' ? x : x?.title || '').trim()).filter(Boolean);
  if (title.length < 4 || !steps.length) throw new Error('a IA devolveu uma quest incompleta');
  return { title: cut(title, 90), detail: cut(String(j.detail || '').trim(), 400), steps: steps.slice(0, 5).map(s => cut(s, 110)), days: Math.max(1, Math.min(60, Math.round(+j.days) || 7)) };
}

async function generate(u, { category: want, difficulty, exclude = [], avoid_categories: skip = [] } = {}) {
  const rows = history(u), cat = category(rows, want, Array.isArray(skip) ? skip : []), diff = ORDER.includes(difficulty) ? difficulty : level(rows);
  const shown = (Array.isArray(exclude) ? exclude : []).map(String).filter(Boolean).slice(0, 20);
  const avoid = new Set([...rows.map(q => q.title), ...shown].map(norm));
  if (ai.name === 'ai') {
    try {
      const q = parse(await ai.complete([{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt(u, { cat, diff, rows, shown }) }], { max_tokens: 700, temperature: 0.9 }));
      if (!avoid.has(norm(q.title))) return draft(u, { ...q, category: cat, difficulty: diff }, 'ai');
      return { ...fromList(u, { cat, diff, avoid }), ai_error: 'a IA repetiu uma quest' };
    } catch (e) { return { ...fromList(u, { cat, diff, avoid }), ai_error: e.message }; }
  }
  return fromList(u, { cat, diff, avoid });
}

module.exports = { generate, level };
