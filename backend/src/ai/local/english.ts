// O essencial para quem usa o app em inglês: roteiro, ajuda, lembretes, marcar hábito, resumo do dia, checklist e busca.
// O português (portuguese.ts) é o completo.
import { isModuleOn } from '../../game/app-modules.ts';
import { dayPlan } from '../day-plan.ts';
import { bullets, capitalize, listWith, withoutQuestionMark, type Intent, type Language, type LocalAnswer, type Outage, type Talk } from './intent.ts';

const list = listWith('and', count => `and ${count} more`);

const outageNotice = (outage: Outage): string => `${outage === 'credit' ? "I don't have my AI right now: its OpenRouter credit ran out. Until it's topped up," : "My AI didn't answer just now. Until it's back,"} I only understand simple requests, like "how's my day" or "remind me to pay the bill tomorrow".`;

const intents: Intent[] = [
  { id: 'greeting', pattern: /^(?:(?:hi+|hey+|hello|yo|sup|what'?s up|how are you(?: doing)?(?: today)?|how'?s it going|there|sigo)(?:[\s,.!?]+|$))+$/, answer: ({ outage }) =>
    ({ text: outage ? `Hi! ${outageNotice(outage)}` : "Hi! All good here. What do you need?", suggestions: ["How's my day?", 'Help'] }) },
  { id: 'guide', pattern: /\b(where (do|should) i start|how do i start|what (should|do) i do (now|today|first|next)|how does (this|the app|sigo) work|i'?m lost|guide me|next step|what'?s left (for )?today|today'?s plan|plan for today)\b/, answer: ({ user, voice }) => {
    const { items, next: nextKey } = dayPlan(user), missing = items.filter(item => item.done === false), next = missing.find(item => item.key === nextKey);
    if (!items.length) return { text: 'Sigo works as a chain: **identity → goals → action plan → actions in your routine and habits in your checklist**. Start in **Goals**: write who you want to be and one goal, then add habits in **Checklist** and blocks in **Routine**.' };
    if (!next) return { text: `Today's plan is all done (${items.length} of ${items.length}). Nice work.` };
    return { text: voice ? `Next up: ${next.detail}.` : `Today's plan, ${missing.length} left:\n${bullets(missing.map(item => capitalize(item.detail)))}\n\nStart with: **${next.detail}**.` };
  } },
  { id: 'help', pattern: /^(help|what can you do|commands|how do i use you)\b/, answer: ({ user, voice }) => {
    const examples = ['"How\'s my day?"', '"What\'s left on my checklist?"', '"Did workout"', '"What should I do now?"'];
    if (isModuleOn(user, 'assistant')) examples.push('"Remind me to pay the bill tomorrow at 9am"', '"My reminders"');
    if (voice) return { text: `You can ask me things like: ${list(examples.slice(0, 4).map(example => example.replace(/"/g, '')))}.` };
    return { text: `Without an AI connected, I understand a few commands and look things up in your data. Try:\n${bullets(examples)}\n\nTo chat freely, the server needs an AI connected.` };
  } },

  { id: 'reminder_list', module: 'assistant', pattern: /\b(my reminders|list (my )?reminders|what reminders|pending reminders|show reminders)\b/, answer: ({ use, voice }) => {
    const reminders = use('list_reminders');
    if (!reminders.length) return { text: "You don't have any pending reminders." };
    if (voice) return { text: `You have ${reminders.length} reminder${reminders.length > 1 ? 's' : ''}: ${list(reminders.map(({ text, when }) => `${text}, ${when}`), 4)}.` };
    return { text: `Your pending reminders:\n${bullets(reminders.map(({ text, when, overdue }) => `${overdue ? '⚠️ ' : ''}**${text}** · ${when}`))}` };
  } },
  { id: 'reminder_done', module: 'assistant', pattern: /^(?:complete|finish|done with|delete|remove|clear) (?:the )?reminder (?:to |about |for )?(.+)/, answer: ({ use }, [, reminder]) => {
    const done = use('complete_reminder', { reminder: reminder! });
    return { text: done.found ? `Done: "${done.text}" is off the list.` : `I couldn't find that reminder. Say "my reminders" to see the list.` };
  } },
  { id: 'reminder', module: 'assistant', pattern: /^(?:remind me|set (?:a )?reminder|add (?:a )?reminder|new reminder|reminder|don'?t let me forget)\s*(?:to |that |about |of |for |:|,)?\s*(.+)$/, answer: ({ use, said }, [, request]) => {
    const { id, text, due_at, when } = use('create_reminder', { text: said.replace(/^.*?(remind me|reminder|forget)\s*(to |that |about |of |for |:|,)?\s*/i, '') || request! });
    const reply = due_at ? `Got it. I'll remind you to "${text}" ${when}.` : `I added "${text}" to your reminders, with no time. Want a time? Say, for example, "remind me to ${text} tomorrow at 9am".`;
    return { text: reply, created: [{ type: 'reminder', id }] };
  } },
  { id: 'complete_habit', module: 'checklist', pattern: /^(?:i )?(?:did|done|finished|completed|check(?:ed)?(?: off)?|mark(?:ed)?)\s+(?:my |the )?(.+?)(?: as done| done)?$/, answer: ({ user, use }, [, habit]) => {
    const done = use('complete_habit', { habit: habit! }), { gamification } = user.settings;
    if (!done.found) return { text: `I couldn't find "${habit}" in your checklist. Your habits: ${list(done.habits, 8)}.` };
    if (done.already_done) return { text: `"${done.habit}" was already checked today.` };
    return { text: `Nice! Checked "${done.habit}"${gamification ? ' (+5 XP)' : ''}.${done.remaining > 0 ? ` ${done.remaining} left on today's checklist.` : ` Today's checklist is complete!${gamification ? ' Combo earned.' : ''}`}` };
  } },

  { id: 'today', pattern: /\b(how'?s my day|how is my day|my day|day summary|what do i have today|good morning|good afternoon|good evening|status)\b/, answer: ({ use, heard }) => {
    const { checklist: { pending, total }, routine, reminders, level, xp_today = 0, streak } = use('get_today'), [greeting] = heard.match(/good (morning|afternoon|evening)/) ?? [];
    const parts = [
      !total ? 'Nothing on your checklist today' : pending.length ? `On your checklist, ${pending.length} of ${total} left: ${list(pending, 4)}` : `Checklist complete (${total} of ${total})`,
      routine.now && `right now it's time for ${routine.now}`,
      routine.next && `next up is ${routine.next}`,
      reminders.length && `reminders: ${list(reminders.map(({ text, when }) => `${text} (${when})`), 3)}`,
      level ? `you're at level ${level}, with ${xp_today >= 0 ? '+' : ''}${xp_today} XP today and a ${streak}-day streak` : streak > 0 && `you're on a ${streak}-day streak`,
    ].filter(part => typeof part === 'string');
    return { text: `${greeting ? `${capitalize(greeting)}! ` : ''}${parts.map(capitalize).join('. ')}.`, suggestions: pending.slice(0, 1).map(habit => `Did ${habit}`) };
  } },
  { id: 'checklist', module: 'checklist', pattern: /\b(checklist|habits|what'?s left|tasks for today|today'?s tasks)\b/, answer: ({ use }) => {
    const habits = use('list_habits').filter(habit => habit.due_today), labels = (done: boolean) => habits.filter(habit => habit.done_today === done).map(habit => habit.label);
    const pending = labels(false), done = labels(true);
    if (!habits.length) return { text: 'Nothing on your checklist for today.' };
    if (!pending.length) return { text: `All done today: ${list(done, 6)}. 🔥` };
    return { text: `${pending.length} of ${habits.length} left: ${list(pending, 6)}.${done.length ? ` Already done: ${list(done, 4)}.` : ''}`, suggestions: pending.slice(0, 2).map(habit => `Did ${habit}`) };
  } },
];

function search({ use, voice, said }: Talk): LocalAnswer | null {
  const query = withoutQuestionMark(said), found = use('search_everything', { query });
  if (!found.length) return null;
  if (voice) return { text: `About ${query}, I found: ${list(found.map(item => item.title), 4)}.` };
  return { text: `About "${query}", I found:\n${bullets(found.map(({ title, snippet }) => `**${title}**${snippet ? `\n  > ${snippet}` : ''}`))}` };
}

export const english: Language = {
  intents, silence: 'Go ahead.',
  moduleOff: () => ({ text: "That screen is turned off, so I can't do that right now. You can turn it on in Profile → Modules." }),
  fallback: talk => {
    if (talk.outage) return { text: outageNotice(talk.outage), suggestions: ['Help', "How's my day?"] };
    const found = search(talk);
    if (found) return { text: `I didn't quite get that, but I found this in your data.\n\n${found.text}` };
    return { text: `I can't answer that yet. ${talk.voice ? 'Say "help" to hear examples.' : 'Type **help** to see what I understand without an AI connected.'}`, suggestions: ['Help'] };
  },
  attachmentsSaved: names => {
    const one = names.length === 1;
    return `I got ${one ? 'the attachment' : `${names.length} attachments`} (${names.slice(0, 4).join(', ')}) and saved ${one ? 'it' : 'them'} in this conversation. Reading files and images will work once an AI is connected.`;
  },
};
