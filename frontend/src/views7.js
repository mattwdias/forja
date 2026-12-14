/* ===================== MÓDULOS (Perfil + onboarding) e INSTALAR COMO APP (PWA) ===================== */
P.puzzle = 'M19.4 11H18V7a2 2 0 0 0-2-2h-4V3.6a2.6 2.6 0 0 0-5.2 0V5H3v5.4h1.4a2.6 2.6 0 0 1 0 5.2H3V21h5.4v-1.4a2.6 2.6 0 0 1 5.2 0V21H18v-4h1.4a2.6 2.6 0 0 0 0-5.2z';
P.phone = 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2';
const MOD_ICONS = { inicio: 'home', checklist: 'checksq', metas: 'target', rotina: 'clock', perfil: 'user', diario: 'book', notas: 'note', quests: 'sword', vicios: 'noentry', canalizacao: 'rocket', egos: 'mask', desafios: 'flag', treinos: 'dumbbell', financas: 'wallet', calendario: 'calendar', visao: 'image', videos: 'film', assistente: 'chat' };
function modulePresetHas(preset, id) { const p = S && S.modulePresets && S.modulePresets[preset]; return !p || p.on.includes(id); }
function currentPreset() {
  const ext = (S.moduleCatalog || []).filter(m => !m.core).map(m => m.id);
  return Object.entries(S.modulePresets || {}).find(([, p]) => ext.every(id => modOn(id) === p.on.includes(id)))?.[0] || null;
}
function modulesCard() {
  const cat = S.moduleCatalog || [], core = cat.filter(m => m.core), ext = cat.filter(m => !m.core), cur = currentPreset();
  const on = ext.filter(m => modOn(m.id)).length;
  return `<div class="card" id="modulesCard">
    <div class="row between wrap" style="gap:12px"><div><div class="lbl">Escolha o que aparece no app</div><div class="small muted">Desligar só esconde a tela e pausa as regras dela. Seus dados ficam guardados e voltam quando você religar.</div></div><span class="tag">${on} de ${ext.length} extensões ligadas</span></div>
    <div class="row wrap mt16" style="gap:8px">${Object.entries(S.modulePresets || {}).map(([id, p]) => `<button class="chip ${cur === id ? 'on' : ''}" data-a="modPreset" data-p="${id}" title="${esc(p.description)}">${esc(p.name)}</button>`).join('')}</div>
    <div class="tiny muted mt12">Sempre ligados: ${core.map(m => `<span class="chip" style="padding:2px 9px;font-size:11px;cursor:default">${ic(MOD_ICONS[m.id] || 'grid', 12)} ${esc(m.name)}</span>`).join(' ')}</div>
    <div class="grid g2 mt16" style="gap:8px">${ext.map(m => `<div class="item" style="align-items:center"><span class="${modOn(m.id) ? 'acc' : 'muted'}">${ic(MOD_ICONS[m.id] || 'grid', 18)}</span><div style="flex:1;min-width:0"><div class="lbl">${esc(m.name)}</div><div class="tiny muted">${esc(m.description)}</div></div>${sw(modOn(m.id), 'modToggle', `data-m="${m.id}"`)}</div>`).join('')}</div>
  </div>`;
}
A.modToggle = el => { const id = el.dataset.m; act('PUT', '/api/modules/' + id, { enabled: !modOn(id) }, `${(S.moduleCatalog.find(m => m.id === id) || {}).name} ${modOn(id) ? 'desligado' : 'ligado'}`); };
A.modPreset = el => act('PATCH', '/api/modules', { preset: el.dataset.p }, `Conjunto "${S.modulePresets[el.dataset.p].name}" aplicado`);

/* ---------- onboarding: passo extra para escolher o tamanho do app ---------- */
const _onboarding = onboarding;
onboarding = function () {
  const O = UI.ob || (UI.ob = { step: 0, name: '', vices: [], habits: [], preset: 'essential' });
  if (!O.preset) O.preset = 'essential';
  if (O.step === 1) {
    const P2 = S.modulePresets || {};
    const body = `<h1 style="font-size:24px">Do que você precisa agora?</h1><p class="muted mt8">Comece pequeno. Dá para ligar e desligar módulos depois, no Perfil.</p>
      <div class="col mt16" style="gap:8px;text-align:left">${Object.entries(P2).map(([id, p]) => `<button class="item ${O.preset === id ? 'on' : ''}" data-a="obPreset" data-p="${id}" style="cursor:pointer;text-align:left;${O.preset === id ? 'border-color:var(--accent);background:rgba(var(--accent-rgb),.10)' : ''}"><span class="${O.preset === id ? 'acc' : 'muted'}">${ic(id === 'essential' ? 'target' : id === 'balanced' ? 'grid' : 'sparkle', 18)}</span><div><div class="lbl">${esc(p.name)}</div><div class="tiny muted">${esc(p.description)}</div></div></button>`).join('')}</div>
      <div class="row mt24" style="justify-content:space-between"><button class="btn" data-a="obBack">Voltar</button><button class="btn pri" data-a="obNext">Continuar</button></div>`;
    return `<div style="min-height:100vh;display:grid;place-items:center;padding:20px"><div class="card hl fade-in" style="max-width:480px;width:100%;text-align:center;padding:30px">${body}</div></div>`;
  }
  if (O.step >= 2) { O.step--; try { return _onboarding(); } finally { O.step++; } }
  return _onboarding();
};
A.obPreset = el => { UI.ob.preset = el.dataset.p; render(); };
const _obNext = A.obNext, _obBack = A.obBack;
A.obNext = el => { _obNext(el); if (UI.ob.step === 2 && !modulePresetHas(UI.ob.preset, 'vices')) { UI.ob.step = 3; render(); } };
A.obBack = el => { _obBack(el); if (UI.ob.step === 2 && !modulePresetHas(UI.ob.preset, 'vices')) { UI.ob.step = 1; render(); } };

/* ---------- instalar como app (PWA) ---------- */
let PWA_PROMPT = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); PWA_PROMPT = e; });
addEventListener('appinstalled', () => { PWA_PROMPT = null; toast('App instalado. Abra pela tela inicial.'); });
function pwaInstalled() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = () => /android/i.test(navigator.userAgent);
if ('serviceWorker' in navigator && isSecureContext) addEventListener('load', () => navigator.serviceWorker.register(BASE + '/sw.js').catch(() => {}));
A.installApp = async () => {
  $('#more')?.remove();
  if (pwaInstalled()) { toast('Você já está usando a versão instalada.'); return; }
  if (PWA_PROMPT) { PWA_PROMPT.prompt(); const r = await PWA_PROMPT.userChoice.catch(() => ({})); PWA_PROMPT = null; if (r.outcome === 'accepted') toast('Instalando…'); return; }
  const step = (n, t) => `<div class="item"><span class="tag acc" style="min-width:26px;justify-content:center">${n}</span><div class="small">${t}</div></div>`;
  const ios = `<div class="ctitle mt16">${ic('phone', 16)} iPhone e iPad (Safari)</div><div class="col" style="gap:6px">${step(1, 'Abra este endereço no <b>Safari</b>.')}${step(2, `Toque em <b>Compartilhar</b> ${ic('share', 14)} na barra de baixo.`)}${step(3, 'Escolha <b>Adicionar à Tela de Início</b> e confirme.')}</div>`;
  const android = `<div class="ctitle mt16">${ic('phone', 16)} Android (Chrome)</div><div class="col" style="gap:6px">${step(1, 'Abra este endereço no <b>Chrome</b>.')}${step(2, 'Toque no menu <b>⋮</b> no canto de cima.')}${step(3, 'Escolha <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).')}</div>`;
  const insecure = !isSecureContext ? `<div class="bar-accent small mt16">Este endereço é <b>http</b> sem cadeado. O iPhone instala assim mesmo; o Android só mostra "Instalar app" em <b>https</b> (ou localhost). Veja em docs/GUIA.md como abrir com https na sua rede.</div>` : '';
  const desk = !isIOS() && !isAndroid() ? `<p class="small muted mt12">No computador: no Chrome ou Edge, clique no ícone de instalar ${ic('download', 13)} na barra de endereço. No Safari do Mac: menu <b>Arquivo → Adicionar ao Dock</b>.</p>` : '';
  openModal(`${mhead('Instalar como app', 'Ícone na tela inicial, abre em tela cheia, sem barra do navegador')}
    <p class="small muted">Para abrir no celular, o servidor precisa estar acessível na sua rede (comando <code>npm run start:rede</code>) e o celular no mesmo Wi-Fi. Endereço atual: <b>${esc(location.origin)}</b></p>
    ${isAndroid() ? android + ios : ios + android}${desk}${insecure}
    <div class="row mt24" style="justify-content:flex-end"><button class="btn pri" data-a="close">Entendi</button></div>`);
};
