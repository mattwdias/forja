/* ===================== IDIOMAS: português (Brasil) e inglês (EUA) =====================
   O app é escrito em português. Em inglês, esta camada troca os textos já desenhados na tela pelo
   dicionário I18N_EN (i18n-en.js): nós de texto e os atributos placeholder, title, aria-label e alt.
   - A chave é o texto em português, com os espaços normalizados. Números viram # na busca:
     '# dias seguidos' traduz "3 dias seguidos" e "12 dias seguidos" (os números voltam na ordem).
   - Frases com nomes ou palavras no meio vão em I18N_EN_RX (expressões regulares).
   - O que a pessoa escreve não é traduzido: elementos em I18N_NO (translate="no", conversa, notas,
     diário) ficam de fora, e campos de texto nunca são tocados.
   - Texto que não está na tela (voz, título da aba, prompt()) usa t('texto').
   - Texto em português sem tradução vai para I18N_MISS: o teste em inglês lista o que falta. */
const LANG_KEY = 'forja.lang';
const LANG = (() => {
  try { const v = localStorage.getItem(LANG_KEY); if (v === 'pt' || v === 'en') return v; } catch { }
  return /^pt\b/i.test(navigator.language || 'pt') ? 'pt' : 'en';
})();
const EN = LANG === 'en';
const LOCALE = EN ? 'en-US' : 'pt-BR';
document.documentElement.lang = EN ? 'en' : 'pt-BR';
const I18N_MISS = new Set(), I18N_OUT = new Set();
let I18N_EN = {}, I18N_EN_RX = [];
if (EN) for (let i = 0; i < 12; i++) { const d = new Date(2026, i, 1); for (const o of [{ month: 'long' }, { month: 'short' }, { weekday: 'long' }, { weekday: 'short' }]) I18N_OUT.add(d.toLocaleDateString('en-US', o)); }
const I18N_NUM = /\d+(?:[.,:]\d+)*/g;
const i18nNorm = s => s.replace(/\s+/g, ' ').trim();
// traduz um texto (sem os espaços das pontas); devolve null se não houver tradução
function i18nFind(k) {
  if (!k || I18N_OUT.has(k)) return null;
  const hit = I18N_EN[k]; if (hit != null) return hit;
  if (/\d/.test(k)) {
    const nums = k.match(I18N_NUM), g = I18N_EN[k.replace(I18N_NUM, '#')];
    if (g != null) { let i = 0; return g.replace(/#/g, () => nums[i++] ?? '#'); }
  }
  for (const [re, to] of I18N_EN_RX) if (re.test(k)) return k.replace(re, to);
  // texto composto ("Almoço · 12:00", "Raro · fechada. 30 canalizações"): traduz parte por parte
  for (const sep of [' · ', '. ', ': ', ' — ']) {
    if (!k.includes(sep)) continue;
    const parts = k.split(sep); let ok = true;
    const out = parts.map(x => { const y = x.trim(); if (!y || !/[A-Za-zÀ-ú]{2,}/.test(y)) return x; const tr = i18nFind(y); if (tr != null) return tr; if (I18N_PT.test(y)) ok = false; else i18nMiss(y); return x; });
    if (ok) return out.join(sep);
  }
  return null;
}
// parece português? (para a lista do que falta traduzir)
const I18N_PT = /[ãõçáéíóúâêôà]|\b(de|do|da|dos|das|não|você|seu|sua|para|com|uma|hoje|dia|dias|meta|metas|hábito|hábitos|nota|notas|ainda|sem|mais|mês|semana)\b/i;
// sem tradução e com palavras (não só números, símbolos ou o nome do app): vai para a lista do que falta
const i18nMiss = k => { if (k && !I18N_OUT.has(k) && /[A-Za-zÀ-ú]{2,}/.test(k)) I18N_MISS.add(k); };
function t(s) {
  if (!EN || s == null) return s;
  const str = String(s), k = i18nNorm(str), tr = i18nFind(k);
  if (tr == null) { i18nMiss(k); return str; }
  I18N_OUT.add(tr); if (tr.includes('<')) tr.split(/<[^>]*>/).forEach(x => I18N_OUT.add(i18nNorm(x)));
  return str.match(/^\s*/)[0] + tr + str.match(/\s*$/)[0];
}
const I18N_ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
const I18N_SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE', 'NOSCRIPT']), I18N_FIELD = new Set(['TEXTAREA', 'INPUT']);
// o que a pessoa escreveu (ou a IA respondeu): mensagens do chat, notas em Markdown e o diário
const I18N_NO = '[translate=no], .md, .as-b.me, .dy-ex, .dy-today, .dy-lore';
const i18nNo = e => I18N_SKIP.has(e.tagName) || e.isContentEditable || e.matches(I18N_NO);
function i18nText(n) {
  const v = n.nodeValue; if (!v || !/[A-Za-zÀ-ú]/.test(v)) return;
  const k = i18nNorm(v); if (I18N_OUT.has(k)) return;
  const tr = i18nFind(k);
  if (tr == null) { i18nMiss(k); return; }
  I18N_OUT.add(i18nNorm(tr));
  const lead = v.match(/^\s*/)[0], tail = v.match(/\s*$/)[0], nv = lead + tr + tail;
  if (nv !== v) n.nodeValue = nv;
}
function i18nEl(el) {
  for (const a of I18N_ATTRS) {
    const v = el.getAttribute(a); if (!v) continue;
    if (I18N_OUT.has(i18nNorm(v))) continue;
    const tr = i18nFind(i18nNorm(v));
    if (tr != null) { I18N_OUT.add(i18nNorm(tr)); if (tr !== v) el.setAttribute(a, tr); } else i18nMiss(i18nNorm(v));
  }
}
const i18nOut = n => { for (let e = n.nodeType === 1 ? n : n.parentElement; e; e = e.parentElement) if (i18nNo(e) && !(e === n && I18N_FIELD.has(e.tagName))) return true; return false; };
function i18nTree(root) {
  if (!EN || !root) return;
  if (root.nodeType === 3) { if (!i18nOut(root)) i18nText(root); return; }
  if (root.nodeType !== 1 || i18nOut(root)) return;
  i18nEl(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: n => { if (n.nodeType !== 1 || !i18nNo(n)) return NodeFilter.FILTER_ACCEPT; if (I18N_FIELD.has(n.tagName)) i18nEl(n); return NodeFilter.FILTER_REJECT; },
  });
  for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? i18nText(n) : i18nEl(n);
}
if (EN) {
  const start = () => {
    i18nTree(document.body);
    new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'attributes') { if (!i18nOut(m.target)) i18nEl(m.target); continue; }
        if (m.type === 'characterData') { if (!i18nOut(m.target)) i18nText(m.target); continue; }
        for (const n of m.addedNodes) i18nTree(n);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS });
    // título da aba
    const ttl = document.querySelector('title');
    if (ttl) new MutationObserver(() => { const tr = i18nFind(i18nNorm(document.title.split(' · ').slice(1).join(' · '))); if (tr != null) { const nt = document.title.split(' · ')[0] + ' · ' + tr; if (nt !== document.title) document.title = nt; } }).observe(ttl, { childList: true });
  };
  document.body ? start() : document.addEventListener('DOMContentLoaded', start);
}
function setLang(l) { try { localStorage.setItem(LANG_KEY, l); } catch { } location.reload(); }
