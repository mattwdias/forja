// Utilidades: ids, datas no fuso do usuário e erros HTTP.
const crypto = require('crypto');

const uid = (n = 12) => crypto.randomBytes(n).toString('base64url').slice(0, n + 4);
const pad = n => String(n).padStart(2, '0');

function dayKey(tz, d = new Date()) {
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); }
  catch { return d.toISOString().slice(0, 10); }
}
function nowHM(tz, d = new Date()) {
  try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(d); }
  catch { return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); }
}
const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
const addDays = (k, n) => { const d = parseDay(k); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diffDays = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);
const weekday = k => parseDay(k).getUTCDay();
const weekStart = k => addDays(k, -((weekday(k) + 6) % 7));
function stepDate(k, every) {
  const d = parseDay(k);
  if (every === 'week') d.setUTCDate(d.getUTCDate() + 7);
  else if (every === 'month') d.setUTCMonth(d.getUTCMonth() + 1);
  else d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}
const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parseDay(s));
const isMonth = s => typeof s === 'string' && /^\d{4}-\d{2}$/.test(s);
const isHM = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const sum = a => a.reduce((s, v) => s + v, 0);
const daysSince = ts => Math.max(0, Math.floor((Date.now() - ts) / 864e5));
const J = s => { try { return JSON.parse(s); } catch { return null; } };

class HttpError extends Error {
  constructor(status, code, message, details) { super(message); this.status = status; this.code = code; this.details = details; }
}
const bad = (message, details) => new HttpError(400, 'validation_error', message, details);
const notFound = what => new HttpError(404, 'not_found', `${what} not found`);

// validação simples de corpo
function pick(body, spec) {
  const out = {}; body = body || {};
  for (const [k, rule] of Object.entries(spec)) {
    const [type, req] = rule.split('!').length > 1 ? [rule.replace('!', ''), true] : [rule, false];
    const v = body[k];
    if (v === undefined || v === null || v === '') { if (req) throw bad(`Field "${k}" is required`); continue; }
    const fail = () => { throw bad(`Field "${k}" must be ${type}`); };
    if (type === 'string') { if (typeof v !== 'string') fail(); out[k] = v.trim(); }
    else if (type === 'number') { const n = Number(v); if (!Number.isFinite(n)) fail(); out[k] = n; }
    else if (type === 'int') { const n = Number(v); if (!Number.isInteger(n)) fail(); out[k] = n; }
    else if (type === 'bool') { if (typeof v !== 'boolean') fail(); out[k] = v; }
    else if (type === 'day') { if (!isDay(v)) throw bad(`Field "${k}" must be a date YYYY-MM-DD`); out[k] = v; }
    else if (type === 'time') { if (!isHM(v)) throw bad(`Field "${k}" must be a time HH:MM`); out[k] = v; }
    else if (type === 'array') { if (!Array.isArray(v)) fail(); out[k] = v; }
    else if (type.startsWith('enum:')) { const opts = type.slice(5).split('|'); if (!opts.includes(v)) throw bad(`Field "${k}" must be one of: ${opts.join(', ')}`); out[k] = v; }
    else out[k] = v;
  }
  return out;
}

module.exports = { uid, pad, dayKey, nowHM, parseDay, addDays, diffDays, weekday, weekStart, stepDate, isDay, isMonth, isHM, sum, daysSince, J, HttpError, bad, notFound, pick };
