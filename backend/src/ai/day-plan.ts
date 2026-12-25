// Roteiro do dia: o que se faz todo dia (Checklist, ações de metas com prazo até hoje, Diário, a Rotina de agora e a
// revisão de recaída que vence em 24 h), em ordem de horário, com feito ou não feito conferido nos dados.
// A lista sai daqui, nunca do modelo: a IA só conduz (diz o próximo, oferece fazer, passa para o seguinte).
import { all, exists, value } from '../db/db.ts';
import { isModuleOn } from '../game/app-modules.ts';
import { dayStatus, isDone } from '../game/habits.ts';
import { today, type User } from '../game/user.ts';
import { DAY, nowHM } from '../lib/dates.ts';
import { tr } from '../lib/lang.ts';
import { blocksOn } from '../modules/routine/routine.service.ts';

type Moment = 'manha' | 'dia' | 'noite';
const MOMENTS: Moment[] = ['manha', 'dia', 'noite'];
export interface PlanItem {
  key: string; label: string; when: Moment; detail: string; short: string;
  /** true feito, false falta, null sem como conferir (aparece, mas não conta no que falta) */
  done: boolean | null;
}
export interface DayPlan {
  day: string; now: string; items: PlanItem[]; pending: number; next: string | null;
  routine: { now: { name: string; end: string } | null; next: { name: string; start: string } | null };
}

export function dayPlan(user: User): DayPlan {
  const day = today(user), now = nowHM(user.settings.timezone);
  const items = [checklistItem(user, day), goalsItem(user, day), relapseItem(user), diaryItem(user, day)].filter(item => item !== null)
    .sort((a, b) => MOMENTS.indexOf(a.when) - MOMENTS.indexOf(b.when)); // no mesmo horário, fica a ordem acima
  const missing = items.filter(item => item.done === false);
  // os da noite só passam na frente depois das 18h ou quando não sobra outro
  const next = missing.find(item => item.when !== 'noite' || now >= EVENING) ?? missing[0];
  const blocks = isModuleOn(user, 'routine') ? blocksOn(user, day) : [];
  const current = blocks.find(block => block.start <= now && now < block.end), upcoming = blocks.find(block => block.start > now);
  return {
    day, now, items, pending: missing.length, next: next?.key ?? null,
    routine: { now: current ? { name: current.name, end: current.end } : null, next: upcoming ? { name: upcoming.name, start: upcoming.start } : null },
  };
}
const EVENING = '18:00';

/* ---------- os itens ---------- */
function checklistItem(user: User, day: string): PlanItem | null {
  if (!isModuleOn(user, 'checklist')) return null;
  const { due, total } = dayStatus(user, day), pending = due.filter(habit => !isDone(habit, day)).map(habit => habit.label), count = pending.length;
  if (!total) return null;
  const short = tr(`marcar ${count} ${count === 1 ? 'hábito' : 'hábitos'}`, `check off ${count} ${count === 1 ? 'habit' : 'habits'}`);
  const allDone = tr(`os ${total} hábitos de hoje feitos`, `all ${total} of today's habits done`);
  return { key: 'checklist', label: 'Checklist', when: 'dia', done: !count, detail: count ? `${short}: ${pending.slice(0, 4).join(', ')}` : allDone, short };
}
function goalsItem(user: User, day: string): PlanItem | null {
  if (!isModuleOn(user, 'goals')) return null;
  const due = all<{ title: string; goal: string }>(
    `SELECT a.title, g.title goal FROM goal_actions a JOIN goals g ON g.id=a.goal_id
     WHERE a.user_id=? AND a.status!='done' AND a.due_day<=? AND g.status='active' ORDER BY a.due_day, a.position`, user.id, day);
  const count = due.length, list = due.slice(0, 3).map(action => `${action.title} (${action.goal})`).join('; ');
  return count ? {
    key: 'goals', label: tr('Metas', 'Goals'), when: 'manha', done: false,
    detail: tr(`concluir ${count === 1 ? 'a ação' : `${count} ações`}: `, `finish ${count === 1 ? 'the action' : `${count} actions`}: `) + list,
    short: tr(`concluir ${count === 1 ? 'uma ação' : `${count} ações`} das metas`, `finish ${count === 1 ? 'a goal action' : `${count} goal actions`}`),
  } : null;
}
function relapseItem(user: User): PlanItem | null {
  const vice = isModuleOn(user, 'vices') && value<string>(
    'SELECT v.name FROM relapses r JOIN vices v ON v.id=r.vice_id WHERE r.user_id=? AND r.reviewed_at IS NULL AND r.ts>? ORDER BY r.ts DESC LIMIT 1', user.id, Date.now() - DAY);
  return vice ? {
    key: 'vices', label: tr('Vícios', 'Vices'), when: 'dia', done: false,
    detail: tr(`revisar a recaída de ${vice} (prazo de 24 h)`, `review the ${vice} relapse (within 24 h)`), short: tr('revisar a recaída', 'review the relapse'),
  } : null;
}
function diaryItem(user: User, day: string): PlanItem | null {
  if (!isModuleOn(user, 'diary')) return null;
  const written = wroteDiary(user, day), onPaper = user.settings.paper_diary;
  return {
    key: 'diary', label: tr('Diário', 'Journal'), when: 'noite', done: onPaper ? null : written, short: tr('o diário', 'the journal'),
    detail: onPaper ? tr('escrever o diário no caderno', 'write the journal in your notebook') : written ? tr('diário de hoje escrito', "today's journal written") : tr('escrever o diário de hoje', "write today's journal"),
  };
}
export const wroteDiary = (user: User, day: string): boolean => exists("SELECT 1 FROM diary_entries WHERE user_id=? AND day=? AND text!=''", user.id, day);

/* ---------- abertura do dia ---------- */
/** A frase com que o Sigo abre o dia, sem chamar a IA: rápida, de graça e exata. */
export function opening(user: User): { text: string; suggestions: string[] } {
  const { now, items, next, routine } = dayPlan(user), [name] = user.name.split(' ');
  const hello = now < '12:00' ? tr('Bom dia', 'Good morning') : now < EVENING ? tr('Boa tarde', 'Good afternoon') : tr('Boa noite', 'Good evening');
  const greeting = `${hello}${name ? `, ${name}` : ''}!`, missing = items.filter(item => item.done === false), done = items.filter(item => item.done).length;
  if (!items.length) return {
    text: `${greeting} ${tr('Ainda não tem nada para hoje no roteiro: monte hábitos no Checklist, blocos na Rotina ou ações com data nas Metas, e eu te guio por eles.',
      "There's nothing on today's plan yet: set up habits in Checklist, blocks in Routine or dated actions in Goals, and I'll guide you through them.")}`,
    suggestions: [tr('O que eu faço hoje?', 'What should I do today?')],
  };
  if (!missing.length) {
    const count = done ? tr(` (${done} de ${items.length} feitos)`, ` (${done} of ${items.length} done)`) : '';
    const then = routine.next ? tr(`Na rotina, às ${routine.next.start}: ${routine.next.name}.`, `Next on your routine, at ${routine.next.start}: ${routine.next.name}.`) : tr('Bom trabalho.', 'Great work.');
    return { text: `${greeting} ${tr('Seu roteiro de hoje está em dia', "Today's plan is all done")}${count}. ${then}`, suggestions: [tr('O que mais posso fazer hoje?', 'What else can I do today?')] };
  }
  const list = missing.map(item => item.short + (item.when === 'noite' && now < EVENING ? tr(' (à noite)', ' (tonight)') : '')), last = list.pop()!;
  const everything = list.length ? `${list.join(', ')} ${tr('e', 'and')} ${last}` : last, first = missing.find(item => item.key === next)!, count = missing.length;
  return {
    text: tr(`${greeting} Roteiro de hoje: ${count === 1 ? 'falta 1 coisa' : `faltam ${count} coisas`}: ${everything}. Primeiro: ${first.detail}. Vamos?`,
      `${greeting} Today's plan: ${count === 1 ? '1 thing left' : `${count} things left`}: ${everything}. First: ${first.detail}. Shall we?`),
    suggestions: tr(['Bora', 'Agora não'], ["Let's go", 'Not now']),
  };
}
