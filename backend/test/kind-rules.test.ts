// As regras que tratam bem um dia ruim: a sequência aguenta um dia incompleto, e atraso não conta para o pior lado.
import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.FORJA_DB = ':memory:'; // nunca o banco de verdade
const { insert } = await import('../src/db/db.ts');
const { closeDay, closeDays } = await import('../src/game/day-close.ts');
const { egoVotes } = await import('../src/game/egos.ts');
const { allHabits } = await import('../src/game/habits.ts');
const { loadUser, today } = await import('../src/game/user.ts');
const { progressOf, startXp } = await import('../src/game/xp.ts');
const { addDays } = await import('../src/lib/dates.ts');

let people = 0;
/** Uma pessoa com um hábito que vence todo dia. */
function person(settings: object = {}) {
  const id = `p${++people}`;
  insert('users', { id, email: `${id}@example.com`, name: 'Ana', password_hash: 'x', settings: JSON.stringify(settings), created_at: 1 });
  insert('habits', { id: `h-${id}`, user_id: id, label: 'Ler', start_day: '2026-01-01', due_time: '00:00', created_at: 1 });
  return loadUser(id)!;
}
/** Fecha dias seguidos a partir de 1º de março: "x" feito, "-" não feito. */
function live(user: ReturnType<typeof person>, days: string, from = '2026-03-01') {
  const xp = startXp(user), habits = allHabits(user);
  [...days].forEach((mark, index) => {
    const day = addDays(from, index);
    if (mark === 'x') insert('habit_logs', { user_id: user.id, habit_id: `h-${user.id}`, day, value: 1, ts: 1 });
    closeDay(xp, day, habits);
  });
  return progressOf(user).streak;
}

test('um dia incompleto não apaga a sequência, e o dia seguinte continua de onde parou', () => {
  const user = person(), after = live(user, 'xxx-');
  assert.deepEqual([after.current, after.best, after.at_risk], [3, 3, true]);
  const back = live(user, 'x', '2026-03-05');
  assert.deepEqual([back.current, back.at_risk], [4, false]);
});
test('dois dias incompletos seguidos zeram, e o recorde fica', () => {
  const { current, best, at_risk } = live(person(), 'xxx--');
  assert.deepEqual([current, best, at_risk], [0, 3, false]);
});
test('um dia ruim aqui e outro ali não somam', () => assert.equal(live(person(), 'xx-x-xx').current, 5));
test('dia sem nada para fazer não conta como falha nem perdoa a anterior', () => {
  const user = person(), xp = startXp(user), habits = allHabits(user);
  live(user, 'xx-');
  closeDay(xp, '2026-03-04', []); // nada vencia
  assert.equal(progressOf(user).streak.current, 2);
  closeDay(xp, '2026-03-05', habits);
  assert.equal(progressOf(user).streak.current, 0);
});
const pick = ({ current, shields }: { current: number; shields: number }) => [current, shields];
test('com gamificação, o escudo só é gasto quando a sequência cairia', () => {
  const user = person({ gamification: true });
  assert.deepEqual(pick(live(user, 'xxxxxxx-')), [7, 1]);
  assert.deepEqual(pick(live(user, '-', '2026-03-09')), [7, 0]);
  assert.deepEqual(pick(live(user, '-', '2026-03-10')), [0, 0]);
});
test('quem some por dias volta com a sequência em zero; quem falta um dia, não', () => {
  for (const [away, expected] of [[1, 5], [4, 0]] as const) {
    const user = person({ streak: { current: 5, best: 5, shields: 0 } }); // conta de antes desta regra: sem "missed"
    user.settings.last_closed_day = addDays(today(user), -1 - away);
    closeDays(user);
    assert.equal(progressOf(user).streak.current, expected, `${away} dia(s) fora`);
  }
});
test('hábito atrasado não vota no pior lado; recaída vota', () => {
  const user = person(), day = today(user);
  assert.equal(egoVotes(user, day).bad, 0);
  insert('vices', { id: 'v', user_id: user.id, name: 'Scroll', clean_since: 1, created_at: 1 });
  insert('relapses', { id: 'r', user_id: user.id, vice_id: 'v', ts: Date.now() });
  assert.deepEqual(egoVotes(user, day).votes.map(vote => vote.what), ['Recaída: Scroll']);
});
