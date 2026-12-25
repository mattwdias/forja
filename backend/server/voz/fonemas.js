// Texto → fonemas (IPA) para a voz Kokoro em pt-BR, ou em inglês americano (lang 'en') para quem usa o app em inglês.
// O modelo de voz roda no aparelho (navegador), mas a conversão de texto em fonemas fica aqui:
// o eSpeak NG com o dicionário do português pesa 24 MB e seria baixado por cada celular.
// Aqui ele carrega uma vez e responde em poucos milissegundos.
// O mapeamento reproduz o EspeakG2P do misaki (hexgrad), que gerou os dados de treino do Kokoro v1.0.

// Build do Echogarden: mesma saída do eSpeak NG oficial para pt-BR (conferido palavra a palavra),
// mas chamável em processo (~1 ms por frase) em vez de recarregar o módulo a cada chamada (~35 ms).
let W = null, M = null, loading = null, failed = null, VOICE = 'pt-br';
function load() {
  if (W || loading) return loading;
  loading = import('@echogarden/espeak-ng-emscripten')
    .then(m => m.default())
    .then(mod => { const w = new mod.eSpeakNGWorker(); w.set_voice('pt-br'); VOICE = 'pt-br'; M = mod; W = w; return w; })
    .catch(e => { failed = e; loading = null; console.error('Voz: eSpeak NG não carregou:', e.message); throw e; });
  return loading;
}
const utf8 = new TextDecoder();
// text_to_phonemes devolve um char* alocado no heap do WASM: lê e libera
function espeakIPA(text, lang) {
  const v = lang === 'en' ? 'en-us' : 'pt-br'; if (v !== VOICE) { W.set_voice(v); VOICE = v; }
  const p = W.text_to_phonemes(text, 1), ptr = M.getPointer(p);
  if (!ptr) return '';
  let end = ptr; while (M.HEAPU8[end]) end++;
  const s = utf8.decode(M.HEAPU8.subarray(ptr, end));
  M._free(ptr);
  return s;
}
const ready = () => !!W;
const status = () => ({ ready: !!W, error: failed ? String(failed.message || failed) : null });

/* ---------- texto falável ---------- */
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const hora = (h, m) => { h = +h; m = +(m || 0); const hh = h === 1 ? 'uma hora' : `${h} horas`; return m ? `${hh} e ${m}` : hh; };
const ABREV = { vc: 'você', vcs: 'vocês', pq: 'porque', tb: 'também', tbm: 'também', obs: 'observação', qtd: 'quantidade', xp: 'xis pê', hj: 'hoje', msg: 'mensagem', min: 'minutos', seg: 'segundos', km: 'quilômetros', kg: 'quilos' };
function speakable(md, lang) {
  const year = new Date().getFullYear();
  let s = String(md || '');
  s = s.replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (m, t, a) => a || t)
    .replace(/https?:\/\/\S+/g, lang === 'en' ? 'the link' : 'o link')
    .replace(/[*_`~]+/g, '').replace(/^\s{0,3}#{1,6}\s+/gm, '').replace(/^\s*>\s?/gm, '')
    .replace(/^\s*(?:[-•*+]|\d+[.)])\s+(\[[ xX]\]\s*)?/gm, '')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s*[·|]\s*/g, ', ');
  if (lang === 'en') return speakableEn(s);
  s = s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y, mo, d) => `${+d} de ${MESES[+mo - 1] || mo}${+y !== year ? ` de ${y}` : ''}`)
    .replace(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g, (m, d, mo, y) => (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31) ? `${+d} de ${MESES[+mo - 1]}${y && +y !== year && +y !== year % 100 ? ` de ${y.length === 2 ? '20' + y : y}` : ''}` : m)
    .replace(/\b([01]?\d|2[0-3])h([0-5]\d)?\b/g, (m, h, mi) => hora(h, mi))
    .replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (m, h, mi) => hora(h, mi))
    .replace(/(\d)\s*[–—-]\s*(\d)/g, '$1 a $2')
    .replace(/R\$\s*([\d.]+)(?:,(\d{1,2}))?/g, (m, r, c) => { const n = +r.replace(/\./g, ''), cc = c ? +c.padEnd(2, '0') : 0; return `${n} ${n === 1 ? 'real' : 'reais'}${cc ? ` e ${cc} ${cc === 1 ? 'centavo' : 'centavos'}` : ''}`; })
    .replace(/(\d)\.(\d{3})\b/g, '$1$2').replace(/(\d)\.(\d{3})\b/g, '$1$2')
    .replace(/(\d),(\d)/g, '$1 vírgula $2')
    .replace(/(\d)\s*%/g, '$1 por cento')
    .replace(/\+\s*(\d)/g, 'mais $1')
    .replace(/(\d)\s*[x×]\s*(\d)/g, '$1 vezes $2')
    .replace(/\b([A-Za-zÀ-ú]+)\b/g, w => ABREV[w.toLowerCase()] || w)
    .replace(/[–—]/g, ', ')
    .replace(/[<>{}[\]^=\\/#@&]+/g, ' ')
    .replace(/\n{2,}/g, '. ').replace(/\n/g, '. ')
    .replace(/([.!?…:;,])(\s*[.,]+)+/g, '$1').replace(/\s+/g, ' ').trim();
  return s;
}

// inglês: o eSpeak já lê números, horas e datas; só o que ele leria mal
function speakableEn(s) {
  return s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y, mo, d) => `${MONTHS_EN[+mo - 1] || mo} ${+d}${+y !== new Date().getFullYear() ? `, ${y}` : ''}`)
    .replace(/\$\s*([\d,]+)(?:\.(\d{1,2}))?/g, (m, r, c) => { const n = +r.replace(/,/g, ''), cc = c ? +c.padEnd(2, '0') : 0; return `${n} ${n === 1 ? 'dollar' : 'dollars'}${cc ? ` and ${cc} ${cc === 1 ? 'cent' : 'cents'}` : ''}`; })
    .replace(/(\d)\s*%/g, '$1 percent').replace(/\+\s*(\d)/g, 'plus $1').replace(/(\d)\s*[x×]\s*(\d)/g, '$1 by $2')
    .replace(/\bXP\b/g, 'X P').replace(/(\d)\s*[–—-]\s*(\d)/g, '$1 to $2')
    .replace(/[–—]/g, ', ').replace(/[<>{}[\]^=\\/#@&]+/g, ' ')
    .replace(/\n{2,}/g, '. ').replace(/\n/g, '. ')
    .replace(/([.!?…:;,])(\s*[.,]+)+/g, '$1').replace(/\s+/g, ' ').trim();
}
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/* ---------- frases (a voz começa a falar a primeira enquanto as outras são geradas) ---------- */
function sentences(text, max = 220) {
  const out = [];
  for (let p of String(text).split(/(?<=[.!?…])\s+/)) {
    p = p.trim(); if (!p) continue;
    while (p.length > max) { // frase longa: corta na vírgula mais próxima do limite
      let cut = Math.max(p.lastIndexOf(', ', max), p.lastIndexOf('; ', max));
      if (cut < max / 3) cut = p.lastIndexOf(' ', max);
      if (cut <= 0) cut = max;
      out.push(p.slice(0, cut + 1).trim()); p = p.slice(cut + 1).trim();
    }
    if (p) out.push(p);
  }
  // junta frases muito curtas ("Feito." "Pronto.") com a próxima: menos cortes na fala
  const merged = [];
  for (const s of out) { const last = merged[merged.length - 1]; if (last && last.length < 18 && last.length + s.length < max) merged[merged.length - 1] = last + ' ' + s; else merged.push(s); }
  return merged;
}

/* ---------- fonemas ---------- */
const E2M = Object.entries({ 'a^ɪ': 'I', 'a^ʊ': 'W', 'd^z': 'ʣ', 'd^ʒ': 'ʤ', 'e^ɪ': 'A', 'o^ʊ': 'O', 'ə^ʊ': 'Q', 's^s': 'S', 't^s': 'ʦ', 't^ʃ': 'ʧ', 'ɔ^ɪ': 'Y' }).sort(([a], [b]) => (a < b ? -1 : 1));
const PUNCT = /(\s*[;:,.!?¡¿—…"«»“”(){}[\]]+\s*)+/g;
// O eSpeak devolve os fonemas separados por "_". Dentro de cada fonema de várias letras ele poria
// uma ligadura (^) entre as letras, menos antes de diacríticos (U+02B0–U+036F): é isso que o
// misaki recebe e mapeia (t^ʃ → ʧ, a^ɪ → I…). Reconstituímos o mesmo resultado a partir dos separadores.
function unit(u) {
  let tied = '';
  for (const ch of u) { const c = ch.codePointAt(0); tied += (tied && (c < 0x2b0 || c > 0x36f) ? '^' : '') + ch; }
  for (const [k, v] of E2M) tied = tied.split(k).join(v);
  return tied.replace(/\^/g, '');
}
// inglês americano: o mesmo ajuste do misaki (EspeakFallback, US) que gerou os dados do Kokoro
const EN_FIX = [[/ɚ/g, 'əɹ'], [/ɜːɹ/g, 'ɜɹ'], [/r/g, 'ɹ'], [/[xç]/g, 'k'], [/ɬ/g, 'l'], [/ʲ/g, ''], [/ɐ/g, 'ə'], [/ɾ/g, 'T'], [/ʔ/g, 't'], [/ː/g, '']];
function ipa(chunk, lang) {
  if (!/[\p{L}\p{N}]/u.test(chunk)) return chunk;
  const out = espeakIPA(chunk, lang).replace(/\s*\|\s*/g, ' ').replace(/\([a-z]{2,3}(?:-[a-z0-9]+)?\)/gi, '')
    .split(/\s+/).filter(Boolean).map(w => w.split('_').filter(Boolean).map(unit).join('')).join(' ')
    .replace(/-/g, '');
  return lang === 'en' ? EN_FIX.reduce((t, [re, v]) => t.replace(re, v), out) : out;
}
function phonemize(text, lang) {
  if (!W) return null;
  const t = String(text).replace(/«/g, '“').replace(/»/g, '”').replace(/\(/g, '«').replace(/\)/g, '»');
  let out = '', last = 0;
  for (const m of t.matchAll(PUNCT)) {
    if (m.index > last) out += ipa(t.slice(last, m.index), lang);
    out += m[0]; last = m.index + m[0].length;
  }
  if (last < t.length) out += ipa(t.slice(last), lang);
  return out.replace(/«/g, '(').replace(/»/g, ')').replace(/\s+/g, ' ').trim();
}

// Resposta pronta para falar: frases com os fonemas de cada uma (null se o eSpeak ainda não carregou).
function speech(markdown, lang) {
  const plain = speakable(markdown, lang);
  return sentences(plain).map(text => ({ text, ps: phonemize(text, lang) }));
}

module.exports = { load, ready, status, speakable, sentences, phonemize, speech };
