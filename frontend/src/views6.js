/* ===================== NOTAS: Markdown livre, ligações e mapa ===================== */
P.note = 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5';
P.link = 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71';
P.pin = 'M12 17v5M9 10.76V6h6v4.76l2 3.24H7z M8 2h8';
P.map = 'M1 6v16l7-4 8 4 7-4V2l-7 4-8-4zM8 2v16M16 6v16';
P.expand = 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7';
P.shrink = 'M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7';
NAV_MAIN.splice(3, 0, ['notes', 'Notas', 'note']);
TIPS.notes = ['Notas são textos livres em Markdown, independentes do diário. Use pastas e tags para organizar.', 'Escreva [[Título de outra nota]] para ligar notas entre si, e use "Ligar a…" para conectar a nota a uma meta, hábito, bloco da rotina, quest ou vício.', 'O Mapa mostra como suas notas se conectam com o resto do sistema.'];
const LINK_TYPES = { goal: ['Meta', 'target', '#34d399'], goal_action: ['Ação', 'check', '#22c55e'], habit: ['Hábito', 'checksq', '#60a5fa'], routine_block: ['Rotina', 'clock', '#fbbf24'], quest: ['Quest', 'sword', '#a78bfa'], vice: ['Vício', 'noentry', '#f87171'], note: ['Nota', 'note', '#ff7a3d'], vision_item: ['Vision', 'image', '#f472b6'] };

/* ---------- Markdown mínimo e seguro (escapa tudo, depois formata) ---------- */
function mdInline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (m, t, l) => `<a href="#" class="wiki" data-a="noteOpenTitle" data-t="${t.trim()}">${(l || t).trim()}</a>`)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>').replace(/~~([^~]+)~~/g, '<s>$1</s>');
}
function mdToHtml(src) {
  const L = String(src || '').replace(/\r/g, '').split('\n'), out = []; let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (/^```/.test(l)) { const buf = []; i++; while (i < L.length && !/^```/.test(L[i])) buf.push(L[i++]); i++; out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`); continue; }
    if (/^#{1,6}\s/.test(l)) { const n = l.match(/^#+/)[0].length; out.push(`<h${n}>${mdInline(l.replace(/^#+\s*/, ''))}</h${n}>`); i++; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (/^>\s?/.test(l)) { const buf = []; while (i < L.length && /^>\s?/.test(L[i])) buf.push(L[i++].replace(/^>\s?/, '')); out.push(`<blockquote>${mdToHtml(buf.join('\n'))}</blockquote>`); continue; }
    if (/^\|.*\|\s*$/.test(l) && i + 1 < L.length && /^\|[\s:|-]+\|\s*$/.test(L[i + 1])) {
      const row = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const h = row(l); i += 2; const rows = []; while (i < L.length && /^\|.*\|\s*$/.test(L[i])) rows.push(row(L[i++]));
      out.push(`<div class="mdtable"><table><thead><tr>${h.map(c => `<th>${mdInline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${mdInline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); continue;
    }
    if (/^\s*([-*+]|\d+\.)\s/.test(l)) {
      const ordered = /^\s*\d+\./.test(l), items = [];
      while (i < L.length && /^\s*([-*+]|\d+\.)\s/.test(L[i])) {
        let it = L[i].replace(/^\s*([-*+]|\d+\.)\s/, ''), ind = L[i].match(/^\s*/)[0].length; i++;
        while (i < L.length && L[i].trim() && !/^\s*([-*+]|\d+\.)\s/.test(L[i]) && /^\s+/.test(L[i])) it += ' ' + L[i++].trim();
        const task = it.match(/^\[([ xX])\]\s+(.*)$/);
        items.push(`<li${ind >= 2 ? ' class="sub"' : ''}>${task ? `<span class="tk ${task[1] !== ' ' ? 'on' : ''}">${task[1] !== ' ' ? '✓' : ''}</span>${mdInline(task[2])}` : mdInline(it)}</li>`);
      }
      out.push(`<${ordered ? 'ol' : 'ul'}>${items.join('')}</${ordered ? 'ol' : 'ul'}>`); continue;
    }
    if (!l.trim()) { i++; continue; }
    const buf = [l]; i++; while (i < L.length && L[i].trim() && !/^(#{1,6}\s|>|```|\s*([-*+]|\d+\.)\s|\|)/.test(L[i])) buf.push(L[i++]);
    out.push(`<p>${buf.map(mdInline).join('<br>')}</p>`);
  }
  return out.join('\n');
}

/* ---------- estado da tela ---------- */
UI.n = UI.n || { list: null, folders: null, bundles: null, sel: null, note: null, q: '', folder: null, tag: null, mode: 'read', view: 'list', focus: false, fs: false, graph: null, dirty: false, saveT: 0, key: '' };
async function notesLoad(force) {
  const N = UI.n;
  const key = JSON.stringify([N.q, N.folder, N.tag]);
  try {
    if (force || !N.folders) [N.folders, N.bundles] = await Promise.all([api('GET', '/api/notes/folders'), api('GET', '/api/notes/bundles')]);
    if (force || N.key !== key || !N.list) {
      const qs = new URLSearchParams(); if (N.q) qs.set('q', N.q); if (N.folder !== null) qs.set('folder', N.folder); if (N.tag) qs.set('tag', N.tag);
      N.list = await api('GET', '/api/notes?' + qs); N.key = key;
    }
    if (N.sel && (force || !N.note || N.note.id !== N.sel)) N.note = await api('GET', '/api/notes/' + N.sel);
    if (N.view === 'map' && (force || !N.graph)) N.graph = await api('GET', '/api/notes/graph');
  } catch (e) { toast(esc(e.message), 'bad'); }
  if (route() === 'notes') render();
}
ROUTES.notes = () => {
  const N = UI.n;
  if (!N.list || N.key !== JSON.stringify([N.q, N.folder, N.tag]) || (N.sel && (!N.note || N.note.id !== N.sel)) || (N.view === 'map' && !N.graph)) setTimeout(() => notesLoad(), 0);
  const pend = (N.bundles || []).filter(b => b.imported < b.files);
  const banner = pend.map(b => `<div class="card mb12" style="border-color:rgba(var(--accent-rgb),.45);display:flex;align-items:center;gap:14px;flex-wrap:wrap"><span class="acc">${ic('download', 20)}</span><div style="flex:1;min-width:200px"><b>Suas notas do ${esc(b.name)} estão prontas para entrar</b><div class="small muted">${b.files} arquivos .md, com pastas, e os links entre elas viram ligações.</div></div><button class="btn pri" data-a="noteBundle" data-n="${esc(b.name)}">Importar agora</button></div>`).join('');
  return `
  ${head('Anotações livres, em Markdown', 'Notas', `<div class="tabs" style="margin:0"><button class="${N.view === 'list' ? 'on' : ''}" data-a="noteView" data-v="list">${ic('note', 14)} Notas</button><button class="${N.view === 'map' ? 'on' : ''}" data-a="noteView" data-v="map">${ic('map', 14)} Mapa</button></div>${scanBtn('noteScan')}<button class="btn pri" data-a="noteNew">${ic('plus', 16)} Nova nota</button>`, 'notes')}
  ${banner}
  ${N.view === 'map' ? notesMap() : `<div class="notes-wrap">
    <aside class="notes-side card">
      <div style="position:relative"><span style="position:absolute;left:11px;top:11px" class="dim">${ic('search', 15)}</span><input class="input" id="nq" placeholder="Buscar em todas as notas" value="${esc(N.q)}" style="padding-left:34px"></div>
      <div class="nfolders mt12">${['__all', ...((N.folders || {}).folders || []).map(f => f.name)].map(f => { const all = f === '__all', on = all ? N.folder === null : N.folder === f, c = all ? (N.folders || {}).total : N.folders.folders.find(x => x.name === f).count; return `<button class="nf ${on ? 'on' : ''}" data-a="noteFolder" data-f="${esc(f)}">${ic(all ? 'grid' : 'book', 14)}<span>${all ? 'Todas' : f ? esc(f) : 'Sem pasta'}</span><i>${c ?? ''}</i></button>`; }).join('')}</div>
      ${((N.folders || {}).tags || []).length ? `<div class="row wrap mt12" style="gap:5px">${N.folders.tags.slice(0, 16).map(t => `<button class="chip ${N.tag === t.name ? 'on' : ''}" data-a="noteTag" data-t="${esc(t.name)}">#${esc(t.name)}</button>`).join('')}</div>` : ''}
      <div class="nlist mt12">${N.list ? N.list.length ? N.list.map(n => `<button class="nitem ${N.sel === n.id ? 'on' : ''}" data-a="noteSel" data-id="${n.id}"><div class="row between" style="gap:6px"><b>${n.pinned ? `<span class="acc">${ic('pin', 12)}</span> ` : ''}${esc(n.title)}</b>${n.links ? `<span class="tiny dim">${ic('link', 11)} ${n.links}</span>` : ''}</div><span>${esc(n.excerpt)}</span><small>${n.folder ? esc(n.folder) + ' · ' : ''}${new Date(n.updated_at).toLocaleDateString('pt-BR')}</small></button>`).join('') : '<div class="small muted" style="padding:10px">Nenhuma nota aqui.</div>' : '<div class="small muted">Carregando…</div>'}</div>
      <label class="btn sm block mt12">${ic('upload', 13)} Importar arquivos .md<input type="file" accept=".md,text/markdown" multiple data-c="noteUpload" hidden></label>
    </aside>
    <section class="notes-main">${N.sel && N.note ? noteEditor(N.note) : `<div class="card">${empty('note', 'Escolha ou crie uma nota', 'Notas são independentes do diário: ideias, resumos, listas, planos. Ligue cada uma ao que ela se refere.', `<button class="btn pri" data-a="noteNew">${ic('plus', 16)} Nova nota</button>`)}</div>`}</section>
  </div>`}`;
};
function linkChip(l, del) { const T = LINK_TYPES[l.type] || ['?', 'link', '#94a3b8']; return `<span class="lchip" style="--c:${T[2]}"><button data-a="noteGo" data-type="${l.type}" data-id="${l.id}" data-screen="${l.screen || ''}">${ic(T[1], 12)} <small>${T[0]}</small> ${esc(l.label)}</button>${del ? `<button class="x" data-a="noteUnlink" data-type="${l.type}" data-id="${l.id}" aria-label="Remover ligação">${ic('x', 11)}</button>` : ''}</span>`; }
const noteMetaLine = n => `${n.folder ? esc(n.folder) + ' · ' : ''}${n.words} palavras · editada ${new Date(n.updated_at).toLocaleString('pt-BR')}${n.tags.length ? ' · ' + n.tags.map(t => '#' + esc(t)).join(' ') : ''}`;
function noteEditor(n) {
  const N = UI.n, edit = N.mode === 'edit', full = N.focus;
  return `<div class="card hl note-card${full ? ' nfull' : ''}${edit ? ' editing' : ''}"${full ? ` role="dialog" aria-modal="true" aria-label="${esc(n.title)}" data-keep="nota-${n.id}-${N.mode}"` : ''}>
    <div class="row between wrap nhead" style="gap:8px">
      <div class="tabs" style="margin:0;max-width:220px"><button class="${!edit ? 'on' : ''}" data-a="noteMode" data-v="read">Ler</button><button class="${edit ? 'on' : ''}" data-a="noteMode" data-v="edit">Editar</button></div>
      <div class="row"><span class="tiny dim" id="nsave">${N.dirty ? 'salvando…' : 'salvo'}</span><button class="iconbtn" data-a="noteFocus" title="${full ? 'Sair da tela cheia (Esc)' : 'Tela cheia'}" aria-label="${full ? 'Sair da tela cheia' : 'Tela cheia'}">${ic(full ? 'shrink' : 'expand', 16)}</button><button class="iconbtn nf-hide ${n.pinned ? 'acc' : ''}" data-a="notePin" title="${n.pinned ? 'Desafixar' : 'Fixar no topo'}">${ic('pin', 16)}</button><button class="iconbtn nf-hide" data-a="noteDel" title="Apagar">${ic('trash', 16)}</button></div>
    </div>
    ${edit ? `<input class="input ntitle mt12" id="ntitle" value="${esc(n.title)}" placeholder="Título">
      <div class="grid g2 mt8 nf-hide"><input class="input" id="nfolder" value="${esc(n.folder)}" placeholder="Pasta (ex: Trabalho)" list="nfl"><input class="input" id="ntags" value="${esc(n.tags.join(', '))}" placeholder="Tags, separadas por vírgula"></div>
      <datalist id="nfl">${((N.folders || {}).folders || []).map(f => `<option value="${esc(f.name)}">`).join('')}</datalist>
      <textarea class="input nbody mt8" id="nbody" placeholder="Escreva em Markdown. # título, **negrito**, - [ ] tarefa, [[Outra nota]]">${esc(n.body)}</textarea>
      <div class="tiny dim mt8 nf-hide">Markdown: # Título · **negrito** · *itálico* · - lista · - [ ] tarefa · > citação · [[Outra nota]] liga notas</div>`
    : `<h1 class="ptitle" style="margin-top:14px">${esc(n.title)}</h1><div class="tiny muted mt8">${noteMetaLine(n)}</div><div class="md mt16">${mdToHtml(n.body) || '<p class="muted">Nota vazia. Toque em Editar.</p>'}</div>`}
    <div class="nmeta mt16 nf-hide">
      <div class="flabel mb8">${ic('link', 12)} Ligada a</div>
      <div class="row wrap" style="gap:6px">${n.linked_items.map(l => linkChip(l, true)).join('')}<button class="chip" data-a="noteLink">${ic('plus', 12)} Ligar a…</button></div>
      ${n.wiki_links.length ? `<div class="flabel mt12 mb8">Notas citadas no texto</div><div class="row wrap" style="gap:6px">${n.wiki_links.map(w => w.note_id ? linkChip({ type: 'note', id: w.note_id, label: w.title, screen: 'notes' }) : `<button class="chip" data-a="noteCreateTitle" data-t="${esc(w.title)}" title="Criar esta nota">${ic('plus', 11)} ${esc(w.title)}</button>`).join('')}</div>` : ''}
      ${n.backlinks.length ? `<div class="flabel mt12 mb8">Mencionada em</div><div class="row wrap" style="gap:6px">${n.backlinks.map(b => linkChip({ type: 'note', id: b.id, label: b.title, screen: 'notes' })).join('')}</div>` : ''}
    </div>
  </div>`;
}
/* ---------- tela cheia (Ler e Editar) ----------
   O próprio cartão da nota cobre a tela (classe nfull), então o salvamento automático segue igual.
   Também pede a tela cheia do navegador quando há suporte; no iPhone o cartão sozinho já cobre o app. */
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
function noteFocusRender() {
  const b = $('#nbody'), had = b && document.activeElement === b, pos = b && [b.selectionStart, b.selectionEnd, b.scrollTop]; // o cursor fica onde estava
  render();
  const nb = $('#nbody'); if (nb && (had || UI.n.focus)) { nb.focus(); if (pos) { nb.setSelectionRange(pos[0], pos[1]); nb.scrollTop = pos[2]; } }
}
function noteFsExit() {
  const N = UI.n; if (!N.fs) return; N.fs = false;
  if (fsEl()) { const ex = document.exitFullscreen || document.webkitExitFullscreen, p = ex && ex.call(document); if (p && p.catch) p.catch(() => {}); }
}
A.noteFocus = () => {
  const N = UI.n;
  if (N.focus) { noteFsExit(); return noteFlushThen(() => { N.focus = false; noteFocusRender(); }); }
  const d = document.documentElement, req = d.requestFullscreen || d.webkitRequestFullscreen; // pedido ainda dentro do toque
  if (req && !fsEl()) { N.fs = true; try { const p = req.call(d); if (p && p.catch) p.catch(() => { N.fs = false; }); } catch { N.fs = false; } }
  noteFlushThen(() => { N.focus = true; noteFocusRender(); });
};
const noteFocusOn = () => UI.n.focus && route() === 'notes' && $('.nfull');
// Esc do navegador sai da tela cheia dele: a nota sai junto
['fullscreenchange', 'webkitfullscreenchange'].forEach(ev => document.addEventListener(ev, () => { if (!fsEl() && UI.n.fs) { UI.n.fs = false; if (noteFocusOn()) noteFlushThen(() => { UI.n.focus = false; noteFocusRender(); }); } }));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && noteFocusOn() && !$('#overlay') && !$('#more') && !(typeof VOICE !== 'undefined' && VOICE.on)) A.noteFocus(); });
window.addEventListener('hashchange', () => { if (UI.n.focus && route() !== 'notes') { UI.n.focus = false; noteFsExit(); } });

/* ---------- salvar automático ---------- */
function noteQueueSave() {
  const N = UI.n; N.dirty = true; const s = $('#nsave'); if (s) s.textContent = 'salvando…';
  clearTimeout(N.saveT); N.saveT = setTimeout(noteSaveNow, 900);
}
async function noteSaveNow() {
  const N = UI.n; if (!N.note || !$('#nbody')) return; clearTimeout(N.saveT);
  const body = { title: $('#ntitle').value.trim() || 'Sem título', body: $('#nbody').value, folder: $('#nfolder').value, tags: $('#ntags').value };
  try { const r = await api('PATCH', '/api/notes/' + N.note.id, body); N.note = r.data; N.dirty = false; const s = $('#nsave'); if (s) s.textContent = 'salvo'; const it = (N.list || []).find(x => x.id === N.note.id); if (it) { it.title = N.note.title; it.excerpt = N.note.excerpt; } }
  catch (e) { toast(esc(e.message), 'bad'); }
}
document.addEventListener('input', e => { if (['ntitle', 'nbody', 'nfolder', 'ntags'].includes(e.target.id)) noteQueueSave(); });
document.addEventListener('keydown', e => {
  if (e.target.id === 'nq' && e.key === 'Enter') { UI.n.q = e.target.value.trim(); UI.n.list = null; render(); }
  if (e.target.id === 'nbody' && e.key === 'Tab') { e.preventDefault(); const t = e.target, s = t.selectionStart; t.value = t.value.slice(0, s) + '  ' + t.value.slice(t.selectionEnd); t.selectionStart = t.selectionEnd = s + 2; noteQueueSave(); }
  if ((e.metaKey || e.ctrlKey) && e.key === 's' && $('#nbody')) { e.preventDefault(); noteSaveNow(); }
});
const noteFlushThen = async fn => { if (UI.n.dirty) await noteSaveNow(); return fn(); };
A.noteView = el => noteFlushThen(() => { UI.n.view = el.dataset.v; UI.n.graph = null; render(); });
A.noteFolder = el => { UI.n.folder = el.dataset.f === '__all' ? null : el.dataset.f; UI.n.tag = null; UI.n.list = null; render(); };
A.noteTag = el => { UI.n.tag = UI.n.tag === el.dataset.t ? null : el.dataset.t; UI.n.list = null; render(); };
A.noteSel = el => noteFlushThen(() => { UI.n.sel = el.dataset.id; UI.n.note = null; UI.n.mode = 'read'; render(); });
A.noteMode = el => noteFlushThen(async () => { UI.n.mode = el.dataset.v; if (el.dataset.v === 'read') { UI.n.list = null; await notesLoad(true); } else { render(); const b = $('#nbody'); if (b) b.focus(); } });
A.noteNew = async (el, ev, title) => { try { const r = await api('POST', '/api/notes', { title: title || 'Nova nota', folder: UI.n.folder || '' }); Object.assign(UI.n, { sel: r.data.id, note: r.data, mode: 'edit', view: 'list', list: null }); await notesLoad(true); go('notes'); setTimeout(() => { const t = $('#ntitle'); if (t && !title) { t.focus(); t.select(); } }, 50); } catch (e) { toast(esc(e.message), 'bad'); } };
A.noteCreateTitle = el => A.noteNew(el, null, el.dataset.t);
A.noteOpenTitle = async el => { const t = el.dataset.t.toLowerCase(); const all = await api('GET', '/api/notes?limit=1000'); const n = all.find(x => x.title.toLowerCase() === t); if (n) { await noteFlushThen(() => {}); Object.assign(UI.n, { sel: n.id, note: null, mode: 'read', view: 'list' }); go('notes'); render(); } else if (confirm(`Criar a nota "${el.dataset.t}"?`)) A.noteNew(el, null, el.dataset.t); };
A.notePin = () => act('PATCH', '/api/notes/' + UI.n.note.id, { pinned: !UI.n.note.pinned }).then(() => notesLoad(true));
A.noteDel = () => confirmBox('Apagar nota?', `"${esc(UI.n.note.title)}" some para sempre.`, 'Apagar', async () => { await api('DELETE', '/api/notes/' + UI.n.note.id); Object.assign(UI.n, { sel: null, note: null }); await notesLoad(true); toast('Nota apagada'); });
A.noteUnlink = el => { const n = UI.n.note, links = n.linked_items.filter(l => !(l.type === el.dataset.type && l.id === el.dataset.id)).map(l => ({ type: l.type, id: l.id })); api('PUT', `/api/notes/${n.id}/links`, { links }).then(r => { UI.n.note = r.data; render(); }).catch(e => toast(esc(e.message), 'bad')); };
A.noteGo = el => {
  const t = el.dataset.type;
  if (t === 'note') return noteFlushThen(() => { Object.assign(UI.n, { sel: el.dataset.id, note: null, mode: 'read', view: 'list' }); go('notes'); render(); });
  go(el.dataset.screen || ({ goal: 'goals', goal_action: 'goals', habit: 'checklist', routine_block: 'routine', quest: 'quests', vice: 'vices', vision_item: 'vision-board' })[t]);
};
A.noteLink = async () => {
  const n = UI.n.note, targets = (await api('GET', '/api/notes/link-targets')).filter(t => !(t.type === 'note' && t.id === n.id));
  const have = new Set(n.linked_items.map(l => l.type + ':' + l.id));
  const m = openModal(`${mhead('Ligar a…', 'Escolha a que esta nota se refere. Dá para marcar vários.')}<input class="input" id="lq" placeholder="Filtrar" autofocus><div id="lres" class="mt12" style="max-height:52vh;overflow:auto"></div><div class="row mt16" style="justify-content:flex-end"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" id="sv">Salvar ligações</button></div>`, { wide: true });
  const sel = new Set(have);
  const draw = () => {
    const q = $('#lq').value.toLowerCase();
    m.querySelector('#lres').innerHTML = Object.entries(LINK_TYPES).map(([type, [label, icon, color]]) => { const items = targets.filter(t => t.type === type && (!q || t.label.toLowerCase().includes(q))); if (!items.length) return ''; return `<div class="flabel mt12 mb8" style="color:${color}">${ic(icon, 12)} ${label}s</div><div class="row wrap" style="gap:6px">${items.map(t => `<button class="chip ${sel.has(type + ':' + t.id) ? 'on' : ''}" data-k="${type}:${t.id}">${esc(t.label)}</button>`).join('')}</div>`; }).join('') || '<div class="muted small">Nada encontrado.</div>';
    m.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { sel.has(b.dataset.k) ? sel.delete(b.dataset.k) : sel.add(b.dataset.k); b.classList.toggle('on'); });
  };
  m.querySelector('#lq').oninput = draw; draw();
  m.querySelector('#sv').onclick = async () => { try { const r = await api('PUT', `/api/notes/${n.id}/links`, { links: [...sel].map(k => { const i = k.indexOf(':'); return { type: k.slice(0, i), id: k.slice(i + 1) }; }) }); UI.n.note = r.data; closeModal(); UI.n.list = null; notesLoad(true); toast('Ligações salvas'); } catch (e) { toast(esc(e.message), 'bad'); } };
};
A.noteBundle = async el => { try { toast('Importando…'); const r = await api('POST', `/api/notes/bundles/${el.dataset.n}/import`); toast(`${r.data.created} notas importadas${r.data.updated ? `, ${r.data.updated} atualizadas` : ''}`); Object.assign(UI.n, { folder: null, tag: null, list: null, sel: r.data.note_ids[0] || null, note: null }); await notesLoad(true); } catch (e) { toast(esc(e.message), 'bad'); } };
document.addEventListener('change', async e => {
  if (e.target.dataset.c !== 'noteUpload' || !e.target.files.length) return;
  const files = await Promise.all([...e.target.files].map(async f => ({ path: (UI.n.folder ? UI.n.folder + '/' : '') + f.name, content: await f.text() })));
  try { const r = await api('POST', '/api/notes/import', { files, source: 'upload' }); toast(`${r.data.created} notas importadas${r.data.updated ? `, ${r.data.updated} atualizadas` : ''}`); UI.n.list = null; await notesLoad(true); } catch (err) { toast(esc(err.message), 'bad'); }
});

/* ---------- mapa de relações (grafo com força simples, desenhado em SVG) ---------- */
function notesMap() {
  const G = UI.n.graph;
  if (!G) return '<div class="card muted">Carregando o mapa…</div>';
  if (!G.nodes.length) return `<div class="card">${empty('map', 'Nada para mapear ainda', 'Crie notas e ligue-as a metas, hábitos e rotina. As conexões aparecem aqui.')}</div>`;
  const W = 1100, H = 640, nodes = G.nodes.map((n, i) => ({ ...n, x: W / 2 + Math.cos(i * 2.4) * (120 + i * 7 % 260), y: H / 2 + Math.sin(i * 2.4) * (90 + i * 5 % 200), vx: 0, vy: 0 }));
  const idx = new Map(nodes.map((n, i) => [n.id, i])), edges = G.edges.filter(e => idx.has(e.from) && idx.has(e.to));
  const deg = {}; edges.forEach(e => { deg[e.from] = (deg[e.from] || 0) + 1; deg[e.to] = (deg[e.to] || 0) + 1; });
  for (let it = 0; it < 260; it++) { // força: repulsão entre todos, mola nas arestas, puxão leve para o centro
    for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) { const A_ = nodes[a], B_ = nodes[b]; let dx = A_.x - B_.x, dy = A_.y - B_.y, d2 = dx * dx + dy * dy + .01; const f = 6000 / d2; dx *= f / Math.sqrt(d2); dy *= f / Math.sqrt(d2); A_.vx += dx; A_.vy += dy; B_.vx -= dx; B_.vy -= dy; }
    edges.forEach(e => { const A_ = nodes[idx.get(e.from)], B_ = nodes[idx.get(e.to)], dx = B_.x - A_.x, dy = B_.y - A_.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - 150) * .02; A_.vx += dx / d * f; A_.vy += dy / d * f; B_.vx -= dx / d * f; B_.vy -= dy / d * f; });
    nodes.forEach(n => { n.vx += (W / 2 - n.x) * .004; n.vy += (H / 2 - n.y) * .006; n.x += n.vx * .5; n.y += n.vy * .5; n.vx *= .6; n.vy *= .6; n.x = clamp(n.x, 40, W - 40); n.y = clamp(n.y, 30, H - 30); });
  }
  const color = n => (LINK_TYPES[n.type] || [, , '#94a3b8'])[2];
  const legend = Object.entries(LINK_TYPES).filter(([t]) => nodes.some(n => n.type === t)).map(([t, [l, , c]]) => `<span class="row" style="gap:6px"><i class="dot" style="background:${c}"></i>${l}</span>`).join('');
  return `<div class="card hl"><div class="row wrap small muted mb8" style="gap:14px">${legend}<span class="row" style="gap:6px"><i style="width:18px;border-top:2px dashed var(--line-2)"></i>citada no texto</span></div>
    <svg class="ngraph" viewBox="0 0 ${W} ${H}" width="100%">
      ${edges.map(e => { const a = nodes[idx.get(e.from)], b = nodes[idx.get(e.to)]; return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${e.kind === 'wiki' ? 'rgba(255,255,255,.22)' : color(b)}" stroke-opacity="${e.kind === 'wiki' ? 1 : .55}" stroke-width="${e.kind === 'wiki' ? 1.2 : 1.8}" ${e.kind === 'wiki' ? 'stroke-dasharray="4 4"' : ''}/>`; }).join('')}
      ${nodes.map(n => { const r = n.type === 'note' ? 7 + Math.min(8, (deg[n.id] || 0) * 1.5) : 9; return `<g class="gn" data-a="noteGo" data-type="${n.type}" data-id="${esc(n.ref_id)}" data-screen="${n.screen || ''}" style="cursor:pointer"><circle cx="${n.x.toFixed(1)}" cy="${n.y.toFixed(1)}" r="${r}" fill="${color(n)}" ${n.type === 'note' ? '' : 'fill-opacity=".25" stroke-width="2" stroke="' + color(n) + '"'}/><text x="${n.x.toFixed(1)}" y="${(n.y + r + 13).toFixed(1)}" text-anchor="middle" font-size="11" fill="${n.type === 'note' ? 'var(--txt)' : 'var(--muted)'}">${esc(n.label.length > 26 ? n.label.slice(0, 25) + '…' : n.label)}</text><title>${esc((LINK_TYPES[n.type] || ['Item'])[0] + ': ' + n.label)}</title></g>`; }).join('')}
    </svg><div class="small muted mt8">Toque num ponto para abrir. Notas soltas aparecem sem linhas: ligue-as a algo em "Ligar a…".</div></div>`;
}

/* ---------- metas mostram as notas ligadas ---------- */
const _goalCard = goalCard;
goalCard = g => { const html = _goalCard(g); if (!g.notes || !g.notes.length) return html; const chips = `<div class="row wrap mt12" style="gap:6px">${g.notes.map(n => linkChip({ type: 'note', id: n.id, label: n.title, screen: 'notes' })).join('')}</div>`; return html.replace(/<\/div>\s*$/, chips + '</div>'); };
