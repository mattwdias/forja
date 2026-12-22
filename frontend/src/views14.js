/* ===================== PERSONAS: assistentes com prompt próprio e notas como base de conhecimento ===================== */
// A Forja (padrão) é o assistente do app. As personas (professor, personal, engenheiro…) têm um prompt e notas ligadas
// (por nota, pasta ou tag); a conversa escolhe a persona ao começar, no Assistente. API: /api/personas.
TIPS.personas = ['Uma persona é um assistente com um papel seu: professor, personal trainer, mentor técnico… Ela segue o prompt que você escreve e usa as notas ligadas como base de conhecimento.', 'Ligue uma pasta ou uma tag em vez de nota por nota: nota nova que entrar nela já vale para a persona.', 'Notas com a tag <b>privada</b> nunca vão para a IA, nem ligadas a uma persona.', 'As personas não veem nem mexem nos dados do app. Para lembretes, hábitos e metas, converse com a Forja.', 'Para conversar, toque em Conversar aqui ou escolha a persona no começo de uma conversa nova, no Assistente.'];
const PS = { list: null, templates: null, folders: null, ed: null, loadedFor: null };
const PS_STARTERS = {
  professor: ['Roadmap de LLMs', 'Quero aprender RAG do zero', 'Me testa em Python'],
  personal: ['Monta meu treino da semana', 'Minha dieta bate com meu objetivo?', 'Substituto para o agachamento livre'],
  engenheiro: ['O que meus princípios dizem sobre code review?', 'Como avaliar um agente de IA?', 'Revisa este código'],
};
async function psLoad() {
  const [list, templates, folders] = await Promise.all([api('GET', '/api/personas'), api('GET', '/api/personas/templates'), modOn('notes') ? api('GET', '/api/notes/folders') : { folders: [], tags: [] }]);
  Object.assign(PS, { list, templates, folders });
  AS.personas = list; // o seletor do chat usa a mesma lista
  if (route() === 'personas') render();
}
const tok = n => n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',').replace(',0', '') + ' mil' : String(n);
const kbLine = k => !k.notes ? 'Sem notas ligadas' : `${k.notes} ${k.notes === 1 ? 'nota' : 'notas'} · ~${tok(k.tokens)} tokens · ${k.mode === 'inline' ? 'vão inteiras para a IA' : 'a IA busca nelas'}${k.private_skipped ? ` · ${k.private_skipped} privada${k.private_skipped > 1 ? 's' : ''} de fora` : ''}`;
const pIcon = (p, cls = 'ps-ic') => `<span class="${cls}">${p && p.icon ? esc(p.icon) : ic('sparkle', 18)}</span>`;

ROUTES.personas = () => {
  if (!modOn('assistant')) return `${head('Assistente', 'Personas')}<div class="card">${empty('sparkle', 'O Assistente está desligado', 'As personas fazem parte do Assistente. Ligue em Perfil → Módulos.')}</div>`;
  if (PS.loadedFor !== S.apiUser.id) { PS.loadedFor = S.apiUser.id; PS.list = null; }
  if (PS.list === null) { PS.list = []; psLoad().catch(e => toast(esc(e.message), 'bad')); }
  const ai = AS.ai && AS.ai.ai_connected === false;
  return `${head('Assistente', 'Personas', `<a class="btn" href="#/assistant">${ic('chat', 15)} Assistente</a><button class="btn pri" data-a="psNew">${ic('plus', 16)} Nova persona</button>`, 'personas')}
  ${ai ? '<div class="card mb12 small muted">A IA está desligada neste servidor: as personas só respondem com ela ligada.</div>' : ''}
  <div class="ps-grid">
    <div class="card ps-card"><div class="row" style="gap:12px">${`<span class="ps-ic forja">${ic('sparkle', 18)}</span>`}<div style="flex:1;min-width:0"><b>Forja</b> <span class="chip" style="padding:2px 8px">padrão</span><div class="small muted mt4">O assistente do app: guia você, consulta seus dados, cria e marca como feito.</div></div></div>
      <div class="row mt12" style="justify-content:flex-end"><button class="btn sm" data-a="psChat" data-id="">${ic('chat', 14)} Conversar</button></div></div>
    ${PS.list.map(p => `<div class="card ps-card"><div class="row" style="gap:12px">${pIcon(p)}<div style="flex:1;min-width:0"><b>${esc(p.name)}</b><div class="small muted mt4 ps-prev">${esc(p.prompt_preview || 'Sem prompt')}</div></div></div>
      <div class="tiny muted mt12">${ic('note', 12)} ${esc(kbLine(p.knowledge))}</div>
      <div class="row mt12" style="justify-content:flex-end;gap:6px"><button class="iconbtn" data-a="psDel" data-id="${p.id}" aria-label="Apagar ${esc(p.name)}">${ic('trash', 15)}</button><button class="btn sm" data-a="psEdit" data-id="${p.id}">${ic('edit', 14)} Editar</button><button class="btn sm pri" data-a="psChat" data-id="${p.id}">${ic('chat', 14)} Conversar</button></div></div>`).join('')}
  </div>
  ${(PS.templates || []).length ? `<h3 class="mt24 mb12" style="font-size:15px">Modelos prontos</h3><div class="ps-grid">${PS.templates.map(t => `<div class="card ps-card ps-tpl"><div class="row" style="gap:12px">${pIcon(t)}<div style="flex:1;min-width:0"><b>${esc(t.name)}</b><div class="small muted mt4">${esc(t.description)}</div></div></div>
    <div class="tiny muted mt12">${t.suggested_sources.length ? `${ic('note', 12)} Sugere ${t.suggested_sources.length} ${t.suggested_sources.length === 1 ? 'nota sua' : 'notas suas'}: ${esc(t.suggested_sources.slice(0, 4).map(s => s.label).join(', '))}${t.suggested_sources.length > 4 ? '…' : ''}` : 'Sem notas sugeridas: você liga as que quiser.'}</div>
    <div class="row mt12" style="justify-content:flex-end"><button class="btn sm" data-a="psFromTpl" data-k="${t.key}">${ic('plus', 14)} Usar modelo</button></div></div>`).join('')}</div>` : ''}`;
};

/* ---------- editor ---------- */
function psOpen(ed) {
  PS.ed = { q: '', all: null, bodyIds: null, preview: null, ...ed };
  const f = PS.folders || { folders: [], tags: [] };
  openModal(`${mhead(ed.id ? 'Editar persona' : 'Nova persona', 'O prompt diz quem ela é e como responde. As notas ligadas viram a base de conhecimento dela.')}
    <div class="row" style="gap:10px;align-items:flex-end">
      <div class="field" style="width:84px"><label for="psIcon">Ícone</label><input class="input" id="psIcon" maxlength="8" placeholder="🎓" value="${esc(ed.icon || '')}" style="text-align:center;font-size:20px"></div>
      <div class="field" style="flex:1"><label for="psName">Nome</label><input class="input" id="psName" maxlength="60" placeholder="Ex.: Personal trainer" value="${esc(ed.name || '')}" autofocus></div>
    </div>
    <div class="field"><label for="psPrompt">Prompt do sistema</label><textarea class="input" id="psPrompt" rows="10" placeholder="Você é meu… Seu objetivo é… Responda assim…" style="font-family:var(--mono,ui-monospace),monospace;font-size:13px;line-height:1.5">${esc(ed.prompt || '')}</textarea></div>
    <div class="field" style="margin-bottom:6px"><label>Base de conhecimento</label>
      ${modOn('notes') ? `<div class="row wrap" style="gap:6px">
        <select class="input" id="psFolder" style="flex:1;min-width:140px"><option value="">+ Pasta inteira…</option>${f.folders.filter(x => x.name).map(x => `<option value="${esc(x.name)}">${esc(x.name)} (${x.count})</option>`).join('')}</select>
        <select class="input" id="psTag" style="flex:1;min-width:140px"><option value="">+ Tag…</option>${f.tags.filter(x => x.name !== 'privada').map(x => `<option value="${esc(x.name)}">#${esc(x.name)} (${x.count})</option>`).join('')}</select>
      </div>
      <input class="input mt8" id="psQ" placeholder="Filtrar notas por título, pasta, tag ou conteúdo…" autocomplete="off">
      <div id="psRes" class="ps-res"><div class="tiny muted" style="padding:8px">Carregando suas notas…</div></div>` : '<div class="small muted">Ligue o módulo Notas em Perfil → Módulos para dar notas às personas.</div>'}
      <div id="psSrc" class="row wrap mt8" style="gap:6px"></div>
      <div id="psPrev" class="tiny muted mt8"></div>
    </div>
    <div class="row mt16" style="justify-content:flex-end;gap:8px"><button class="btn" data-a="close">Cancelar</button><button class="btn pri" data-a="psSave">${ed.id ? 'Salvar' : 'Criar persona'}</button></div>`, {
    wide: true, sticky: true, mount: m => {
      let t = null;
      const q = m.querySelector('#psQ'); if (q) q.oninput = () => { clearTimeout(t); t = setTimeout(() => psSearch(q.value), 250); };
      const add = (sel, kind) => { const el = m.querySelector(sel); if (el) el.onchange = () => { if (el.value) psAddSrc({ kind, value: el.value, label: el.value }); el.value = ''; }; };
      add('#psFolder', 'folder'); add('#psTag', 'tag');
    },
  });
  psDrawSrc(); psPreview();
  // todas as notas de uma vez (só os resumos): a lista aparece sem precisar adivinhar o que digitar
  if (modOn('notes')) api('GET', '/api/notes?limit=1000').then(all => { if (PS.ed) { PS.ed.all = all; psDrawList(); } }).catch(e => { const r = $('#psRes'); if (r) r.innerHTML = `<div class="tiny bad" style="padding:8px">${esc(e.message)}</div>`; });
}
const srcLabel = s => s.kind === 'folder' ? `${ic('book', 12)} ${esc(s.label || s.value)}` : s.kind === 'tag' ? `#${esc(s.value)}` : `${ic('note', 12)} ${esc(s.label || 'Nota')}`;
function psDrawSrc() {
  const box = $('#psSrc'); if (!box) return;
  const ed = PS.ed;
  box.innerHTML = ed.sources.length ? ed.sources.map((s, i) => `<span class="chip ps-src${s.missing ? ' bad' : ''}" title="${s.kind === 'folder' ? 'Pasta inteira, com subpastas' : s.kind === 'tag' ? 'Todas as notas com esta tag' : esc(s.folder || '')}">${srcLabel(s)}<button data-a="psDelSrc" data-i="${i}" aria-label="Tirar">${ic('x', 11)}</button></span>`).join('') : '<span class="small muted">Nenhuma nota ligada. Sem notas, a persona responde só com o prompt.</span>';
  psDrawList();
}
// lista das notas, filtrada pela caixa: título, pasta e tags aqui mesmo; o conteúdo, pela busca do servidor (bodyIds)
const psNorm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PS_LIST_MAX = 150;
function psDrawList() {
  const res = $('#psRes'), ed = PS.ed; if (!res || !ed || !ed.all) return;
  const q = psNorm(ed.q.trim()), body = ed.bodyIds || new Set();
  const hits = !q ? ed.all : ed.all.filter(n => psNorm([n.title, n.folder, ...(n.tags || [])].join(' ')).includes(q) || body.has(n.id));
  hits.sort((a, b) => (a.folder || '').localeCompare(b.folder || '') || a.title.localeCompare(b.title));
  if (!ed.all.length) { res.innerHTML = '<div class="tiny muted" style="padding:8px">Você ainda não tem notas.</div>'; return; }
  if (!hits.length) { res.innerHTML = '<div class="tiny muted" style="padding:8px">Nenhuma nota com esse texto.</div>'; return; }
  const on = new Set(ed.sources.filter(s => s.kind === 'note').map(s => s.value));
  res.innerHTML = `<div class="tiny muted ps-res-head">${q ? `${hits.length} de ${ed.all.length} notas` : `${ed.all.length} notas`} · toque para ligar ou desligar</div>` + hits.slice(0, PS_LIST_MAX).map(n => {
    const priv = (n.tags || []).includes('privada'), sel = on.has(n.id);
    return `<button class="ps-hit${sel ? ' on' : ''}" data-a="psToggleNote" data-id="${n.id}" aria-pressed="${sel}" ${priv ? 'disabled title="Notas com a tag privada nunca vão para a IA"' : ''}><span class="ps-box">${sel ? ic('check', 12) : ''}</span><span>${esc(n.title)}</span>${n.folder ? `<small class="muted">${esc(n.folder)}</small>` : ''}${priv ? '<small class="bad">privada</small>' : ''}</button>`;
  }).join('') + (hits.length > PS_LIST_MAX ? `<div class="tiny muted" style="padding:8px">E mais ${hits.length - PS_LIST_MAX}. Digite para filtrar.</div>` : '');
}
async function psSearch(q) {
  const ed = PS.ed; if (!ed) return;
  ed.q = q; ed.bodyIds = null; psDrawList();
  if (q.trim().length < 3) return;
  const r = await api('GET', '/api/notes?limit=1000&q=' + encodeURIComponent(q.trim())).catch(() => null);
  if (PS.ed === ed && ed.q === q && r) { ed.bodyIds = new Set(r.map(n => n.id)); psDrawList(); }
}
let psPrevT = null;
function psPreview() {
  clearTimeout(psPrevT);
  psPrevT = setTimeout(async () => {
    const ed = PS.ed, box = $('#psPrev'); if (!ed || !box) return;
    try {
      const r = (await api('POST', '/api/personas/preview', { sources: ed.sources.filter(s => !s.missing).map(({ kind, value }) => ({ kind, value })) })).data;
      if (PS.ed !== ed) return;
      box.innerHTML = !r.notes.length ? (ed.sources.length ? 'Essas fontes não têm nenhuma nota (ou só têm notas privadas).' : '') : `${r.notes.length} ${r.notes.length === 1 ? 'nota entra' : 'notas entram'}, ~${tok(r.tokens)} tokens de ${tok(r.budget)}: ${r.mode === 'inline' ? '<b>vão inteiras</b> para a IA a cada mensagem.' : '<b>passou do espaço</b>, então a IA vê a lista de títulos e busca nas notas quando precisa.'}${r.private_skipped ? ` ${r.private_skipped} com a tag privada ficam de fora.` : ''}<div class="mt4">${esc(r.notes.slice(0, 12).map(n => n.title).join(' · '))}${r.notes.length > 12 ? ` · e mais ${r.notes.length - 12}` : ''}</div>`;
    } catch (e) { box.textContent = e.message; }
  }, 200);
}
function psAddSrc(s) { const ed = PS.ed; if (!ed.sources.some(x => x.kind === s.kind && x.value === s.value)) ed.sources.push(s); psDrawSrc(); psPreview(); }

A.psNew = () => psOpen({ name: '', icon: '', prompt: '', sources: [] });
A.psFromTpl = el => { const t = PS.templates.find(x => x.key === el.dataset.k); if (t) psOpen({ name: t.name, icon: t.icon, prompt: t.prompt, template: t.key, sources: t.suggested_sources.map(s => ({ ...s })) }); };
A.psEdit = async el => { const p = await api('GET', '/api/personas/' + el.dataset.id); psOpen({ id: p.id, name: p.name, icon: p.icon, prompt: p.prompt, sources: p.sources }); };
A.psToggleNote = el => {
  const ed = PS.ed, i = ed.sources.findIndex(s => s.kind === 'note' && s.value === el.dataset.id);
  if (i >= 0) { ed.sources.splice(i, 1); psDrawSrc(); psPreview(); return; }
  const n = (ed.all || []).find(x => x.id === el.dataset.id); if (n) psAddSrc({ kind: 'note', value: n.id, label: n.title, folder: n.folder });
};
A.psDelSrc = el => { PS.ed.sources.splice(+el.dataset.i, 1); psDrawSrc(); psPreview(); };
A.psSave = async () => {
  const ed = PS.ed, name = $('#psName').value.trim();
  if (!name) { toast('Dê um nome à persona.', 'bad'); $('#psName').focus(); return; }
  const body = { name, icon: $('#psIcon').value.trim(), prompt: $('#psPrompt').value, sources: ed.sources.filter(s => !s.missing).map(({ kind, value }) => ({ kind, value })), ...(ed.id ? {} : { template: ed.template || null }) };
  try {
    await api(ed.id ? 'PATCH' : 'POST', ed.id ? '/api/personas/' + ed.id : '/api/personas', body);
    closeModal(); PS.ed = null; toast(ed.id ? 'Persona salva' : `${esc(name)} criada`); await psLoad();
  } catch (e) { toast(esc(e.message), 'bad'); }
};
A.psDel = el => { const p = PS.list.find(x => x.id === el.dataset.id); confirmBox('Apagar persona?', `"${esc(p ? p.name : '')}" some. As notas não mudam, e as conversas com ela ficam no histórico, só para leitura.`, 'Apagar', async () => { await api('DELETE', '/api/personas/' + el.dataset.id); toast('Persona apagada'); await psLoad(); }); };
// abre o Assistente numa conversa nova com a persona (vazio = Forja)
A.psChat = el => { Object.assign(AS, { cid: null, msgs: [], drawer: null, persona: el.dataset.id || null }); go('assistant'); setTimeout(() => $('#asInput')?.focus(), 60); };
