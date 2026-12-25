// Cérebro local em inglês (sem IA): o essencial para quem usa o app em inglês — roteiro, ajuda, lembretes,
// marcar hábito, resumo do dia, checklist e busca. As mesmas ferramentas do brain-local.js (que é o completo, em português).
const E = require('../engine');
const guia = require('./guia');

const list = (arr, max = 5) => { const a = arr.slice(0, max); const s = a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; return arr.length > max ? `${s} (and ${arr.length - max} more)` : s; };
const bullets = arr => arr.map(x => `- ${x}`).join('\n');
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;

const INTENTS = [
  { id: 'guide', re: /\b(where (do|should) i start|how do i start|what (should|do) i do (now|today|first|next)|how does (this|the app|sigo) work|i'?m lost|guide me|next step|what'?s left (for )?today|today'?s plan|plan for today)\b/, go: c => {
    const r = guia.roteiro(c.u), falta = r.items.filter(i => i.done === false);
    if (!r.items.length) return { text: "Sigo works as a chain: **identity → goals → action plan → actions in your routine and habits in your checklist**. Start in **Goals**: write who you want to be and one goal, then add habits in **Checklist** and blocks in **Routine**." };
    if (!falta.length) return { text: `Today's plan is all done (${r.items.length} of ${r.items.length}). Nice work.` };
    const next = falta.find(i => i.key === r.next) || falta[0];
    return { text: c.voice ? `Next up: ${next.detail}.` : `Today's plan, ${falta.length} left:\n${bullets(falta.map(i => cap(i.detail)))}\n\nStart with: **${next.detail}**.` };
  } },
  { id: 'help', re: /^(help|what can you do|commands|how do i use you)\b/, go: c => helpText(c) },
  { id: 'reminder_list', re: /\b(my reminders|list (my )?reminders|what reminders|pending reminders|show reminders)\b/, module: 'assistant', go: c => {
    const r = c.call('list_reminders');
    if (!r.length) return { text: "You don't have any pending reminders." };
    return { text: c.voice ? `You have ${r.length} reminder${r.length > 1 ? 's' : ''}: ${list(r.map(x => `${x.text}, ${x.when}`), 4)}.` : `Your pending reminders:\n${bullets(r.map(x => `${x.overdue ? '⚠️ ' : ''}**${x.text}** · ${x.when}`))}` };
  } },
  { id: 'reminder_done', re: /^(?:complete|finish|done with|delete|remove|clear) (?:the )?reminder (?:to |about |for )?(.+)/, module: 'assistant', go: (c, m) => {
    const r = c.call('complete_reminder', { reminder: m[1] });
    return { text: r.found ? `Done: "${r.text}" is off the list.` : `I couldn't find that reminder. Say "my reminders" to see the list.` };
  } },
  { id: 'reminder', re: /^(?:remind me|set (?:a )?reminder|add (?:a )?reminder|new reminder|reminder|don'?t let me forget)\s*(?:to |that |about |of |for |:|,)?\s*(.+)$/, module: 'assistant', go: (c, m) => {
    const raw = c.original.replace(/^.*?(remind me|reminder|forget)\s*(to |that |about |of |for |:|,)?\s*/i, '') || m[1];
    const r = c.call('create_reminder', { text: raw });
    if (!r.text) return { text: 'What should I remind you about?' };
    return { text: r.due_at ? `Got it. I'll remind you to "${r.text}" ${r.when}.` : `I added "${r.text}" to your reminders, with no time. Want a time? Say, for example, "remind me to ${r.text} tomorrow at 9am".`, created: [{ type: 'reminder', id: r.id }] };
  } },
  { id: 'complete_habit', re: /^(?:i )?(?:did|done|finished|completed|check(?:ed)?(?: off)?|mark(?:ed)?)\s+(?:my |the )?(.+?)(?: as done| done)?$/, module: 'checklist', go: (c, m) => {
    const r = c.call('complete_habit', { habit: m[1] });
    if (!r.found) return { text: `I couldn't find "${m[1]}" in your checklist. Your habits: ${list(r.habits, 8)}.` };
    if (r.already_done) return { text: `"${r.habit}" was already checked today.` };
    return { text: `Nice! Checked "${r.habit}" (+5 XP).${r.remaining > 0 ? ` ${r.remaining} left on today's checklist.` : " Today's checklist is complete! Combo earned."}` };
  } },
  { id: 'today', re: /\b(how'?s my day|how is my day|my day|day summary|what do i have today|good morning|good afternoon|good evening|status)\b/, go: c => {
    const d = c.call('get_today'), parts = [];
    const greet = /good morning/.test(c.n) ? 'Good morning! ' : /good afternoon/.test(c.n) ? 'Good afternoon! ' : /good evening/.test(c.n) ? 'Good evening! ' : '';
    if (d.checklist.total) parts.push(d.checklist.pending.length ? `On your checklist, ${d.checklist.pending.length} of ${d.checklist.total} left: ${list(d.checklist.pending, 4)}` : `Checklist complete (${d.checklist.total} of ${d.checklist.total})`);
    else parts.push('Nothing on your checklist today');
    if (d.routine.now) parts.push(`right now it's time for ${d.routine.now}`);
    if (d.routine.next) parts.push(`next up is ${d.routine.next}`);
    if (d.reminders.length) parts.push(`reminders: ${list(d.reminders.map(r => `${r.text} (${r.when})`), 3)}`);
    parts.push(`you're at level ${d.level}, with ${d.xp_today >= 0 ? '+' : ''}${d.xp_today} XP today and a ${d.streak}-day streak`);
    return { text: greet + parts.map(cap).join('. ') + '.', suggestions: d.checklist.pending.length ? [`Did ${d.checklist.pending[0]}`] : [] };
  } },
  { id: 'checklist', re: /\b(checklist|habits|what'?s left|tasks for today|today'?s tasks)\b/, module: 'checklist', go: c => {
    const hs = c.call('list_habits').filter(h => h.due_today), p = hs.filter(h => !h.done_today), d = hs.filter(h => h.done_today);
    if (!hs.length) return { text: 'Nothing on your checklist for today.' };
    return { text: p.length ? `${p.length} of ${hs.length} left: ${list(p.map(h => h.label), 6)}.${d.length ? ` Already done: ${list(d.map(h => h.label), 4)}.` : ''}` : `All done today: ${list(d.map(h => h.label), 6)}. 🔥`, suggestions: p.slice(0, 2).map(h => `Did ${h.label}`) };
  } },
];

function helpText(c) {
  const on = id => E.moduleOn(c.u, id), ex = ['"How\'s my day?"', '"What\'s left on my checklist?"', '"Did workout"', '"What should I do now?"'];
  if (on('assistant')) ex.push('"Remind me to pay the bill tomorrow at 9am"', '"My reminders"');
  return { text: c.voice ? `You can ask me things like: ${list(ex.slice(0, 4).map(x => x.replace(/"/g, '')))}.` : `Without an AI connected, I understand a few commands and look things up in your data. Try:\n${bullets(ex)}\n\nTo chat freely, the server needs an AI connected.` };
}
function searchReply(c, q) {
  q = q.replace(/\?$/, '').trim();
  const r = c.call('search_everything', { query: q });
  if (!r.length) return null;
  if (c.voice) return { text: `About ${q}, I found: ${list(r.map(x => x.title), 4)}.` };
  return { text: `About "${q}", I found:\n${bullets(r.map(x => `**${x.title}**${x.snippet ? `\n  > ${x.snippet}` : ''}`))}` };
}

function thinkEn(c) {
  const { u, n, voice, original, used } = c;
  if (!n) return { text: 'Go ahead.', tools: [] };
  let off = null;
  for (const it of INTENTS) {
    const m = it.re.exec(n); if (!m) continue;
    if (it.module && !E.moduleOn(u, it.module)) { off = off || it.module; continue; }
    const out = it.go(c, m); if (out) return { suggestions: [], created: [], links: [], ...out, intent: it.id, tools: used };
  }
  if (off) return { intent: 'module_off', text: 'That screen is turned off, so I can\'t do that right now. You can turn it on in Profile → Modules.', suggestions: [], created: [], links: [], tools: used };
  const r = searchReply(c, original);
  return { intent: 'fallback', text: r ? `I didn't quite get that, but I found this in your data.\n\n${r.text}` : `I can't answer that yet. ${voice ? 'Say "help" to hear examples.' : 'Type **help** to see what I understand without an AI connected.'}`, suggestions: r ? [] : ['Help'], created: [], links: [], tools: used };
}

module.exports = { thinkEn };
