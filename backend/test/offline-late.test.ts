// Feito sem internet num dia que já fechou: entra no histórico daquele dia, vale o XP do hábito e não refaz a sequência.
import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.FORJA_DB = ':memory:'; // nunca o banco de verdade
process.env.FORJA_LLM_KEY = '';
const { all, insert, update } = await import('../src/db/db.ts');
const { closeDays } = await import('../src/game/day-close.ts');
const { allHabits, isDone } = await import('../src/game/habits.ts');
const { loadUser, today } = await import('../src/game/user.ts');
const { progressOf, startXp } = await import('../src/game/xp.ts');
const { addDays } = await import('../src/lib/dates.ts');
const { applyChanges, offlineCopy } = await import('../src/modules/assistant/offline.service.ts');

let people = 0;
/** Fez tudo até anteontem e não marcou nada ontem. O dia de ontem já fechou. */
function person() {
  const id = `p${++people}`;
  insert('users', { id, email: `${id}@example.com`, name: 'Ana', password_hash: 'x', settings: '{}', created_at: 1 });
  const user = loadUser(id)!, now = today(user);
  user.settings.last_closed_day = addDays(now, -5);
  insert('habits', { id: `h-${user.id}`, user_id: user.id, label: 'Ler', start_day: addDays(now, -30), due_time: '00:00', created_at: 1 });
  for (const back of [4, 3, 2]) insert('habit_logs', { user_id: user.id, habit_id: `h-${user.id}`, day: addDays(now, -back), value: 1, ts: 1 });
  closeDays(user);
  return { user, now, yesterday: addDays(now, -1), habit_id: `h-${user.id}` };
}
const xpOf = (id: string, day: string) => all<{ amount: number; reason: string }>('SELECT amount, reason FROM xp_events WHERE user_id=? AND day=? ORDER BY reason', id, day);

test('feito ontem e mandado hoje: histórico e XP de ontem, uma vez só, com a sequência como estava', () => {
  const { user, yesterday, habit_id } = person(), before = progressOf(user).streak, xpBefore = xpOf(user.id, yesterday).length;
  const change = { id: 'aparelho-1', type: 'habit', habit_id, day: yesterday }, send = () => applyChanges(startXp(user), [change]).results[0]!.status;
  assert.equal(before.current, 3);
  assert.deepEqual([send(), send()], ['applied', 'already']);
  assert.ok(isDone(allHabits(user)[0]!, yesterday));
  assert.equal(xpOf(user.id, yesterday).length, xpBefore + 1);
  assert.deepEqual(progressOf(user).streak, before);
});
test('dia antigo demais, ou de antes de o hábito existir, não entra', () => {
  const { user, now, habit_id } = person(), on = (day: string) => applyChanges(startXp(user), [{ id: 'aparelho-2', type: 'habit', habit_id, day }]).results[0]!.status;
  assert.deepEqual([on(addDays(now, -8)), on(addDays(now, -40)), on(addDays(now, -7))], ['refused', 'refused', 'applied']);
});
test('relógio do aparelho adiantado: conta como hoje, e não como um dia que ainda não chegou', () => {
  const { user, now, habit_id } = person();
  assert.equal(applyChanges(startXp(user), [{ id: 'aparelho-3', type: 'habit', habit_id, day: addDays(now, 1) }]).results[0]!.status, 'applied');
  const habit = allHabits(user)[0]!;
  assert.deepEqual([isDone(habit, now), isDone(habit, addDays(now, 1))], [true, false]);
});
test('preparado quando só havia inglês: as palavras ainda vão, e o hábito conta como por preparar', () => {
  const { user, habit_id } = person();
  for (const [portuguese, untaught] of [[undefined, 1], [true, 0]] as const) {
    update('habits', habit_id, { said: JSON.stringify({ label: 'Ler', words: ['read'], portuguese }) });
    const copy = offlineCopy(startXp(user));
    assert.deepEqual([copy.habits[0]!.said, copy.untaught], [['read'], untaught]);
  }
});
