// Dados de exemplo: 34 dias simulados, usando as mesmas regras do motor.
const { db } = require('./db');
const E = require('./engine');
const { uid, addDays, diffDays, weekday, weekStart, parseDay, dayKey } = require('./util');
const VIDEOS = require('./seed-videos.json');
const { USER_TABLES } = require('./db');
const { isEn } = require('./lang');
const SEED_EN = require('./seed-en.json');

function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- dados de exemplo em inglês: o seed grava em português e, para quem usa o app em inglês, cada texto
// passa pelo seed-en.json (tabelas da pessoa e os ajustes). Textos com prefixo ("Treino: X") traduzem as duas partes;
// JSON guardado como texto (passos, exercícios) é traduzido por dentro. Títulos de vídeos ficam como estão.
const SEED_PREFIX = ['Meta alcançada: ', 'Quest abandonada: ', 'Desafio concluído: ', 'Desfeito: ', 'Ação: ', 'Treino: ', 'Recaída: ', 'Quest: '];
function seedTr(v) {
  if (typeof v !== 'string' || !v) return v;
  if (SEED_EN[v] != null) return SEED_EN[v];
  for (const p of SEED_PREFIX) if (v.startsWith(p)) return (SEED_EN[p] || p) + seedTr(v.slice(p.length));
  if (/^[[{]/.test(v)) { try { return JSON.stringify(seedDeep(JSON.parse(v))); } catch { } }
  return v;
}
const seedDeep = x => Array.isArray(x) ? x.map(seedDeep) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, seedDeep(v)])) : seedTr(x);
function seedToEnglish(u) {
  for (const t of USER_TABLES) {
    if (t === 'videos' || t === 'media') continue;
    const cols = db.prepare(`PRAGMA table_info(${t})`).all().map(c => c.name).filter(c => c !== 'user_id' && c !== 'id');
    for (const row of db.prepare(`SELECT rowid AS _rid, * FROM ${t} WHERE user_id = ?`).all(u.id)) {
      const ch = cols.filter(c => typeof row[c] === 'string' && seedTr(row[c]) !== row[c]);
      if (ch.length) db.prepare(`UPDATE ${t} SET ${ch.map(c => `"${c}" = ?`).join(', ')} WHERE rowid = ?`).run(...ch.map(c => seedTr(row[c])), row._rid);
    }
  }
  u.settings = seedDeep(u.settings);
}

function seedDemo(u) {
  const R = rng(42), pick = a => a[Math.floor(R() * a.length)], uidv = u.id;
  const s = u.settings = { ...E.defaultSettings(u.settings.timezone), onboarded: true, accent_color: u.settings.accent_color || '#ffffff' };
  const t = E.today(u), DAYS = 34, start = addDays(t, -DAYS);
  s.start_day = start; s.last_closed_day = start;
  s.good_ego_profile = 'Acorda cedo, treina mesmo cansado, fala a verdade e termina o que começa. Não negocia o sono nem o treino.';
  s.bad_ego_profile = 'Aparece à noite, cansado e entediado. Diz "só cinco minutinhos" e "amanhã você compensa".';
  if (VIDEOS.music) s.music = { enabled: false, video_id: VIDEOS.music.videoId, title: VIDEOS.music.titulo, artist: VIDEOS.music.artista, volume: VIDEOS.music.volume };
  s.identity = { who_i_am: 'Alguém que cumpre o que promete a si mesmo, com calma e constância.', i_sustain: ['Treino e sono em dia', 'Honestidade comigo e com os outros', 'Aprender um pouco todo dia', 'Dinheiro com propósito'], i_reject: ['Rolagem infinita', 'Promessa vazia', 'Comparação com os outros', 'Gastar por impulso'] };
  // horário local aproximado → timestamp
  const offsetMin = (() => { const d = new Date(); const local = new Date(d.toLocaleString('en-US', { timeZone: s.timezone })); return Math.round((local - new Date(d.toLocaleString('en-US', { timeZone: 'UTC' }))) / 60000); })();
  const at = (k, h, m = 0) => parseDay(k).getTime() - 12 * 3600e3 + (h * 60 + m - offsetMin) * 60e3;
  const ctx = { u, xp: [], badges: [] };
  const xp = (day, ts, amount, reason, pillar, ref) => db.prepare('INSERT INTO xp_events (id,user_id,ts,day,amount,reason,pillar,ref) VALUES (?,?,?,?,?,?,?,?)').run(uid(), uidv, ts, day, amount, reason, pillar, ref || null);

  // metas e planos de ação
  const G = (o) => { const id = uid(); db.prepare(`INSERT INTO goals (id,user_id,title,area,why,target_date,metric_unit,metric_start,metric_target,metric_current,obstacles,short_term_benefits,mid_term_benefits,if_then_plan,expected_feeling,status,created_at,achieved_at) VALUES (@id,@user_id,@title,@area,@why,@target_date,@metric_unit,@metric_start,@metric_target,@metric_current,@obstacles,@short_term_benefits,@mid_term_benefits,@if_then_plan,@expected_feeling,@status,@created_at,@achieved_at)`).run({ id, user_id: uidv, why: '', target_date: null, metric_unit: '', metric_start: null, metric_target: null, metric_current: null, obstacles: '', short_term_benefits: '', mid_term_benefits: '', if_then_plan: '', expected_feeling: '', status: 'active', created_at: at(start, 9), achieved_at: null, ...o }); return id; };
  const A = (goal, title, how, due, status, i) => { const id = uid(); db.prepare('INSERT INTO goal_actions (id,user_id,goal_id,title,how,due_day,status,position,created_at,done_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(id, uidv, goal, title, how, due, status, i, at(start, 9), status === 'done' ? at(addDays(t, -10 + i), 18) : null); if (status === 'done') xp(addDays(t, -10 + i), at(addDays(t, -10 + i), 18), E.RULES.action_completed, 'Ação: ' + title, 'goals', 'action:' + id); return id; };
  const gRun = G({ title: 'Correr uma meia maratona', area: 'health', why: 'Provar para mim que consigo constância em algo difícil.', target_date: addDays(t, 200), metric_unit: 'km', metric_start: 3, metric_target: 21, metric_current: 8, obstacles: 'Preguiça de manhã e joelho reclamando.', short_term_benefits: 'Mais energia e sono melhor.', mid_term_benefits: 'Corpo mais forte e confiança.', if_then_plan: 'Se chover ou eu acordar sem vontade, faço 20 minutos de esteira e conto como vitória.', expected_feeling: 'Orgulho e leveza.' });
  const aShoes = A(gRun, 'Comprar tênis de corrida', 'Loja especializada, até R$ 450', addDays(t, -12), 'done', 0);
  const aPlan = A(gRun, 'Seguir planilha de 3 treinos por semana', 'Seg, qua e sex de manhã', addDays(t, 30), 'doing', 1);
  A(gRun, 'Correr 10 km sem parar', 'Ritmo leve, sem relógio', addDays(t, 25), 'todo', 2);
  A(gRun, 'Inscrever na prova', 'Meia maratona da cidade', addDays(t, 60), 'todo', 3);
  const gAws = G({ title: 'Tirar a certificação AWS Solutions Architect', area: 'career', why: 'Abrir portas para vagas melhores e PJ.', target_date: addDays(t, 75), obstacles: 'Cansaço depois do trabalho.', short_term_benefits: 'Entender melhor o que já uso no trabalho.', mid_term_benefits: 'Salário maior e mais segurança.', if_then_plan: 'Se eu chegar exausto, faço só 15 minutos de flashcards.', expected_feeling: 'Alívio e confiança.' });
  A(gAws, 'Terminar o curso em vídeo', '2 módulos por semana', addDays(t, 20), 'doing', 0);
  const aMock = A(gAws, 'Fazer 3 simulados', 'Fim de semana, com cronômetro', addDays(t, 50), 'todo', 1);
  A(gAws, 'Agendar a prova', 'Centro de provas perto de casa', addDays(t, 55), 'todo', 2);
  A(gAws, 'Revisar anotações dos serviços principais', '', addDays(t, -5), 'done', 3);
  const gMoney = G({ title: 'Juntar a reserva de emergência', area: 'finance', why: 'Dormir tranquilo e não depender de ninguém num imprevisto.', target_date: addDays(t, 300), metric_unit: 'R$', metric_start: 0, metric_target: 10000, metric_current: 4300, obstacles: 'Compras por impulso no fim de semana.', short_term_benefits: 'Saber para onde vai o dinheiro.', mid_term_benefits: 'Liberdade para escolher trabalho.', if_then_plan: 'Se bater vontade de comprar algo, espero 48 horas antes.', expected_feeling: 'Segurança.' });
  A(gMoney, 'Automatizar R$ 600 por mês na caixinha', 'Dia 6, depois do salário', addDays(t, -20), 'done', 0);
  A(gMoney, 'Cancelar assinaturas que não uso', '', addDays(t, 5), 'todo', 1);
  G({ title: 'Ler 12 livros no ano', area: 'learning', why: 'Pensar melhor e sair das telas.', metric_unit: 'livros', metric_start: 0, metric_target: 12, metric_current: 12, status: 'achieved', achieved_at: at(addDays(t, -15), 21), expected_feeling: 'Satisfação.' });
  xp(addDays(t, -15), at(addDays(t, -15), 21), E.RULES.goal_achieved, 'Meta alcançada: Ler 12 livros no ano', 'goals');

  // hábitos (alguns ligados a metas)
  const H = (o) => { const id = uid(); db.prepare('INSERT INTO habits (id,user_id,label,description,frequency,times_per_week,weekdays,every_n_days,on_date,start_day,type,goal,unit,due_time,goal_id,created_at) VALUES (@id,@user_id,@label,@description,@frequency,@times_per_week,@weekdays,NULL,NULL,@start_day,@type,@goal,@unit,@due_time,@goal_id,@created_at)').run({ id, user_id: uidv, description: '', frequency: 'daily', times_per_week: null, weekdays: '[]', start_day: start, type: 'check', goal: null, unit: '', due_time: null, goal_id: null, created_at: at(start, 8), ...o }); return id; };
  H({ label: 'Meditar 10 min', due_time: '09:00' });
  H({ label: 'Treinar', frequency: 'weekdays', weekdays: '[1,3,5]', description: 'Ficha do dia na aba Treinos', goal_id: gRun });
  H({ label: 'Ler', type: 'number', goal: 20, unit: 'páginas' });
  H({ label: 'Banho gelado' });
  H({ label: 'Estudar AWS', frequency: 'times_per_week', times_per_week: 3, description: 'Curso Solutions Architect', goal_id: gAws });
  H({ label: 'Dormir antes das 23h', due_time: '23:00' });
  const habits = E.listHabits(u, true);

  // vícios
  const V = (name, daysClean, best, focus) => { const id = uid(); db.prepare('INSERT INTO vices (id,user_id,name,clean_since,best_streak,focus,created_at) VALUES (?,?,?,?,?,?,?)').run(id, uidv, name, at(addDays(t, -daysClean), 21), best, focus ? 1 : 0, at(addDays(t, -60), 20)); return id; };
  const vApps = V('Apps de namoro', 29, 29, true); const vScroll = V('Scroll infinito', 9, 14, false); const vSugar = V('Doce depois do almoço', 4, 6, false);
  db.prepare('UPDATE vices SET plan=? WHERE id=?').run('Quando a vontade vier à noite, deixo o celular carregando na sala e ligo para alguém.', vApps);
  db.prepare('UPDATE vices SET plan=? WHERE id=?').run('Depois das 22h o celular fica fora do quarto.', vScroll);
  db.prepare('INSERT INTO relapses (id,user_id,vice_id,ts,trigger,note,lesson,reviewed_at) VALUES (?,?,?,?,?,?,?,?)').run(uid(), uidv, vApps, at(addDays(t, -29), 21), 'Solidão', 'Domingo à noite, sozinho em casa.', 'Domingo à noite é o horário de risco: marcar algo com alguém.', at(addDays(t, -29), 23));

  // treino
  const P = (name, goal, dur, rest, ex) => { const id = uid(); db.prepare('INSERT INTO workout_plans (id,user_id,name,goal,duration_minutes,rest_seconds,exercises) VALUES (?,?,?,?,?,?,?)').run(id, uidv, name, goal, dur, rest, JSON.stringify(ex)); return { id, name, dur, ex }; };
  const plans = [
    P('Treino A · Peito e tríceps', 'Hipertrofia', 60, 90, [{ name: 'Supino reto', kind: 'weight', sets: 4, reps: 10, weight_kg: 60, rir: 2 }, { name: 'Supino inclinado halter', kind: 'weight', sets: 3, reps: 12, weight_kg: 24, rir: 2 }, { name: 'Tríceps corda', kind: 'weight', sets: 3, reps: 12, weight_kg: 25, rir: 1 }]),
    P('Treino B · Costas e bíceps', 'Hipertrofia', 60, 90, [{ name: 'Puxada frontal', kind: 'weight', sets: 4, reps: 10, weight_kg: 55, rir: 2 }, { name: 'Remada curvada', kind: 'weight', sets: 3, reps: 10, weight_kg: 50, rir: 2 }, { name: 'Rosca direta', kind: 'weight', sets: 3, reps: 12, weight_kg: 14, rir: 1 }]),
    P('Corrida leve', 'Meia maratona', 35, 0, [{ name: 'Corrida', kind: 'cardio', sets: 1, reps: 30, weight_kg: 0, rir: null }]),
  ];

  const texts = ['Dia puxado no trabalho, mas consegui manter o treino. Senti a cabeça mais leve depois.', 'Acordei sem vontade, fiz a meditação mesmo assim e o dia andou. Começar é o mais difícil.', 'Conversei com meu irmão depois de muito tempo. Quero fazer isso mais vezes.', 'Bati a meta de leitura. Estou dormindo melhor sem celular.', 'Quase caí no scroll de novo à noite. Coloquei o celular na sala e funcionou.', 'Reunião difícil, mas falei o que precisava. Fiquei orgulhoso de não ter fugido.', 'Dia tranquilo. Organizei a semana e cozinhei em vez de pedir comida.', 'Treino de perna destruidor. Amanhã vai doer, mas valeu.'];
  const grats = ['Saúde', 'Minha família', 'Café com calma', 'Ter um emprego', 'Treino bom', 'Dormir bem', 'Um amigo que ligou', 'Sol de manhã', 'Comida boa', 'Tempo para estudar'];
  const lores = ['Primeira vez correndo 5 km sem parar', 'Pedi feedback ao chefe', 'Terminei um livro inteiro', 'Primeira aula de natação', 'Falei em público sem travar'];
  const emo = s.emotions;
  const chId = uid(), ch = E.CHALLENGES.find(c => c.slug === 'screen-fast'), chStart = addDays(t, -6), checks = {};
  let sess = 0;

  db.transaction(() => {
    for (let i = DAYS; i >= 1; i--) {
      const k = addDays(t, -i), late = i <= 9;
      habits.forEach(h => {
        const due = E.isDue(h, k) || (h.frequency === 'times_per_week' && [2, 4, 6].includes(weekday(k)));
        if (!due || !(late || R() < .78)) return;
        const hh = h.due_time === '09:00' ? 7 : 8 + Math.floor(R() * 13), ts = at(k, hh, Math.floor(R() * 59));
        db.prepare('INSERT INTO habit_logs (user_id,habit_id,day,value,ts) VALUES (?,?,?,?,?)').run(uidv, h.id, k, h.type === 'number' ? h.goal + Math.floor(R() * 8) : 1, ts);
        xp(k, ts, E.RULES.habit_checked, h.label, 'basics', `habit:${h.id}:${k}`);
      });
      if (E.dayStatus(u, k, habits).all_done) { db.prepare('INSERT INTO combos (user_id,day) VALUES (?,?)').run(uidv, k); xp(k, at(k, 21), E.RULES.daily_combo, 'Combo do dia: checklist completo', 'basics', 'combo:' + k); }
      if (late || R() < .62) {
        const em = [pick(emo.cultivate), R() < .4 ? pick(emo.observe) : null, R() < .12 ? pick(emo.reduce) : null].filter(Boolean);
        db.prepare('INSERT INTO diary_entries (user_id,day,text,gratitude,milestone,emotions,updated_at) VALUES (?,?,?,?,?,?,?)').run(uidv, k, pick(texts), JSON.stringify([pick(grats), pick(grats), pick(grats)]), R() < .3 ? pick(lores) : '', JSON.stringify([...new Set(em)]), at(k, 22, 15));
        xp(k, at(k, 22, 15), E.RULES.diary_written, 'Escreveu no diário', 'mind', 'diary:' + k);
      }
      if (R() < .75) { db.prepare('INSERT INTO ego_reflections (user_id,day,winner) VALUES (?,?,?)').run(uidv, k, R() < .78 ? 'good' : 'bad'); xp(k, at(k, 22, 30), E.RULES.ego_reflection, 'Reflexão do dia', 'egos', 'reflection:' + k); }
      if (R() < .22) { const ts = at(k, 15 + Math.floor(R() * 7)); db.prepare('INSERT INTO channelings (id,user_id,ts,breathing_minutes,urge_before,urge_after,reason,action,note,vice_id) VALUES (?,?,?,?,?,?,?,?,?,?)').run(uid(), uidv, ts, pick([3, 5, 10]), 6 + Math.floor(R() * 4), 2 + Math.floor(R() * 3), 'Quero chegar nos 90 dias', pick(E.CHANNELING_ACTIONS), '', R() < .6 ? vApps : vScroll); xp(k, ts, E.RULES.first_channeling_of_day, 'Canalização', 'channeling'); }
      if ([1, 3, 5].includes(weekday(k)) && R() < .85) {
        const p = plans[sess % 3], prog = Math.floor(sess / 3) * 2.5, sets = [];
        p.ex.forEach(e => { for (let j = 0; j < e.sets; j++) sets.push({ exercise: e.name, weight_kg: e.kind === 'weight' ? e.weight_kg + prog : 0, reps: e.reps, done: true }); });
        const ts = at(k, 6, 40);
        db.prepare('INSERT INTO workout_sessions (id,user_id,plan_id,name,ts,day,duration_minutes,sets,volume_kg) VALUES (?,?,?,?,?,?,?,?,?)').run(uid(), uidv, p.id, p.name, ts, k, p.dur - 5 + Math.floor(R() * 12), JSON.stringify(sets), sets.reduce((a, x) => a + x.weight_kg * x.reps, 0));
        xp(k, ts, E.RULES.workout_logged, 'Treino: ' + p.name, 'workout'); sess++;
      }
      if (diffDays(chStart, k) >= 0) { const all = R() < .85; checks[k] = ch.rules.map(() => all || R() < .6); if (all) xp(k, at(k, 21, 50), E.RULES.challenge_day_completed, 'Dia de desafio cumprido', 'challenge', `challenge:${chId}:${k}`); }
      if (i === 9) { const ts = at(k, 23, 10); db.prepare('INSERT INTO relapses (id,user_id,vice_id,ts,trigger,note,lesson,reviewed_at) VALUES (?,?,?,?,?,?,?,?)').run(uid(), uidv, vScroll, ts, 'Tédio', 'Fiquei 1h no vídeo curto antes de dormir.', 'Celular carregando fora do quarto.', ts + 3600e3); xp(k, ts, E.RULES.relapse, 'Recaída: Scroll infinito', 'basics'); xp(k, ts + 3600e3, E.RULES.relapse_reviewed, 'Revisou a recaída', 'basics'); }
      if (i === 4) { const ts = at(k, 14, 5); db.prepare('INSERT INTO relapses (id,user_id,vice_id,ts,trigger,note) VALUES (?,?,?,?,?,?)').run(uid(), uidv, vSugar, ts, 'Ansiedade', ''); xp(k, ts, E.RULES.relapse, 'Recaída: Doce depois do almoço', 'basics'); }
      E.closeDay(ctx, k, habits); s.last_closed_day = k;
    }
    db.prepare('INSERT INTO challenges (id,user_id,slug,start_day,checks) VALUES (?,?,?,?,?)').run(chId, uidv, 'screen-fast', chStart, JSON.stringify(checks));

    // hoje: começo de dia
    const [h0, , h2, h3] = habits;
    [h0, h3].forEach((h, j) => { const ts = Date.now() - (5 - j) * 3600e3; db.prepare('INSERT INTO habit_logs (user_id,habit_id,day,value,ts) VALUES (?,?,?,?,?)').run(uidv, h.id, t, 1, ts); xp(t, ts, E.RULES.habit_checked, h.label, 'basics', `habit:${h.id}:${t}`); });
    db.prepare('INSERT INTO habit_logs (user_id,habit_id,day,value,ts) VALUES (?,?,?,?,?)').run(uidv, h2.id, t, 8, Date.now());

    // quests
    const Q = (title, diff, o = {}) => { const id = uid(); db.prepare('INSERT INTO quests (id,user_id,title,detail,difficulty,repeat,steps,due_day,status,created_at,completed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(id, uidv, title, o.detail || '', diff, o.repeat || 'once', JSON.stringify(o.steps || []), o.due || null, o.done ? 'completed' : 'active', at(addDays(t, -15), 10), o.done ? at(addDays(t, -o.done), 17) : null); if (o.done) xp(addDays(t, -o.done), at(addDays(t, -o.done), 17), E.RULES.quest_completed[diff], 'Quest: ' + title, 'quests', 'quest:' + id); };
    Q('Puxar assunto com um estranho', 'normal', { detail: 'Na academia ou na fila do café. Conta se a conversa passar de 1 minuto.', steps: [{ title: 'Escolher o lugar', done: true }, { title: 'Ir sozinho', done: true }, { title: 'Puxar assunto', done: false }] });
    Q('Correr 5 km abaixo de 30 min', 'hard', { due: addDays(t, 12), steps: [{ title: '3 km sem parar', done: true }, { title: '4 km sem parar', done: false }, { title: '5 km cronometrado', done: false }] });
    Q('Ligar para um amigo antigo', 'easy', { repeat: 'monthly', due: addDays(t, 3) });
    Q('Fazer check-up de rotina', 'easy', { done: 12 }); Q('Apresentar o projeto para a diretoria', 'hard', { done: 5 }); Q('Ir ao cinema sozinho', 'normal', { done: 19 });

    // rotina (dois blocos vindos de ações das metas)
    const B = (name, a, b, cat, days, goal, action) => db.prepare('INSERT INTO routine_blocks (id,user_id,name,start,end,category,weekdays,goal_id,action_id) VALUES (?,?,?,?,?,?,?,?,?)').run(uid(), uidv, name, a, b, cat, JSON.stringify(days), goal || null, action || null);
    B('Corrida (planilha)', '06:30', '07:30', 'exercise', [1, 3, 5], gRun, aPlan); B('Trabalho', '09:00', '12:00', 'work', [1, 2, 3, 4, 5]); B('Almoço', '12:00', '13:00', 'routine', [1, 2, 3, 4, 5]); B('Trabalho', '13:00', '18:00', 'work', [1, 2, 3, 4, 5]);
    B('Estudo AWS', '19:30', '21:00', 'study', [2, 4], gAws); B('Simulado AWS', '09:00', '11:00', 'study', [6], gAws, aMock); B('Leitura', '22:00', '22:30', 'routine', [0, 1, 2, 3, 4, 5, 6]); B('Futebol', '14:00', '16:00', 'leisure', [6]); B('Corrida longa', '07:00', '08:00', 'exercise', [0], gRun);

    // finanças
    const m0 = addDays(t, -62).slice(0, 8);
    [['income', 4800, 'Salário', 'Salário', '05'], ['expense', 1350, 'Moradia', 'Aluguel', '10'], ['expense', 119.9, 'Saúde', 'Academia', '08'], ['expense', 21.9, 'Assinaturas', 'Streaming de música', '15']].forEach(([type, amount, category, description, d]) => db.prepare('INSERT INTO finance_recurring (id,user_id,type,amount,category,description,every,start_day) VALUES (?,?,?,?,?,?,?,?)').run(uid(), uidv, type, amount, category, description, 'month', m0 + d));
    const spend = [['Alimentação', 'Mercado', 180, 420], ['Alimentação', 'Almoço fora', 28, 55], ['Transporte', 'Combustível', 120, 220], ['Transporte', 'Aplicativo', 15, 40], ['Lazer', 'Cinema', 30, 70], ['Saúde', 'Farmácia', 25, 90], ['Roupas', 'Camiseta', 60, 140], ['Contas', 'Internet', 99, 99], ['Contas', 'Luz', 140, 210]];
    for (let i = 60; i >= 0; i -= 2) if (R() < .7) { const [c, d, a, b] = pick(spend); db.prepare('INSERT INTO finance_entries (id,user_id,type,amount,category,description,day) VALUES (?,?,?,?,?,?,?)').run(uid(), uidv, 'expense', Math.round((a + R() * (b - a)) * 100) / 100, c, d, addDays(t, -i)); }
    db.prepare('INSERT INTO finance_entries (id,user_id,type,amount,category,description,day) VALUES (?,?,?,?,?,?,?)').run(uid(), uidv, 'income', 650, 'Freela', 'Site de um cliente', addDays(t, -7));
    [['Viagem de fim de ano', 3000, 1250], ['Notebook novo', 5500, 800], ['Reserva de emergência', 10000, 4300]].forEach(([n, g, sv]) => db.prepare('INSERT INTO savings_goals (id,user_id,name,target,saved) VALUES (?,?,?,?,?)').run(uid(), uidv, n, g, sv));

    // semana atual + revisão da semana passada
    const ws = weekStart(t);
    db.prepare('INSERT INTO weekly_plans (user_id,week_start,priorities,focus) VALUES (?,?,?,?)').run(uidv, ws, JSON.stringify([gRun, gAws]), 'Constância no treino e 3 sessões de estudo.');
    db.prepare('INSERT INTO weekly_plans (user_id,week_start,priorities,focus,went_well,got_stuck,adjust,reviewed_at) VALUES (?,?,?,?,?,?,?,?)').run(uidv, addDays(ws, -7), JSON.stringify([gRun, gMoney]), 'Voltar a correr.', 'Corri 3 vezes e não pedi comida nenhuma vez.', 'Diário à noite: cheguei cansado demais.', 'Escrever o diário no almoço.', at(addDays(ws, -1), 20));
    xp(addDays(ws, -1), at(addDays(ws, -1), 20), E.RULES.weekly_review, 'Revisão semanal', 'goals', 'review:' + addDays(ws, -7));

    // vision board (frases e textos; imagens o usuário envia)
    const year = +t.slice(0, 4);
    [['quote', 'Constância', 'Somos o que fazemos repetidamente.', 'Will Durant', 'mind', null], ['text', 'Linha de chegada', 'Cruzar os 21 km inteiro, sorrindo e sem pressa.', '', 'health', gRun], ['text', 'Certificado na mão', 'Mostrar para mim que estudar à noite valeu cada minuto.', '', 'career', gAws], ['text', 'Paz no bolso', 'Seis meses de custo guardados. Escolher em vez de aceitar.', '', 'finance', gMoney], ['quote', 'Foco', 'Você tem poder sobre sua mente, não sobre os eventos.', 'Marco Aurélio', 'mind', null], ['text', 'Presença', 'Jantar com a família sem celular na mesa, toda semana.', '', 'relationships', null]]
      .forEach(([kind, title, text, author, area, goal], i) => db.prepare('INSERT INTO vision_items (id,user_id,kind,title,text,author,area,goal_id,year,position,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(uid(), uidv, kind, title, text, author, area, goal, year, i, Date.now()));

    // notas livres de exemplo (fictícias), ligadas a metas e à rotina
    const N = (title, folder, body, tags, links, pinned) => { const id = uid(); db.prepare('INSERT INTO notes (id,user_id,title,body,folder,tags,pinned,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)').run(id, uidv, title, body, folder, JSON.stringify(tags), pinned ? 1 : 0, Date.now() - 864e5 * (3 + Math.floor(R() * 20)), Date.now() - 864e5 * Math.floor(R() * 5)); links.forEach(([t, tid]) => db.prepare('INSERT INTO note_links (user_id,note_id,target_type,target_id) VALUES (?,?,?,?)').run(uidv, id, t, tid)); return id; };
    N('Planilha de corrida', 'Saúde', '## Semanas 1 a 4\n- Seg: 4 km leve\n- Qua: intervalado 6×400 m\n- Sex: 5 km contínuo\n- Dom: longão, +1 km por semana\n\n## Regras\n- [x] Aquecer 10 min\n- [ ] Alongar depois\n- [ ] Dormir antes das 23h na véspera do longão\n\nVer também [[Por que eu corro]].', ['corrida', 'treino'], [['goal', gRun]], true);
    N('Por que eu corro', 'Saúde', '> Correr é o único momento do dia em que eu não negocio comigo.\n\nComecei porque o médico pediu. Continuo porque é a prova diária de que eu cumpro o que combino comigo.', ['reflexão'], [['goal', gRun]]);
    N('Resumo: VPC e redes na AWS', 'Estudos', '## VPC\n- Sub-rede pública: tem rota para o **Internet Gateway**\n- Sub-rede privada: sai pela **NAT Gateway**\n\n| Recurso | Escopo |\n|---|---|\n| Security Group | instância, com estado |\n| NACL | sub-rede, sem estado |\n\nRevisar antes do [[Checklist da prova AWS]].', ['aws', 'resumo'], [['goal', gAws]]);
    N('Checklist da prova AWS', 'Estudos', '- [ ] Fazer os 3 simulados\n- [ ] Revisar IAM e políticas\n- [ ] Ler o guia do exame\n- [ ] Separar documento com foto', ['aws'], [['goal', gAws], ['goal_action', aMock]]);
    N('Ideias soltas', '', '- Livro: *Hábitos Atômicos*, reler o capítulo 3\n- Testar escrever o diário no almoço\n- Presente de aniversário da mãe: aula de cerâmica', ['ideias'], []);
    N('Compras do mês', 'Casa', '- [ ] Café\n- [ ] Aveia\n- [x] Detergente\n- [ ] Pilha AA', ['lista'], []);

    // curadoria de vídeos (a do projeto foco)
    VIDEOS.categories.forEach((c, i) => {
      const cid = uid(); db.prepare('INSERT INTO video_categories (id,user_id,name,position) VALUES (?,?,?,?)').run(cid, uidv, c.name, i);
      c.channels.forEach(chn => {
        const chid = uid(); db.prepare('INSERT INTO video_channels (id,user_id,category_id,name,youtube_channel_id) VALUES (?,?,?,?,?)').run(chid, uidv, cid, chn.name, chn.id);
        (VIDEOS.videos[chn.id] || []).forEach(v => db.prepare('INSERT OR IGNORE INTO videos (user_id,youtube_id,channel_id,title,channel_name,published_at) VALUES (?,?,?,?,?,?)').run(uidv, v.id, chid, v.title, chn.name, v.published));
        ((VIDEOS.shorts || {})[chn.id] || []).forEach(v => db.prepare('INSERT OR IGNORE INTO videos (user_id,youtube_id,channel_id,title,channel_name,published_at,is_short) VALUES (?,?,?,?,?,?,1)').run(uidv, v.id, chid, v.title, chn.name, v.published));
      });
    });
  })();
  if (isEn()) seedToEnglish(u);
  E.saveSettings(u);
  E.checkBadges({ u, xp: [], badges: [] });
}

module.exports = { seedDemo };
