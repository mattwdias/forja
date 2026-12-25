// Entende datas e horas faladas em português ("amanhã às 10h", "sexta de manhã", "daqui a 20 minutos") e em inglês
// ("tomorrow at 10am", "friday morning", "in 20 minutes"). Só a ordem de 12/05 depende da língua do app (lang.js).
// e devolve o instante (epoch ms) no fuso do usuário, junto com o texto sem o trecho de data.
const { dayKey, nowHM, addDays, weekday } = require('../util');
const { isEn } = require('../lang');

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const WEEKDAYS = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
const WEEKDAYS_EN = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
const MONTHS_EN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const MONTHS = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };
const NUM_EN = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40 };
const NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, meia: 0.5 };
const num = s => (s in NUM ? NUM[s] : s in NUM_EN ? NUM_EN[s] : Number(String(s).replace(',', '.')));

// quanto o fuso está à frente do UTC (ms) num dado instante
function tzOffset(tz, ts) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(ts)).map(x => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(ts / 1000) * 1000;
}
// "2026-12-13" + "10:30" no fuso → epoch ms
function localToEpoch(tz, day, hm) {
  const [y, m, d] = day.split('-').map(Number), [h, mi] = hm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let ts = guess - tzOffset(tz, guess);
  ts = guess - tzOffset(tz, ts); // ajuste fino perto de troca de horário
  return ts;
}
const pad = n => String(n).padStart(2, '0');

/**
 * parseWhen("me lembra de ligar pro dentista amanhã às 10h", "America/Sao_Paulo")
 * → { due_at, day, time, text: "ligar pro dentista", matched: "amanhã às 10h" } ou { due_at: null, text }
 */
function parseWhen(input, tz, now = Date.now()) {
  const original = String(input || '').normalize('NFC');
  const n = norm(original);
  const today = dayKey(tz, new Date(now));
  const cut = []; // trechos [ini, fim] reconhecidos, para tirar do texto
  const take = (re, fn) => { const m = re.exec(n); if (m) { cut.push([m.index, m.index + m[0].length]); fn(m); return true; } return false; };
  let day = null, time = null, relMs = null;

  // daqui a / em N minutos|horas|dias
  take(/\b(?:daqui a|daqui|em|dentro de)\s+(\d+(?:[.,]\d+)?|um|uma|dois|duas|tres|quatro|cinco|dez|quinze|vinte|trinta|quarenta|meia)\s*(minutos?|min|horas?|h|dias?)\b/, m => {
    const v = num(m[1]), u = m[2];
    if (/^d/.test(u)) day = addDays(today, Math.round(v)); else relMs = v * (/^h/.test(u) ? 3600e3 : 60e3);
  });
  if (relMs == null && !day) take(/\b(?:daqui a|em)\s+meia\s*hora\b/, () => { relMs = 30 * 60e3; });
  // inglês: in N minutes|hours|days, in half an hour
  if (relMs == null && !day) take(/\b(?:in|within)\s+(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|ten|fifteen|twenty|thirty|forty)\s*(minutes?|mins?|hours?|hrs?|h|days?)\b/, m => {
    const v = num(m[1]), u = m[2];
    if (/^d/.test(u)) day = addDays(today, Math.round(v)); else relMs = v * (/^h/.test(u) ? 3600e3 : 60e3);
  });
  if (relMs == null && !day) take(/\bin\s+(?:a\s+)?half\s+(?:an\s+)?hour\b/, () => { relMs = 30 * 60e3; });
  let tonight = false;

  // dia
  // inglês: 12/25 é mês/dia; o resto (tomorrow, friday, December 25) não colide com o português
  const usDate = re => take(re, m => {
    let y = m[3] ? +m[3] : +today.slice(0, 4); if (y < 100) y += 2000;
    day = `${y}-${pad(+m[1])}-${pad(+m[2])}`; if (!m[3] && day < today) day = `${y + 1}-${pad(+m[1])}-${pad(+m[2])}`;
  });
  if (!day && relMs == null) {
    take(/\b(?:the )?day after tomorrow\b/, () => { day = addDays(today, 2); }) ||
    take(/\btomorrow\b/, () => { day = addDays(today, 1); }) ||
    take(/\btoday\b/, () => { day = today; }) ||
    take(/\btonight\b/, () => { day = today; tonight = true; }) ||
    take(/\b(?:on |this |next |this coming )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/, m => {
      const w = WEEKDAYS_EN[m[1]]; let k = today, i = 0; do { k = addDays(k, 1); i++; } while (weekday(k) !== w && i < 8); day = k;
    }) ||
    take(/\b(?:on )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b/, m => {
      let y = +today.slice(0, 4); day = `${y}-${pad(MONTHS_EN[m[1]])}-${pad(+m[2])}`; if (day < today) day = `${y + 1}-${pad(MONTHS_EN[m[1]])}-${pad(+m[2])}`;
    }) ||
    (isEn() && usDate(/\b(?:on )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/)) ||
    take(/\bon the (\d{1,2})(?:st|nd|rd|th)\b/, m => {
      let y = +today.slice(0, 4), mo = +today.slice(5, 7); day = `${y}-${pad(mo)}-${pad(+m[1])}`;
      if (day < today) { mo++; if (mo > 12) { mo = 1; y++; } day = `${y}-${pad(mo)}-${pad(+m[1])}`; }
    });
  }
  if (!day && relMs == null) {
    take(/\bdepois de amanha\b/, () => { day = addDays(today, 2); }) ||
    take(/\bamanha\b/, () => { day = addDays(today, 1); }) ||
    take(/\bhoje\b/, () => { day = today; }) ||
    take(/\b(?:na |no |nesta |neste |proxima |proximo |esta |este )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?(?: que vem)?\b/, m => {
      const w = WEEKDAYS[m[1]]; let k = today, i = 0; do { k = addDays(k, 1); i++; } while (weekday(k) !== w && i < 8); day = k;
    }) ||
    take(/\b(?:dia )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, m => {
      let y = m[3] ? +m[3] : +today.slice(0, 4); if (y < 100) y += 2000;
      day = `${y}-${pad(+m[2])}-${pad(+m[1])}`; if (!m[3] && day < today) day = `${y + 1}-${pad(+m[2])}-${pad(+m[1])}`;
    }) ||
    take(/\bdia (\d{1,2})(?: de (janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))?\b/, m => {
      let y = +today.slice(0, 4), mo = m[2] ? MONTHS[m[2]] : +today.slice(5, 7);
      day = `${y}-${pad(mo)}-${pad(+m[1])}`;
      if (day < today) { if (m[2]) y++; else { mo++; if (mo > 12) { mo = 1; y++; } } day = `${y}-${pad(mo)}-${pad(+m[1])}`; }
    });
  }

  // hora
  if (relMs == null) {
    // inglês primeiro: 10am, 10:30 pm, at 7, noon, midnight
    const ampm = (h, ap) => { h = +h % 12; if (ap === 'p') h += 12; return h; };
    take(/\b(?:at |by |around )?(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?(?![a-z])/, m => { time = `${pad(ampm(m[1], m[3]))}:${m[2] || '00'}`; }) ||
    take(/\b(?:at )?noon\b/, () => { time = '12:00'; }) ||
    take(/\b(?:at )?midnight\b/, () => { time = '00:00'; }) ||
    take(/\b(?:at|by|around) (\d{1,2})(?::(\d{2}))?\b(?:\s*(?:in the )?(morning|afternoon|evening|night))?/, m => {
      let h = +m[1]; if (((m[3] && m[3] !== 'morning') || tonight) && h < 12) h += 12; time = `${pad(h)}:${m[2] || '00'}`;
    });
    if (!time) take(/\b(?:in the |this |tomorrow )?(morning|afternoon|evening)\b|\bat night\b/, m => { time = { morning: '09:00', afternoon: '15:00', evening: '20:00' }[m[1]] || '20:00'; });
    if (!time && tonight) time = '20:00';
  }
  if (relMs == null && !time) {
    take(/\b(?:as|a|ao|pelas|pelas|para as|pras)?\s*(\d{1,2})(?::|h)(\d{2})\b/, m => { time = `${pad(+m[1])}:${m[2]}`; }) ||
    take(/\b(?:as|a|pelas|pras)?\s*(\d{1,2})\s*(?:h|horas?)\b(?:\s*(?:da|de)\s*(manha|tarde|noite))?/, m => { let h = +m[1]; if (m[2] && m[2] !== 'manha' && h < 12) h += 12; time = `${pad(h)}:00`; }) ||
    take(/\b(?:as|pelas)\s+(\d{1,2})\b(?:\s*(?:da|de)\s*(manha|tarde|noite))?/, m => { let h = +m[1]; if (m[2] && m[2] !== 'manha' && h < 12) h += 12; time = `${pad(h)}:00`; }) ||
    take(/\b(?:ao )?meio[- ]dia\b/, () => { time = '12:00'; }) ||
    take(/\bmeia[- ]noite\b/, () => { time = '00:00'; });
    if (!time) take(/\b(?:de|pela|a|na|no)\s+(manha|tarde|noite)\b|\bcedo\b/, m => { time = { manha: '09:00', tarde: '15:00', noite: '20:00' }[m[1]] || '08:00'; });
  }

  let due_at = null;
  if (relMs != null) due_at = now + relMs;
  else if (day || time) {
    const d = day || today, t = time || '09:00';
    due_at = localToEpoch(tz, d, t);
    if (!day && due_at <= now) due_at = localToEpoch(tz, addDays(today, 1), t); // "às 8h" que já passou = amanhã
    day = d; time = t;
  }

  // tira o trecho de data/hora do texto (as posições valem também no original: a normalização não muda o tamanho)
  let text = original;
  cut.sort((a, b) => b[0] - a[0]).forEach(([a, b]) => { text = text.slice(0, a) + ' ' + text.slice(b); });
  text = text.replace(/\s+/g, ' ').replace(/\s+([,.!?])/g, '$1').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '').trim();
  const matched = cut.length ? cut.sort((a, b) => a[0] - b[0]).map(([a, b]) => original.slice(a, b).trim()).join(' ') : '';
  return { due_at, day: due_at ? dayKey(tz, new Date(due_at)) : null, time: due_at ? nowHM(tz, new Date(due_at)) : null, text, matched };
}

// "amanhã às 10:00", "hoje às 15:30", "sex., 18/12 às 09:00" (em inglês: "tomorrow at 10:00 AM")
function describeWhen(ts, tz, now = Date.now()) {
  if (isEn()) return describeWhenEn(ts, tz, now);
  if (!ts) return 'sem hora';
  const d = dayKey(tz, new Date(ts)), t = nowHM(tz, new Date(ts)), today = dayKey(tz, new Date(now));
  const label = d === today ? 'hoje' : d === addDays(today, 1) ? 'amanhã' : d === addDays(today, -1) ? 'ontem'
    : new Intl.DateTimeFormat('pt-BR', { timeZone: tz, weekday: 'long', day: '2-digit', month: '2-digit' }).format(new Date(ts));
  return `${label} às ${t}`;
}

function describeWhenEn(ts, tz, now) {
  if (!ts) return 'no time';
  const d = dayKey(tz, new Date(ts)), today = dayKey(tz, new Date(now));
  const t = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(ts));
  const label = d === today ? 'today' : d === addDays(today, 1) ? 'tomorrow' : d === addDays(today, -1) ? 'yesterday'
    : new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', month: 'short', day: 'numeric' }).format(new Date(ts));
  return `${label} at ${t}`;
}

module.exports = { parseWhen, describeWhen, localToEpoch, norm };
