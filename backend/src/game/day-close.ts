// Fechamento dos dias. Roda no começo de cada requisição com token: fecha os dias que passaram desde a última visita
// (perdas, sequência e escudos) e lança as contas recorrentes.
import type { Day, HabitDto } from '../../../shared/api.types.ts';
import { exists, insert, rowsOf, transaction, update } from '../db/db.ts';
import { addDays, diffDays, HOUR, parseDay, stepDate } from '../lib/dates.ts';
import { uid } from '../lib/util.ts';
import { isModuleOn } from './app-modules.ts';
import { RULES } from './catalog.ts';
import { allHabits, dayStatus } from './habits.ts';
import { saveUser, today, type User } from './user.ts';
import { addXp, type XpContext } from './xp.ts';

export function closeDays(user: User): void {
  const { settings } = user, now = today(user);
  if (!settings.last_closed_day) { // primeira visita: nada a fechar
    settings.last_closed_day = addDays(now, -1);
    settings.start_day ||= now;
    saveUser(user);
    return;
  }
  if (diffDays(settings.last_closed_day, now) > 1) {
    const context: XpContext = { user, events: [], badges: [], levelBefore: 0 }, habits = allHabits(user);
    transaction(() => {
      for (let day = addDays(settings.last_closed_day!, 1); diffDays(day, now) > 0; day = addDays(day, 1)) {
        closeDay(context, day, habits);
        settings.last_closed_day = day;
      }
      saveUser(user);
    });
  }
  runRecurring(user);
}

export function closeDay(context: XpContext, day: Day, habits: HabitDto[]): void {
  const { user } = context, { settings } = user, { streak } = settings, status = dayStatus(user, day, habits);
  const options = { day, ts: parseDay(day).getTime() + 10 * HOUR, silent: true };
  if (status.all_done) {
    streak.missed = false;
    streak.current++;
    streak.best = Math.max(streak.best, streak.current);
    if (streak.current % RULES.shield_every_days === 0 && streak.shields < RULES.shield_max) {
      streak.shields++;
      settings.shield_log.push({ day, type: 'earned' });
    }
  } else if (!status.rest_day) {
    addXp(context, RULES.checklist_incomplete, 'Checklist incompleto', 'basics', options);
    // Um dia ruim não apaga a sequência: ela só para de somar. Cai no segundo seguido, e aí o escudo ainda segura
    // (sem gamificação a pessoa não vê o escudo, então ele fica guardado).
    if (streak.missed && streak.current > 0) {
      if (streak.shields > 0 && settings.gamification) {
        streak.shields--;
        settings.shield_log.push({ day, type: 'used' });
      } else {
        addXp(context, RULES.streak_lost, 'Sequência zerada', 'basics', options);
        streak.current = 0;
      }
    }
    streak.missed = true;
  }
  const mustWrite = isModuleOn(user, 'diary') && !settings.paper_diary && settings.start_day && diffDays(settings.start_day, day) >= 0;
  if (mustWrite && !exists('SELECT 1 FROM diary_entries WHERE user_id=? AND day=?', user.id, day)) addXp(context, RULES.diary_missed, 'Diário não escrito', 'mind', options);
  settings.shield_log = settings.shield_log.slice(-60);
}

/** Lança as contas e receitas recorrentes que venceram até hoje. */
export function runRecurring(user: User): void {
  const now = today(user);
  for (const recurring of rowsOf('finance_recurring', user)) {
    const { id, type, amount, category, description, every } = recurring;
    let last = recurring.last_day, next = last ? stepDate(last, every) : recurring.start_day;
    for (let guard = 0; diffDays(next, now) >= 0 && guard < 500; guard++) {
      insert('finance_entries', { id: uid(), user_id: user.id, type, amount, category, description, day: next, recurring_id: id });
      last = next;
      next = stepDate(next, every);
    }
    if (last !== recurring.last_day) update('finance_recurring', id, { last_day: last });
  }
}
