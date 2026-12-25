// O que a pessoa de exemplo montou antes de começar: metas com plano de ação, hábitos, vícios e fichas de treino.
import type { ActionStatus, ExerciseDto } from '../../../shared/api.types.ts';
import { insert, json } from '../db/db.ts';
import type { GoalRow, HabitRow } from '../db/tables.ts';
import { RULES } from '../game/catalog.ts';
import { uid } from '../lib/util.ts';
import type { Demo } from './demo.ts';

export type Setup = ReturnType<typeof addSetup>;
export function addSetup(demo: Demo) {
  const goals = addGoals(demo);
  addHabits(demo, goals);
  return { goals, vices: addVices(demo), plans: addWorkoutPlans(demo) };
}

function addGoals(demo: Demo) {
  const { user, start } = demo, in_ = (days: number) => demo.daysFromNow(days), created_at = demo.at(start, 9);
  const goal = (fields: Partial<GoalRow>): string => {
    const id = uid();
    insert('goals', { id, user_id: user.id, status: 'active', created_at, ...fields });
    return id;
  };
  const action = (goal_id: string, position: number, title: string, how: string, dueIn: number, status: ActionStatus): string => {
    const id = uid(), doneDay = in_(-10 + position), doneAt = demo.at(doneDay, 18), done = status === 'done';
    insert('goal_actions', { id, user_id: user.id, goal_id, title, how, due_day: in_(dueIn), status, position, created_at, done_at: done ? doneAt : null });
    if (done) demo.xp(doneDay, doneAt, RULES.action_completed, 'Ação: ' + title, 'goals', 'action:' + id);
    return id;
  };

  const run = goal({
    title: 'Correr uma meia maratona', area: 'health', why: 'Provar para mim que consigo constância em algo difícil.', target_date: in_(200),
    metric_unit: 'km', metric_start: 3, metric_target: 21, metric_current: 8, obstacles: 'Preguiça de manhã e joelho reclamando.', short_term_benefits: 'Mais energia e sono melhor.',
    mid_term_benefits: 'Corpo mais forte e confiança.', if_then_plan: 'Se chover ou eu acordar sem vontade, faço 20 minutos de esteira e conto como vitória.', expected_feeling: 'Orgulho e leveza.',
  });
  action(run, 0, 'Comprar tênis de corrida', 'Loja especializada, até R$ 450', -12, 'done');
  const followPlan = action(run, 1, 'Seguir planilha de 3 treinos por semana', 'Seg, qua e sex de manhã', 30, 'doing');
  action(run, 2, 'Correr 10 km sem parar', 'Ritmo leve, sem relógio', 25, 'todo');
  action(run, 3, 'Inscrever na prova', 'Meia maratona da cidade', 60, 'todo');

  const aws = goal({
    title: 'Tirar a certificação AWS Solutions Architect', area: 'career', why: 'Abrir portas para vagas melhores e PJ.', target_date: in_(75), obstacles: 'Cansaço depois do trabalho.',
    short_term_benefits: 'Entender melhor o que já uso no trabalho.', mid_term_benefits: 'Salário maior e mais segurança.', if_then_plan: 'Se eu chegar exausto, faço só 15 minutos de flashcards.',
    expected_feeling: 'Alívio e confiança.',
  });
  action(aws, 0, 'Terminar o curso em vídeo', '2 módulos por semana', 20, 'doing');
  const mockExams = action(aws, 1, 'Fazer 3 simulados', 'Fim de semana, com cronômetro', 50, 'todo');
  action(aws, 2, 'Agendar a prova', 'Centro de provas perto de casa', 55, 'todo');
  action(aws, 3, 'Revisar anotações dos serviços principais', '', -5, 'done');

  const money = goal({
    title: 'Juntar a reserva de emergência', area: 'finance', why: 'Dormir tranquilo e não depender de ninguém num imprevisto.', target_date: in_(300),
    metric_unit: 'R$', metric_start: 0, metric_target: 10000, metric_current: 4300, obstacles: 'Compras por impulso no fim de semana.', short_term_benefits: 'Saber para onde vai o dinheiro.',
    mid_term_benefits: 'Liberdade para escolher trabalho.', if_then_plan: 'Se bater vontade de comprar algo, espero 48 horas antes.', expected_feeling: 'Segurança.',
  });
  action(money, 0, 'Automatizar R$ 600 por mês na caixinha', 'Dia 6, depois do salário', -20, 'done');
  action(money, 1, 'Cancelar assinaturas que não uso', '', 5, 'todo');

  const achievedDay = in_(-15), achieved_at = demo.at(achievedDay, 21);
  goal({
    title: 'Ler 12 livros no ano', area: 'learning', why: 'Pensar melhor e sair das telas.', metric_unit: 'livros', metric_start: 0, metric_target: 12, metric_current: 12,
    status: 'achieved', achieved_at, expected_feeling: 'Satisfação.',
  });
  demo.xp(achievedDay, achieved_at, RULES.goal_achieved, 'Meta alcançada: Ler 12 livros no ano', 'goals');
  return { run, aws, money, followPlan, mockExams };
}

function addHabits(demo: Demo, goals: { run: string; aws: string }): void {
  const habit = (fields: Partial<HabitRow>) => insert('habits', { id: uid(), user_id: demo.user.id, start_day: demo.start, created_at: demo.at(demo.start, 8), ...fields });
  habit({ label: 'Meditar 10 min', due_time: '09:00' });
  habit({ label: 'Treinar', frequency: 'weekdays', weekdays: '[1,3,5]', description: 'Ficha do dia na aba Treinos', goal_id: goals.run });
  habit({ label: 'Ler', type: 'number', goal: 20, unit: 'páginas' });
  habit({ label: 'Banho gelado' });
  habit({ label: 'Estudar AWS', frequency: 'times_per_week', times_per_week: 3, description: 'Curso Solutions Architect', goal_id: goals.aws });
  habit({ label: 'Dormir antes das 23h', due_time: '23:00' });
}

function addVices(demo: Demo) {
  const vice = (name: string, cleanDays: number, best_streak: number, plan?: string, focus = false): string => {
    const id = uid();
    insert('vices', { id, user_id: demo.user.id, name, clean_since: demo.at(demo.daysFromNow(-cleanDays), 21), best_streak, focus: focus ? 1 : 0, created_at: demo.at(demo.daysFromNow(-60), 20), plan });
    return id;
  };
  const apps = vice('Apps de namoro', 29, 29, 'Quando a vontade vier à noite, deixo o celular carregando na sala e ligo para alguém.', true);
  const scroll = vice('Scroll infinito', 9, 14, 'Depois das 22h o celular fica fora do quarto.'), sugar = vice('Doce depois do almoço', 4, 6), day = demo.daysFromNow(-29);
  insert('relapses', {
    id: uid(), user_id: demo.user.id, vice_id: apps, ts: demo.at(day, 21), trigger: 'Solidão', note: 'Domingo à noite, sozinho em casa.',
    lesson: 'Domingo à noite é o horário de risco: marcar algo com alguém.', reviewed_at: demo.at(day, 23),
  });
  return { apps, scroll, sugar };
}

export interface DemoPlan { id: string; name: string; minutes: number; exercises: ExerciseDto[] }
function addWorkoutPlans(demo: Demo): DemoPlan[] {
  const weight = (name: string, sets: number, reps: number, weight_kg: number, rir: number): ExerciseDto => ({ name, kind: 'weight', sets, reps, weight_kg, rir });
  const plan = (name: string, goal: string, minutes: number, rest_seconds: number, exercises: ExerciseDto[]): DemoPlan => {
    const id = uid();
    insert('workout_plans', { id, user_id: demo.user.id, name, goal, duration_minutes: minutes, rest_seconds, exercises: json(exercises) });
    return { id, name, minutes, exercises };
  };
  return [
    plan('Treino A · Peito e tríceps', 'Hipertrofia', 60, 90, [weight('Supino reto', 4, 10, 60, 2), weight('Supino inclinado halter', 3, 12, 24, 2), weight('Tríceps corda', 3, 12, 25, 1)]),
    plan('Treino B · Costas e bíceps', 'Hipertrofia', 60, 90, [weight('Puxada frontal', 4, 10, 55, 2), weight('Remada curvada', 3, 10, 50, 2), weight('Rosca direta', 3, 12, 14, 1)]),
    plan('Corrida leve', 'Meia maratona', 35, 0, [{ name: 'Corrida', kind: 'cardio', sets: 1, reps: 30, weight_kg: 0, rir: null }]),
  ];
}
