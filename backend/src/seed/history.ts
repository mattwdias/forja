// Os 34 dias que passaram, um a um, com as mesmas regras do jogo: XP, combo, sequência e perdas.
// Mudou a ordem dos sorteios (demo.random)? Os dados de exemplo mudam todos.
import type { Day, HabitDto } from '../../../shared/api.types.ts';
import { insert, json } from '../db/db.ts';
import { CHALLENGES, CHANNELING_ACTIONS, RULES } from '../game/catalog.ts';
import { closeDay } from '../game/day-close.ts';
import { activeHabits, dayStatus, isDue } from '../game/habits.ts';
import { startXp } from '../game/xp.ts';
import { diffDays, HOUR, weekday } from '../lib/dates.ts';
import { sum, uid } from '../lib/util.ts';
import { DAYS, type Demo } from './demo.ts';
import type { Setup } from './setup.ts';

const DIARY = [
  'Dia puxado no trabalho, mas consegui manter o treino. Senti a cabeça mais leve depois.', 'Acordei sem vontade, fiz a meditação mesmo assim e o dia andou. Começar é o mais difícil.',
  'Conversei com meu irmão depois de muito tempo. Quero fazer isso mais vezes.', 'Bati a meta de leitura. Estou dormindo melhor sem celular.',
  'Quase caí no scroll de novo à noite. Coloquei o celular na sala e funcionou.', 'Reunião difícil, mas falei o que precisava. Fiquei orgulhoso de não ter fugido.',
  'Dia tranquilo. Organizei a semana e cozinhei em vez de pedir comida.', 'Treino de perna destruidor. Amanhã vai doer, mas valeu.',
];
const GRATITUDE = ['Saúde', 'Minha família', 'Café com calma', 'Ter um emprego', 'Treino bom', 'Dormir bem', 'Um amigo que ligou', 'Sol de manhã', 'Comida boa', 'Tempo para estudar'];
const MILESTONES = ['Primeira vez correndo 5 km sem parar', 'Pedi feedback ao chefe', 'Terminei um livro inteiro', 'Primeira aula de natação', 'Falei em público sem travar'];
const GOOD_DAYS = 9; // nos últimos dias, fez tudo

export function simulateDays(demo: Demo, setup: Setup): void {
  const { user } = demo, habits = activeHabits(user), xp = startXp(user), challenge = startChallenge(demo), logWorkout = workoutLogger(demo, setup.plans);
  for (let ago = DAYS; ago >= 1; ago--) {
    const day = demo.daysFromNow(-ago), isGood = ago <= GOOD_DAYS;
    habits.forEach(habit => checkHabit(demo, habit, day, isGood));
    if (dayStatus(user, day, habits).all_done) {
      insert('combos', { user_id: user.id, day });
      demo.xp(day, demo.at(day, 21), RULES.daily_combo, 'Combo do dia: checklist completo', 'basics', 'combo:' + day);
    }
    if (isGood || demo.chance(0.62)) writeDiary(demo, day);
    if (demo.chance(0.75)) reflect(demo, day);
    if (demo.chance(0.22)) channel(demo, setup.vices, day);
    if ([1, 3, 5].includes(weekday(day)) && demo.chance(0.85)) logWorkout(day);
    challenge.live(day);
    if (ago === 9) relapse(demo, setup.vices.scroll, day);
    if (ago === 4) sugarRelapse(demo, setup.vices.sugar, day);
    closeDay(xp, day, habits);
    user.settings.last_closed_day = day;
  }
  challenge.save();
  startToday(demo, habits);
}

function checkHabit(demo: Demo, habit: HabitDto, day: Day, isGood: boolean): void {
  const isPlanned = isDue(habit, day) || (habit.frequency === 'times_per_week' && [2, 4, 6].includes(weekday(day)));
  if (!isPlanned || !(isGood || demo.chance(0.78))) return;
  const hour = habit.due_time === '09:00' ? 7 : demo.between(8, 13), ts = demo.at(day, hour, demo.between(0, 59));
  insert('habit_logs', { user_id: demo.user.id, habit_id: habit.id, day, value: habit.type === 'number' ? demo.between(habit.goal ?? 0, 8) : 1, ts });
  demo.xp(day, ts, RULES.habit_checked, habit.label, 'basics', `habit:${habit.id}:${day}`);
}
function writeDiary(demo: Demo, day: Day): void {
  const { emotions } = demo.user.settings, updated_at = demo.at(day, 22, 15);
  const felt = [demo.pick(emotions.cultivate), demo.chance(0.4) && demo.pick(emotions.observe), demo.chance(0.12) && demo.pick(emotions.reduce)].filter(emotion => typeof emotion === 'string');
  insert('diary_entries', {
    user_id: demo.user.id, day, text: demo.pick(DIARY), gratitude: json([demo.pick(GRATITUDE), demo.pick(GRATITUDE), demo.pick(GRATITUDE)]),
    milestone: demo.chance(0.3) ? demo.pick(MILESTONES) : '', emotions: json(felt), updated_at,
  });
  demo.xp(day, updated_at, RULES.diary_written, 'Escreveu no diário', 'mind', 'diary:' + day);
}
function reflect(demo: Demo, day: Day): void {
  insert('ego_reflections', { user_id: demo.user.id, day, winner: demo.chance(0.78) ? 'good' : 'bad' });
  demo.xp(day, demo.at(day, 22, 30), RULES.ego_reflection, 'Reflexão do dia', 'egos', 'reflection:' + day);
}
function channel(demo: Demo, vices: Setup['vices'], day: Day): void {
  const ts = demo.at(day, demo.between(15, 7));
  insert('channelings', {
    id: uid(), user_id: demo.user.id, ts, breathing_minutes: demo.pick([3, 5, 10]), urge_before: demo.between(6, 4), urge_after: demo.between(2, 3),
    reason: 'Quero chegar nos 90 dias', action: demo.pick(CHANNELING_ACTIONS), vice_id: demo.chance(0.6) ? vices.apps : vices.scroll,
  });
  demo.xp(day, ts, RULES.first_channeling_of_day, 'Canalização', 'channeling');
}

/** Uma ficha por vez, em rodízio, com 2,5 kg a mais a cada volta. */
function workoutLogger(demo: Demo, plans: Setup['plans']): (day: Day) => void {
  let count = 0;
  return day => {
    const plan = plans[count % plans.length]!, extra = Math.floor(count / plans.length) * 2.5, ts = demo.at(day, 6, 40);
    const sets = plan.exercises.flatMap(({ name, kind, sets, reps, weight_kg }) =>
      Array.from({ length: sets }, () => ({ exercise: name, weight_kg: kind === 'weight' ? weight_kg + extra : 0, reps, done: true })));
    insert('workout_sessions', {
      id: uid(), user_id: demo.user.id, plan_id: plan.id, name: plan.name, ts, day, duration_minutes: demo.between(plan.minutes - 5, 12), sets: json(sets), volume_kg: sum(sets.map(set => set.weight_kg * set.reps)),
    });
    demo.xp(day, ts, RULES.workout_logged, 'Treino: ' + plan.name, 'workout');
    count++;
  };
}

function startChallenge(demo: Demo) {
  const id = uid(), { slug, rules } = CHALLENGES.find(challenge => challenge.slug === 'screen-fast')!, start_day = demo.daysFromNow(-6), checks: Record<Day, boolean[]> = {};
  return {
    live(day: Day): void {
      if (diffDays(start_day, day) < 0) return;
      const keptAll = demo.chance(0.85);
      checks[day] = rules.map(() => keptAll || demo.chance(0.6));
      if (keptAll) demo.xp(day, demo.at(day, 21, 50), RULES.challenge_day_completed, 'Dia de desafio cumprido', 'challenge', `challenge:${id}:${day}`);
    },
    save: () => insert('challenges', { id, user_id: demo.user.id, slug, start_day, checks: json(checks) }),
  };
}

function relapse(demo: Demo, vice_id: string, day: Day): void {
  const ts = demo.at(day, 23, 10), reviewed_at = ts + HOUR;
  insert('relapses', { id: uid(), user_id: demo.user.id, vice_id, ts, trigger: 'Tédio', note: 'Fiquei 1h no vídeo curto antes de dormir.', lesson: 'Celular carregando fora do quarto.', reviewed_at });
  demo.xp(day, ts, RULES.relapse, 'Recaída: Scroll infinito', 'basics');
  demo.xp(day, reviewed_at, RULES.relapse_reviewed, 'Revisou a recaída', 'basics');
}
function sugarRelapse(demo: Demo, vice_id: string, day: Day): void {
  const ts = demo.at(day, 14, 5);
  insert('relapses', { id: uid(), user_id: demo.user.id, vice_id, ts, trigger: 'Ansiedade' });
  demo.xp(day, ts, RULES.relapse, 'Recaída: Doce depois do almoço', 'basics');
}

/** Começo do dia de hoje: dois hábitos feitos e a leitura pela metade. */
function startToday(demo: Demo, [meditate, , read, coldShower]: HabitDto[]): void {
  const { user, today } = demo, now = Date.now();
  [meditate!, coldShower!].forEach((habit, index) => {
    const ts = now - (5 - index) * HOUR;
    insert('habit_logs', { user_id: user.id, habit_id: habit.id, day: today, value: 1, ts });
    demo.xp(today, ts, RULES.habit_checked, habit.label, 'basics', `habit:${habit.id}:${today}`);
  });
  insert('habit_logs', { user_id: user.id, habit_id: read!.id, day: today, value: 8, ts: now });
}
