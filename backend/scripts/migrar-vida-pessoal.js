// Migra o repositório vida-pessoal para uma conta da Forja.
// Uso (na raiz do projeto):  npm run migrar
//   opções: --email voce@email.com  --senha minhasenha  --nome "Seu Nome"  --refazer (apaga e preenche de novo)
// Lê: backend/import/vida-pessoal (notas .md) e backend/import/vida-pessoal-vision (imagens do vision board).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('../server/app'); // registra as rotas e abre o banco
const { db, USER_TABLES, file: DBFILE } = require('../server/db');
const E = require('../server/engine');
const { uid, addDays, weekStart } = require('../server/util');
const { importFiles, readBundle } = require('../server/routes/notes');
const { hashPassword } = require('../server/routes/core');

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const EMAIL = (arg('email', 'matheus@forja.local')).toLowerCase();
const SENHA = arg('senha', 'forja2026');
const NOME = arg('nome', 'Matheus');
const REFAZER = process.argv.includes('--refazer');
const IMPORT = path.join(__dirname, '..', 'import');

/* ---------- conta ---------- */
let user = db.prepare('SELECT * FROM users WHERE email=?').get(EMAIL);
if (user && !REFAZER) { console.log(`\nJá existe uma conta ${EMAIL}. Use --refazer para apagar os dados dela e migrar de novo.\n`); process.exit(1); }
if (!user) {
  const id = uid();
  db.prepare('INSERT INTO users (id,email,name,password_hash,settings,created_at) VALUES (?,?,?,?,?,?)').run(id, EMAIL, NOME, hashPassword(SENHA), JSON.stringify(E.defaultSettings('America/Sao_Paulo')), Date.now());
  user = db.prepare('SELECT * FROM users WHERE id=?').get(id);
} else {
  for (const t of USER_TABLES) db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(user.id);
  db.prepare('UPDATE users SET password_hash=?, name=?, settings=? WHERE id=?').run(hashPassword(SENHA), NOME, JSON.stringify(E.defaultSettings('America/Sao_Paulo')), user.id);
}
const u = E.loadUser(user.id), U = u.id, t = E.today(u), now = Date.now();
const md = name => fs.readFileSync(path.join(IMPORT, 'vida-pessoal', name), 'utf8').replace(/^---[\s\S]*?---\n/, '');
const clean = s => s.replace(/\*+/g, '').replace(/\s+/g, ' ').trim().replace(/[:.]$/, '');

db.transaction(() => {
  /* ---------- identidade (Identidade.md) ---------- */
  const idt = md('Identidade.md');
  const norte = (idt.match(/\*\*Norte:\*\*\s*(.+)/) || [])[1] || '';
  const section = (from, to) => { const a = idt.indexOf(from), b = to ? idt.indexOf(to, a + 1) : idt.length; return a < 0 ? '' : idt.slice(a, b < 0 ? idt.length : b); };
  const bolds = txt => [...txt.matchAll(/^- \*\*(.+?):?\*\*/gm)].map(m => clean(m[1]));
  u.settings.identity = {
    who_i_am: clean(norte),
    i_sustain: [...bolds(section('## 01.', '## 02.')), ...bolds(section('## 03.', '## 04.'))],
    i_reject: bolds(section('## 02.', '## 03.')),
  };

  /* ---------- metas (Metas.md) ---------- */
  const metas = md('Metas.md'), goals = {};
  const AREA = { 'Carreira & Estudos': 'career', 'Moradia & Patrimônio': 'finance', 'Finanças': 'finance', 'Saúde & Corpo': 'health' };
  const EXTRA = { // prazo e métrica que o próprio texto da meta diz
    'Formar e blindar a reserva de emergência': { metric_unit: 'R$', metric_start: 0, metric_target: 25000 },
    'Formar o Caixa da Casa': { metric_unit: 'R$', metric_start: 0, metric_target: 190000 },
    'Acumular patrimônio investido e alcançar a Liberdade Financeira ("Caixa da Vida")': { metric_unit: 'R$', metric_start: 0, metric_target: 625000, target_date: '2035-12-31' },
    'Quitar as dívidas': { target_date: '2027-01-31' },
    'Acumular R$ 120 mil até o fim de 2027': { metric_unit: 'R$', metric_start: 0, metric_target: 120000, target_date: '2027-12-31' },
    'Acumular R$ 250–400 mil até 2028–2029': { metric_unit: 'R$', metric_start: 0, metric_target: 250000, target_date: '2029-12-31' },
    'Consolidar rotina de treino': { target_date: '2026-12-31' },
  };
  let area = 'personal';
  for (const line of metas.split('\n')) {
    const h = line.match(/^## (.+)/); if (h) { area = AREA[h[1].trim()] || 'personal'; continue; }
    const m = line.match(/^- \*\*(.+?)\*\*:?\s*(.*)$/); if (!m) continue;
    const title = clean(m[1]); let a = area;
    if (/inglês|Design System/i.test(title)) a = 'learning';
    if (/carro/i.test(title)) a = 'personal';
    const id = uid();
    db.prepare(`INSERT INTO goals (id,user_id,title,area,why,target_date,metric_unit,metric_start,metric_target,metric_current,status,created_at) VALUES (@id,@user_id,@title,@area,@why,@target_date,@metric_unit,@metric_start,@metric_target,@metric_current,'active',@created_at)`)
      .run({ id, user_id: U, title, area: a, why: m[2].trim(), target_date: null, metric_unit: '', metric_start: null, metric_target: null, metric_current: null, created_at: now, ...(EXTRA[title] || {}) });
    goals[title] = id;
  }
  const G = prefix => Object.entries(goals).find(([k]) => k.startsWith(prefix))?.[1];

  /* ---------- planos de ação (Carreira.md → "O próximo passo"; dívidas com prazo) ---------- */
  const A = (gid, title, how, due, i) => { if (!gid) return null; const id = uid(); db.prepare('INSERT INTO goal_actions (id,user_id,goal_id,title,how,due_day,status,position,created_at) VALUES (?,?,?,?,?,?,?,?,?)').run(id, U, gid, title, how || '', due || null, 'todo', i, now); return id; };
  const gringa = G('Conquistar emprego remoto e internacional'), nubank = G('Conquistar vaga no Nubank'), itau = G('Consolidar performance'), ingles = G('Alcançar fluência em inglês');
  ['Definir o nicho', 'Fortalecer a base técnica', 'Escrever as histórias STAR', 'Construir evidências (projetos publicados)', 'Me candidatar aos dois caminhos (Nubank e gringa)', 'Aprender com cada entrevista ou proposta'].forEach((x, i) => A(gringa, x, 'Carreira → O próximo passo', null, i));
  A(nubank, 'Acompanhar vagas e networking no Nubank', 'Carreira → Como vou buscar → Nubank', null, 0);
  A(itau, 'Pedir feedback ativo ao gestor e aos pares', 'Aplicar na prática os princípios de engenharia', null, 0);
  A(ingles, 'Praticar conversação toda semana', 'Medir horas de inglês e número de conversas', null, 0);
  const dividas = G('Quitar as dívidas');
  A(dividas, 'Quitar conta negativa e cartão', '', '2026-11-30', 0);
  A(dividas, 'Quitar Mercado Livre', '', '2027-01-31', 1);
  const pele = G('Cuidar da pele');
  A(pele, 'Concluir o tratamento prescrito', 'Aparência → Protocolo dermatológico', null, 0);

  /* ---------- hábitos (Aparência → rito diário; Metas → saúde) ---------- */
  const H = (label, o = {}) => { const id = uid(); db.prepare('INSERT INTO habits (id,user_id,label,description,frequency,times_per_week,weekdays,start_day,type,due_time,goal_id,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(id, U, label, o.desc || '', o.freq || 'daily', o.times || null, JSON.stringify(o.days || []), t, 'check', o.due || null, o.goal || null, now); return id; };
  const hManha = H('Rito da manhã', { desc: 'Dentes, rosto (limpeza, ativos e protetor), banho, cabelo e look', goal: pele });
  const hNoite = H('Rito da noite', { desc: 'Fio dental, rosto, hidratante nas mãos e pés, separar roupa', goal: pele });
  const hTreino = H('Treinar (ficha base)', { freq: 'times_per_week', times: 3, goal: G('Consolidar rotina de treino') });
  const hSono = H('Dormir no horário', { desc: 'Horário constante para acordar com energia', goal: G('Dormir e acordar') });
  const hShut = H('Shutdown ritual', { freq: 'weekdays', days: [1, 2, 3, 4, 5], desc: 'Gancho para amanhã, Ivy Lee 6, X no Chain', goal: itau });
  const hSemana = H('Cuidado semanal', { freq: 'times_per_week', times: 1, desc: 'Unhas, pelos, pés, toalhas e roupa de cama, polir correntes' });

  /* ---------- rotina (Produtividade → Fluxo diário integrado) ---------- */
  const B = (name, s, e, cat, days, gid) => { const id = uid(); db.prepare('INSERT INTO routine_blocks (id,user_id,name,start,end,category,weekdays,goal_id) VALUES (?,?,?,?,?,?,?,?)').run(id, U, name, s, e, cat, JSON.stringify(days), gid || null); return id; };
  const wd = [1, 2, 3, 4, 5];
  const bDeep = B('Deep work · Tarefa #1 (Pomodoro 50/5 × 3)', '09:00', '11:30', 'work', wd, itau);
  const bLote1 = B('Janela Lote 1 · Slack, e-mails, PRs', '11:30', '12:00', 'work', wd, itau);
  const bTarde = B('Tarefas #2 a #4 + reuniões', '13:00', '16:30', 'work', wd, itau);
  const bLote2 = B('Janela Lote 2 · batching + captura de notas', '16:30', '16:45', 'work', wd, itau);
  const bEnc = B('Encerramento · Gancho + Ivy Lee 6', '17:50', '18:00', 'routine', wd, itau);

  /* ---------- notas (as 10 do repositório) + ligações ---------- */
  const imp = importFiles(u, readBundle('vida-pessoal'), 'vida-pessoal');
  const note = title => db.prepare('SELECT id FROM notes WHERE user_id=? AND title=?').get(U, title)?.id;
  const link = (title, type, ids) => { const n = note(title); if (!n) return; ids.filter(Boolean).forEach(id => db.prepare('INSERT OR IGNORE INTO note_links (user_id,note_id,target_type,target_id) VALUES (?,?,?,?)').run(U, n, type, id)); };
  link('Metas', 'goal', Object.values(goals));
  link('Carreira', 'goal', [itau, ingles, G('Aprofundar domínio'), nubank, gringa]);
  link('Aparência', 'goal', [pele]); link('Aparência', 'habit', [hManha, hNoite, hSemana]);
  link('Presença', 'goal', [G('Consolidar rotina de treino')]);
  link('Produtividade', 'routine_block', [bDeep, bLote1, bTarde, bLote2, bEnc]); link('Produtividade', 'habit', [hShut]);
  link('Ofício e Expansão', 'goal', [itau, G('Aprofundar domínio')]);
  link('Pertences', 'habit', [hManha, hNoite]);
  db.prepare('UPDATE notes SET pinned=1 WHERE user_id=? AND title IN (?,?)').run(U, 'Identidade', 'Metas');
  // reflexões pessoais: fora das buscas do assistente e do modo voz (só abrem pelo título exato)
  db.prepare(`UPDATE notes SET tags='["privada"]' WHERE user_id=? AND folder LIKE 'Reflex%'`).run(U);

  /* ---------- vision board 2026 (as 15 imagens; as legendas ficavam no navegador) ---------- */
  const VIS = [
    ['imagem-1.png', 'Trabalho remoto com vista', 'career', gringa], ['imagem-2.png', 'Trabalhar de qualquer lugar', 'career', gringa],
    ['imagem-3.png', 'Calma, oração e presença', 'spirituality', null], ['imagem-4.png', 'Corpo forte na natureza', 'health', G('Consolidar rotina de treino')],
    ['imagem-5.png', 'Físico de quem treina com constância', 'health', G('Consolidar rotina de treino')], ['imagem-6.png', 'Energia e leveza', 'health', G('Dormir e acordar')],
    ['imagem-7.png', 'Presença e postura', 'personal', null], ['imagem-8.png', 'Liberdade geográfica', 'leisure', null],
    ['imagem-9.png', 'Acampar e viver devagar', 'leisure', null], ['imagem-10.png', 'Natureza e tempo livre', 'leisure', null],
    ['imagem-11.png', 'A casa', 'finance', G('Adquirir e quitar a casa')], ['imagem-12.png', 'Casa ampla e bem estruturada', 'finance', G('Adquirir e quitar a casa')],
    ['imagem-13.png', 'Casa própria quitada', 'finance', G('Adquirir e quitar a casa')], ['carro.png', 'Mitsubishi ASX 2014 à vista', 'personal', G('Comprar carro à vista')],
    ['rosto.png', 'Pele cuidada', 'health', pele],
  ];
  VIS.forEach(([file, title, ar, gid], i) => {
    const p = path.join(IMPORT, 'vida-pessoal-vision', file); if (!fs.existsSync(p)) return;
    const mid = crypto.randomBytes(16).toString('hex');
    db.prepare('INSERT INTO media (id,user_id,kind,mime,data,created_at) VALUES (?,?,?,?,?,?)').run(mid, U, 'vision', 'image/png', fs.readFileSync(p), now);
    db.prepare('INSERT INTO vision_items (id,user_id,kind,title,text,media_id,area,goal_id,year,position,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(uid(), U, 'image', title, '', mid, ar, gid || null, 2026, i, now);
  });
  db.prepare('INSERT INTO vision_items (id,user_id,kind,title,text,author,area,year,position,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(uid(), U, 'quote', 'Norte', clean(norte), 'Identidade', 'personal', 2026, VIS.length, now);
  const norteMetas = (metas.match(/\*\*Norte:\*\*\s*(.+)/) || [])[1];
  if (norteMetas) db.prepare('INSERT INTO vision_items (id,user_id,kind,title,text,author,area,year,position,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(uid(), U, 'quote', 'Norte das metas', clean(norteMetas), 'Metas', 'finance', 2026, VIS.length + 1, now);

  /* ---------- curadoria de vídeos (projeto foco) ---------- */
  const V = require('../server/seed-videos.json');
  V.categories.forEach((c, i) => {
    const cid = uid(); db.prepare('INSERT INTO video_categories (id,user_id,name,position) VALUES (?,?,?,?)').run(cid, U, c.name, i);
    c.channels.forEach(ch => {
      const chid = uid(); db.prepare('INSERT INTO video_channels (id,user_id,category_id,name,youtube_channel_id) VALUES (?,?,?,?,?)').run(chid, U, cid, ch.name, ch.id);
      (V.videos[ch.id] || []).forEach(v => db.prepare('INSERT OR IGNORE INTO videos (user_id,youtube_id,channel_id,title,channel_name,published_at) VALUES (?,?,?,?,?,?)').run(U, v.id, chid, v.title, ch.name, v.published));
      ((V.shorts || {})[ch.id] || []).forEach(v => db.prepare('INSERT OR IGNORE INTO videos (user_id,youtube_id,channel_id,title,channel_name,published_at,is_short) VALUES (?,?,?,?,?,?,1)').run(U, v.id, chid, v.title, ch.name, v.published));
    });
  });
  if (V.music) u.settings.music = { enabled: false, video_id: V.music.videoId, title: V.music.titulo, artist: V.music.artista, volume: V.music.volume };

  /* ---------- configurações ---------- */
  Object.assign(u.settings, { onboarded: true, start_day: t, last_closed_day: addDays(t, -1), good_ego_name: 'Adulto funcional', bad_ego_name: 'Piloto automático',
    good_ego_profile: 'Vive o que a Identidade sustenta: casa em ordem, corpo forte, fé, honestidade e trabalho de alto nível. Corrige a rota rápido.',
    bad_ego_profile: 'Liga o piloto automático: telas em excesso, conversa rasa, adia o treino e a rotina de cuidado.' });
  E.saveSettings(u);
  module.exports.summary = { goals: Object.keys(goals).length, notes: imp.created + imp.updated, vision: VIS.length + 2, habits: 6, blocks: 5 };
})();

const s = module.exports.summary, base = `http://localhost:${process.env.PORT || 3000}`;
console.log(`
  Migração do vida-pessoal concluída  (banco: ${DBFILE})

  ${s.goals} metas · ${s.notes} notas · ${s.vision} itens no vision board · ${s.habits} hábitos · ${s.blocks} blocos na rotina
  + identidade, planos de ação e a curadoria de vídeos do foco

  Entre em ${base} com:
    email: ${EMAIL}
    senha: ${SENHA}
`);
