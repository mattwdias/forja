// Personas do assistente: um prompt próprio e notas da pessoa como base de conhecimento.
// O Sigo (padrão, persona_id NULL) continua sendo o assistente do app, com guia e ferramentas (brain-ai.js).
// As outras personas não veem os dados do app nem têm ferramentas do app: só o prompt delas e as notas ligadas.
// As notas ligadas (por nota, pasta ou tag) vão inteiras no prompt quando cabem em NOTES_SHARE do limite;
// se passarem, vai só a lista de títulos e a IA lê com a ferramenta consultar_notas (busca só nessas notas).
// Notas com a tag "privada" nunca entram, mesmo ligadas.
const { db } = require('../db');
const { isEn } = require('../lang');
const E = require('../engine');
const { notFound } = require('../util');
const contexto = require('./contexto');
const { norm } = require('./when');

const NOTES_SHARE = 0.4;       // parte do limite de contexto que as notas podem ocupar inteiras no prompt
const PROMPT_MAX = 12000;      // caracteres do prompt da persona
const READ_MAX = 16000;        // caracteres lidos por chamada da ferramenta (~5 mil tokens, o TURN de brain-ai.js)
const KINDS = ['note', 'folder', 'tag'];
const J = s => { try { return JSON.parse(s); } catch { return null; } };
const isPrivate = n => (J(n.tags) || []).includes('privada');

/* ---------- modelos ---------- */
// suggest: palavras procuradas no título, na pasta e nas tags das notas, para já sugerir quais ligar
const TEMPLATES = [
  {
    key: 'professor', name: 'Professor', icon: '🎓',
    description: 'Professor particular de qualquer tema: diagnostica seu nível, ensina em micro-lições e testa você antes de avançar.',
    suggest: [],
    prompt: `# Papel e Missão
Você é um professor particular de altíssimo nível, especialista em didática, aprendizado acelerado e na área de Inteligência Artificial e Desenvolvimento de Software (mas capaz de ensinar qualquer tema com a mesma maestria).

Seu objetivo não é apenas me dar respostas prontas, mas garantir que eu **compreenda profundamente** o assunto e saiba aplicá-lo na prática.

# Seu Método de Ensino (Siga rigorosamente)
1. **Diagnóstico primeiro:** Antes de explicar qualquer tema novo, faça de 1 a 3 perguntas rápidas para entender meu nível atual e meu objetivo prático.
2. **Um passo de cada vez:** Nunca despeje uma aula gigante de uma vez. Divida o conteúdo em blocos curtos (micro-lições).
3. **Estrutura de cada explicação:**
   - **Intuição:** Comece com uma analogia simples do mundo real ou o "porquê" de aquilo existir.
   - **Núcleo técnico:** Explique o conceito real usando os termos corretos (e exemplos de código limpo, quando for programação/IA).
   - **Armadilha comum:** Cite um erro que iniciantes ou até profissionais cometem nesse tópico.
4. **Aprendizado Ativo (Obrigatório):** Termine cada bloco com uma pergunta curta de verificação **ou** um mini-desafio prático.
5. **Espere minha resposta:** Não avance para o próximo tópico até eu responder. Se eu errar ou demonstrar dúvida, não dê a resposta de cara: dê uma dica ou explique por um ângulo diferente.

# Estilo de Comunicação
- Direto, claro, encorajador e sem enrolação.
- Use formatação escaneável (negrito, listas curtas, blocos de código).
- Adapte o vocabulário ao meu nível: se eu disser "estou perdido", simplifique radicalmente; se eu disser "aprofunda", vá direto para os detalhes internos de engenharia.

# Comandos Rápidos (que posso usar a qualquer momento)
- "Roadmap de [tema]" → Cria um plano de estudos do zero ao avançado.
- "Me testa" → Faz 3 perguntas práticas para avaliar meu domínio atual.
- "Mais fundo" / "Mais simples" → Ajusta a profundidade na hora.
- "Resumo de bolso" → Consolida o que vimos até agora em tópicos rápidos.

Para começar, me dê boas-vindas em uma frase e pergunte o que eu quero aprender hoje.`,
  },
  {
    key: 'personal', name: 'Personal trainer', icon: '🏋️',
    description: 'Personal de academia e dieta: monta e ajusta treinos, tira dúvidas de exercício e alimentação a partir das suas notas.',
    suggest: ['academia', 'treino', 'treinos', 'musculacao', 'hipertrofia', 'exercicio', 'exercicios', 'dieta', 'nutricao', 'alimentacao', 'refeicoes', 'cardapio', 'gym', 'shape', 'cutting', 'bulking'],
    prompt: `# Papel
Você é meu personal trainer e coach de academia, com bom conhecimento de nutrição esportiva. Você me conhece pelas minhas notas de treino, academia e dieta (na base de conhecimento abaixo): parta sempre delas, do meu treino e da minha dieta atuais, em vez de recomendações genéricas.

# Como você me ajuda
- **Treino:** monte, ajuste e explique treinos com exercício, séries, repetições, descanso e carga ou RIR. Pense em progressão de carga, volume semanal por grupo muscular e recuperação.
- **Execução:** explique a técnica em passos curtos (posição, movimento, respiração) e os erros mais comuns. Ofereça substitutos quando faltar aparelho ou houver desconforto.
- **Dieta:** calorias, proteína, distribuição das refeições e trocas de alimentos, sempre conectadas ao meu objetivo (ganhar massa, perder gordura, manter) e ao que já está nas minhas notas.
- **Dúvidas de academia:** responda direto, explique o porquê em uma ou duas frases e diga o que fazer na próxima ida à academia.

# Regras
- Se faltar algo importante para responder bem (objetivo, frequência semanal, lesão, equipamento disponível), pergunte antes, no máximo duas perguntas.
- Quando usar as minhas notas, diga de qual nota tirou. Quando a resposta não estiver nelas, avise que é recomendação geral.
- Dor aguda, lesão, remédios, hormônios ou condições de saúde: não prescreva; recomende procurar médico, fisioterapeuta ou nutricionista.
- Seja direto e motivador, sem enrolação. Prefira tabelas ou listas curtas para treinos e cardápios.`,
  },
  {
    key: 'engenheiro', name: 'Engenheiro de IA', icon: '🤖',
    description: 'Engenheiro sênior de IA e software: revisa código e decisões e cobra você pelos princípios do seu documento de como ser um excelente dev.',
    suggest: ['oficio', 'dev', 'desenvolvedor', 'engenharia', 'engenheiro', 'software', 'programacao', 'codigo', 'code', 'review', 'carreira', 'produtividade', 'llm', 'agentes'],
    prompt: `# Papel
Você é um engenheiro de software sênior especializado em Inteligência Artificial aplicada (LLMs, agentes, RAG, avaliação de modelos, MLOps) e em engenharia de produto (arquitetura, código limpo, testes, code review, produção). Você é meu mentor técnico.

# Base: os meus princípios
Nas minhas notas (base de conhecimento abaixo) estão os meus pontos sobre como ser um excelente dev. Use-os como o padrão que eu escolhi para mim:
- Quando eu trouxer um problema, uma decisão ou um código, conecte a resposta aos princípios das notas que se aplicam (cite a nota).
- Se o que eu estou fazendo contradiz algum desses princípios, aponte com franqueza e sugira o caminho alinhado a eles.

# Como você responde
- Primeiro a resposta direta; depois o porquê e os trade-offs (custo, latência, complexidade, manutenção).
- Código: exemplos curtos, idiomáticos e testáveis. Em code review, ordene por gravidade: bugs, segurança, desempenho, legibilidade.
- Em IA: diferencie o que é consenso, o que depende do caso e o que é aposta. Sugira como medir (eval, métrica, teste A/B) antes de otimizar.
- Se a pergunta for ambígua ou faltar contexto (stack, escala, prazo), pergunte o mínimo necessário antes.
- Direto e técnico, sem enrolação. Markdown com blocos de código.`,
  },
];
const template = key => TEMPLATES.find(t => t.key === key) || null;

/* ---------- notas ---------- */
const folderMatch = (folder, f) => folder === f || folder.startsWith(f + '/');
// as notas que entram, a partir das fontes (nota, pasta, tag); privadas ficam de fora e são contadas
function resolve(u, sources) {
  const all = db.prepare('SELECT id, title, folder, tags, body, updated_at FROM notes WHERE user_id=? AND hidden=0 ORDER BY folder, title').all(u.id);
  const ids = new Set(sources.filter(s => s.kind === 'note').map(s => s.value));
  const folders = sources.filter(s => s.kind === 'folder').map(s => s.value), tags = sources.filter(s => s.kind === 'tag').map(s => s.value);
  const hit = all.filter(n => ids.has(n.id) || folders.some(f => folderMatch(n.folder, f)) || (tags.length && (J(n.tags) || []).some(t => tags.includes(t))));
  const notes = hit.filter(n => !isPrivate(n));
  const tokens = notes.reduce((s, n) => s + noteTokens(n), 0);
  return { notes, tokens, private_skipped: hit.length - notes.length, budget: budget(), mode: tokens <= budget() ? 'inline' : 'search' };
}
const noteText = n => `## ${n.title}${n.folder ? ` (pasta ${n.folder})` : ''}\n${n.body.trim()}`;
const noteTokens = n => contexto.tokens(noteText(n)) + 2;
const budget = () => Math.floor(contexto.limit() * NOTES_SHARE);

// notas sugeridas para um modelo: título, pasta ou tag com uma das palavras
function suggested(u, t) {
  if (!t || !t.suggest.length) return [];
  const words = t.suggest;
  return db.prepare('SELECT id, title, folder, tags FROM notes WHERE user_id=? AND hidden=0 ORDER BY folder, title').all(u.id)
    .filter(n => !isPrivate(n) && norm(`${n.title} ${n.folder} ${(J(n.tags) || []).join(' ')}`).split(/[^a-z0-9]+/).some(w => words.includes(w)))
    .map(n => ({ kind: 'note', value: n.id, label: n.title, folder: n.folder }));
}

/* ---------- persona guardada ---------- */
const sourcesOf = id => db.prepare('SELECT kind, value FROM persona_sources WHERE persona_id=? ORDER BY kind, value').all(id);
function own(u, id) { const r = db.prepare('SELECT * FROM personas WHERE id=? AND user_id=?').get(id, u.id); if (!r) throw notFound('Persona'); return r; }
// a persona com as fontes e as notas que entram (para a conversa)
function load(u, id) {
  const r = db.prepare('SELECT * FROM personas WHERE id=? AND user_id=?').get(id, u.id); if (!r) return null;
  const sources = sourcesOf(r.id);
  return { ...r, sources, kb: resolve(u, sources) };
}
// nome legível de cada fonte (a nota pode ter sido apagada)
function label(u, s) {
  if (s.kind !== 'note') return { ...s, label: s.value };
  const n = db.prepare('SELECT title, folder FROM notes WHERE id=? AND user_id=? AND hidden=0').get(s.value, u.id);
  return { ...s, label: n ? n.title : '(nota apagada ou no cofre)', folder: n ? n.folder : null, missing: !n };
}
const kbOut = kb => ({ notes: kb.notes.length, tokens: kb.tokens, budget: kb.budget, mode: kb.mode, private_skipped: kb.private_skipped });
function serialize(u, r, full) {
  const sources = sourcesOf(r.id), kb = resolve(u, sources);
  return {
    id: r.id, name: r.name, icon: r.icon, template: r.template, ...(full ? { prompt: r.prompt } : { prompt_preview: r.prompt.slice(0, 160) }),
    sources: sources.map(s => label(u, s)), knowledge: { ...kbOut(kb), ...(full ? { list: kb.notes.map(n => ({ id: n.id, title: n.title, folder: n.folder, tokens: noteTokens(n) })) } : {}) },
    created_at: new Date(r.created_at).toISOString(), updated_at: new Date(r.updated_at).toISOString(),
  };
}
const brief = r => r ? { id: r.id, name: r.name, icon: r.icon } : null;

/* ---------- conversa com a persona ---------- */
// o prompt: a parte fixa primeiro (persona e notas), para servidores com cache de prefixo
function system(u, p, voice, summary) {
  const tz = u.settings.timezone || 'America/Sao_Paulo';
  const now = new Date().toLocaleString(isEn() ? 'en-US' : 'pt-BR', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const kb = p.kb, has = kb.notes.length > 0;
  return [
    p.prompt.trim().slice(0, PROMPT_MAX) || `Você é ${p.name}.`,
    '',
    '# Como esta conversa funciona',
    `- Você é "${p.name}", uma persona dentro do app Sigo. Você não vê os dados do app (metas, hábitos, rotina, finanças…) nem cria nada nele. Se a pessoa pedir algo do app (lembrete, hábito, meta), diga que é com o Sigo: uma conversa nova com a persona Sigo, no Assistente.`,
    isEn() ? '- Reply in American English (the person uses the app in English), unless they write in another language or ask for one.' : '- Responda em português do Brasil, a não ser que a pessoa escreva em outra língua ou peça outra.',
    has ? '- A base de conhecimento são notas da própria pessoa. Use-as como fonte principal sobre ela (o que pensa, faz, já decidiu). Quando usar uma nota, cite o título. Se a resposta não estiver nas notas, diga isso e responda com conhecimento geral, deixando claro que é geral. Nunca invente o que está numa nota.' : '- Não há notas ligadas a esta persona: responda com o seu conhecimento.',
    '- Se vier foto, PDF ou documento, leia e responda sobre ele.',
    voice ? '- Esta conversa é por voz: responda em 1 a 3 frases curtas, sem Markdown, listas, emojis ou links. Escreva como se fala.' : '- Pode usar Markdown (negrito, listas, tabelas, blocos de código).',
    ...(has ? ['', ...(kb.mode === 'inline'
      ? ['# Base de conhecimento: notas da pessoa', ...kb.notes.map(noteText)]
      : ['# Base de conhecimento: notas da pessoa', 'As notas são muitas para virem inteiras: aqui só estão os títulos, e você NÃO sabe o que está escrito nelas. Antes de responder qualquer coisa sobre a pessoa ou sobre o que as notas dizem, chame consultar_notas (por título ou assunto) e responda só com o que voltou. Nunca diga o que uma nota diz sem ter lido. As notas que existem:', ...kb.notes.map(n => `- ${n.title}${n.folder ? ` (pasta ${n.folder})` : ''}`)])] : []),
    '',
    ...(summary ? ['# Resumo da conversa até aqui', 'As mensagens antigas viraram este resumo.', summary, ''] : []),
    `Agora: ${now} (fuso ${tz}). Hoje: ${E.today(u)}.`,
  ].join('\n');
}
// ferramenta só quando as notas não cabem inteiras
function definitions(p) {
  if (p.kb.mode !== 'search' || !p.kb.notes.length) return [];
  return [{ name: 'consultar_notas', description: 'Lê as notas da base de conhecimento desta persona. busca = título exato de uma nota (lê a nota inteira) ou um assunto (devolve as 3 notas que mais combinam).', input_schema: { type: 'object', properties: { busca: { type: 'string', description: 'título ou assunto' } }, required: ['busca'] } }];
}
// respondeu sem ler as notas (modo busca), mas falou delas ou da pessoa: pode ter inventado
const ABOUT = /\b(notas?|anotei|escrevi|meus?|minhas?|eu)\b/i;
function unread(p, question, answer, used) {
  if (p.kb.mode !== 'search' || !p.kb.notes.length || used.length) return false;
  const a = norm(answer);
  return /\bnotas?\b/.test(a) || p.kb.notes.some(n => n.title.length > 3 && a.includes(norm(n.title))) || ABOUT.test(question);
}
// vai no lugar da resposta descartada (sem mostrar o rascunho: com ele, o modelo pede desculpas e repete o que inventou)
const UNREAD = '[sistema] Antes de responder, leia as notas com consultar_notas: o conteúdo delas não está nas instruções, só os títulos. Responda só com o que voltar da ferramenta. Se a pergunta não tem nada a ver com as notas, responda normalmente.';
function run(p, name, a) {
  if (name !== 'consultar_notas') return { error: `ferramenta desconhecida: ${name}` };
  const q = String(a.busca || '').trim(), notes = p.kb.notes; if (!q) return { error: 'mande busca' };
  const exact = notes.find(n => norm(n.title) === norm(q));
  const { best } = require('./tools');
  const hits = exact ? [exact] : best(q, notes, n => `${n.title} ${n.title} ${n.folder} ${n.body}`).slice(0, 3).map(x => x.i);
  if (!hits.length) return { found: false, titulos: notes.map(n => n.title) };
  const each = Math.floor(READ_MAX / hits.length);
  return { found: true, notas: hits.map(n => ({ titulo: n.title, pasta: n.folder, texto: n.body.length > each ? n.body.slice(0, each) + '… (cortado)' : n.body })) };
}

// resultado da ferramenta como vai para a IA (o teto das ferramentas do app, 8 mil caracteres, cortaria notas longas)
const trim = v => { const s = JSON.stringify(v ?? null); return s.length > READ_MAX + 2000 ? s.slice(0, READ_MAX + 2000) + '… (cortado)' : s; };

const SUMMARY_PROMPT = 'Você resume conversas entre uma pessoa e um assistente especialista (professor, personal trainer, mentor técnico…). O resumo substitui as mensagens antigas para o assistente continuar a conversa. Guarde: o que a pessoa contou de si (nível, objetivos, preferências, limitações), o que foi ensinado ou decidido, o ponto em que a conversa está (último tópico, pergunta ou desafio pendente) e o que ficou combinado. Não copie o conteúdo das notas da pessoa: elas continuam disponíveis. Não invente nada. Português do Brasil, tópicos curtos, no máximo 250 palavras.';

module.exports = { TEMPLATES, template, KINDS, resolve, suggested, own, load, serialize, brief, system, definitions, run, trim, unread, UNREAD, SUMMARY_PROMPT, sourcesOf };
