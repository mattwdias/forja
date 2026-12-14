// Módulo videos. Tela Vídeos: curadoria, Shorts e música de fundo.
const route = require('../app').moduleRoute('videos');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { uid, pick, bad, notFound, HttpError } = require('../util');
const own = (table, id, u, what) => { const r = db.prepare(`SELECT * FROM ${table} WHERE id=? AND user_id=?`).get(id, u.id); if (!r) throw notFound(what); return r; };

/* ================= VÍDEOS (curadoria) ================= */
// Ideia do projeto "foco": só os vídeos mais recentes de canais escolhidos, sem recomendação e sem rolagem infinita.
// Os feeds vêm do RSS público do YouTube (sem chave de API). Rode o servidor na sua máquina:
// o YouTube costuma bloquear IPs de datacenter.
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tag = (xml, n) => { const m = xml.match(new RegExp('<' + n + '[^>]*>([\\s\\S]*?)</' + n + '>')); return m ? unesc(m[1].trim()) : ''; };
const parseFeed = xml => [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({ id: tag(e, 'yt:videoId'), title: tag(e, 'title'), channel: tag(e, 'name'), published: tag(e, 'published') })).filter(v => v.id);
async function fetchChannel(ch) {
  const RSS = 'https://www.youtube.com/feeds/videos.xml?';
  for (const url of [RSS + 'playlist_id=UULF' + ch.youtube_channel_id.slice(2), RSS + 'channel_id=' + ch.youtube_channel_id]) { // UULF = só vídeos longos (sem Shorts)
    try { const r = await fetch(url, { headers: { 'user-agent': 'forja-feed' }, signal: AbortSignal.timeout(10000) }); if (r.ok) return parseFeed(await r.text()); } catch { }
  }
  throw new Error('YouTube feed unreachable (404/blocked). Run the server on your own machine.');
}
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const stem = w => w.replace(/(mente|coes|cao|oes|ar|er|ir|ando|endo|indo|ado|ido|as|es|os|s|a|o|e)$/, '');
function parseChannelId(input) { const m = String(input || '').match(/(UC[0-9A-Za-z_-]{22})/); return m ? m[1] : null; }

route('GET', '/api/videos/categories', { tag: 'Videos', summary: 'Categorias da curadoria com seus canais.' }, ({ u }) => db.prepare('SELECT * FROM video_categories WHERE user_id=? ORDER BY position, name').all(u.id).map(c => ({ id: c.id, name: c.name, position: c.position, channels: db.prepare('SELECT * FROM video_channels WHERE category_id=? ORDER BY name').all(c.id).map(ch => ({ id: ch.id, name: ch.name, youtube_channel_id: ch.youtube_channel_id, url: `https://www.youtube.com/channel/${ch.youtube_channel_id}`, last_fetched_at: X.iso(ch.last_fetched_at), last_error: ch.last_error, videos: db.prepare('SELECT COUNT(*) n FROM videos WHERE channel_id=?').get(ch.id).n })) })));
route('POST', '/api/videos/categories', { status: 201, tag: 'Videos', summary: 'Cria uma categoria (ex.: Vida, Inglês, Música).', body: { name: 'Inglês' } }, ({ u, body }) => { const b = pick(body, { name: 'string!' }), id = uid(), pos = db.prepare('SELECT COALESCE(MAX(position),-1)+1 p FROM video_categories WHERE user_id=?').get(u.id).p; db.prepare('INSERT INTO video_categories (id,user_id,name,position) VALUES (?,?,?,?)').run(id, u.id, b.name, pos); return { id, name: b.name, position: pos }; });
route('PATCH', '/api/videos/categories/:id', { tag: 'Videos', summary: 'Renomeia ou reposiciona uma categoria.', body: { name: 'Idiomas' } }, ({ u, params, body }) => { const c = own('video_categories', params.id, u, 'Category'), b = pick(body, { name: 'string', position: 'int' }); db.prepare('UPDATE video_categories SET name=?, position=? WHERE id=?').run(b.name || c.name, b.position ?? c.position, c.id); return own('video_categories', c.id, u, 'Category'); });
route('DELETE', '/api/videos/categories/:id', { tag: 'Videos', summary: 'Apaga a categoria, seus canais e vídeos guardados (favoritos também).' }, ({ u, params }) => { own('video_categories', params.id, u, 'Category'); db.prepare('DELETE FROM video_categories WHERE id=?').run(params.id); return { deleted: params.id }; });
route('POST', '/api/videos/channels', { status: 201, async: true, tag: 'Videos', summary: 'Adiciona um canal do YouTube a uma categoria e já busca os vídeos. Aceita o ID UC… ou um link youtube.com/channel/UC…', body: { category_id: 'ID_DA_CATEGORIA', youtube_channel: 'UCiKhN0fi01tPKjK5tweGL2Q', name: 'Rafael Gratta' } }, async ({ u, ctx, body }) => {
  const b = pick(body, { category_id: 'string!', youtube_channel: 'string!', name: 'string' }); own('video_categories', b.category_id, u, 'Category');
  const ucid = parseChannelId(b.youtube_channel);
  if (!ucid) throw bad('youtube_channel must contain a channel id starting with UC (22 chars after). To find it from a @handle: open the channel page, view source and look for "channelId" or the canonical link youtube.com/channel/UC…');
  if (db.prepare('SELECT 1 FROM video_channels WHERE user_id=? AND youtube_channel_id=?').get(u.id, ucid)) throw new HttpError(409, 'channel_exists', 'This channel is already in your curation');
  const id = uid(); db.prepare('INSERT INTO video_channels (id,user_id,category_id,name,youtube_channel_id) VALUES (?,?,?,?,?)').run(id, u.id, b.category_id, b.name || ucid, ucid);
  const result = await refreshChannel(u, db.prepare('SELECT * FROM video_channels WHERE id=?').get(id));
  return { id, name: db.prepare('SELECT name FROM video_channels WHERE id=?').get(id).name, youtube_channel_id: ucid, ...result };
});
route('DELETE', '/api/videos/channels/:id', { tag: 'Videos', summary: 'Remove um canal e os vídeos guardados dele.' }, ({ u, params }) => { own('video_channels', params.id, u, 'Channel'); db.prepare('DELETE FROM video_channels WHERE id=?').run(params.id); return { deleted: params.id }; });
// Shorts pelo mesmo RSS, sem chave e sem raspar HTML (mesma estratégia do foco):
// 1) playlist UUSH (shorts do canal); 2) eliminação: feed do canal − UULF (longos) − UULV (lives).
async function feedUrl(url) { const r = await fetch(url, { headers: { 'user-agent': 'forja-feed' }, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(url + ' -> ' + r.status); return parseFeed(await r.text()); }
async function fetchShorts(ch) {
  const RSS = 'https://www.youtube.com/feeds/videos.xml?', tail = ch.youtube_channel_id.slice(2);
  const direct = await feedUrl(RSS + 'playlist_id=UUSH' + tail).catch(() => null);
  if (direct && direct.length) return direct;
  const all = await feedUrl(RSS + 'channel_id=' + ch.youtube_channel_id);
  const longs = await feedUrl(RSS + 'playlist_id=UULF' + tail); // sem a UULF não dá para eliminar: melhor nenhum short do que short errado
  const lives = await feedUrl(RSS + 'playlist_id=UULV' + tail).catch(() => []);
  const out = new Set([...longs, ...lives].map(v => v.id));
  return all.filter(v => !out.has(v.id));
}
async function refreshChannel(u, ch) {
  try {
    const vids = await fetchChannel(ch);
    const shorts = await fetchShorts(ch).catch(() => []);
    const insS = db.prepare('INSERT INTO videos (user_id,youtube_id,channel_id,title,channel_name,published_at,is_short) VALUES (?,?,?,?,?,?,1) ON CONFLICT(user_id,youtube_id) DO NOTHING');
    db.transaction(() => { for (const v of shorts) insS.run(u.id, v.id, ch.id, v.title, v.channel || ch.name, v.published); })();
    const ins = db.prepare('INSERT INTO videos (user_id,youtube_id,channel_id,title,channel_name,published_at) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id,youtube_id) DO UPDATE SET title=excluded.title');
    let added = 0; db.transaction(() => { for (const v of vids) { if (ins.run(u.id, v.id, ch.id, v.title, v.channel || ch.name, v.published).changes) added++; } })();
    const name = ch.name === ch.youtube_channel_id && vids[0]?.channel ? vids[0].channel : ch.name;
    db.prepare('UPDATE video_channels SET last_fetched_at=?, last_error=NULL, name=? WHERE id=?').run(Date.now(), name, ch.id);
    return { fetched: vids.length, shorts: shorts.length, ok: true };
  } catch (e) { db.prepare('UPDATE video_channels SET last_error=? WHERE id=?').run(e.message, ch.id); return { fetched: 0, ok: false, error: e.message }; }
}
route('POST', '/api/videos/refresh', { async: true, tag: 'Videos', summary: 'Busca os vídeos novos e os Shorts de todos os canais (RSS do YouTube, até 15 por canal por vez; o arquivo vai acumulando).' }, async ({ u, ctx }) => {
  const chans = db.prepare('SELECT * FROM video_channels WHERE user_id=?').all(u.id), results = [];
  for (const ch of chans) results.push({ channel: ch.name, ...(await refreshChannel(u, ch)) });
  return { channels: results.length, ok: results.filter(r => r.ok).length, failed: results.filter(r => !r.ok).length, results };
});
const videoSelectAll = `SELECT v.*, c.name AS category_name FROM videos v JOIN video_channels ch ON ch.id=v.channel_id JOIN video_categories c ON c.id=ch.category_id WHERE v.user_id=?`;
const videoSelect = videoSelectAll + ' AND v.is_short=0';
route('GET', '/api/videos/feed', { tag: 'Videos', summary: 'Os vídeos mais recentes de cada canal (padrão 15 por canal), sem os já vistos. Filtre por categoria.', query: { category_id: 'opcional', per_channel: 'padrão 15', include_watched: 'true|false (padrão false)' } }, ({ u, query }) => {
  const per = Math.min(100, +query.per_channel || 15), withW = query.include_watched === 'true';
  let rows = db.prepare(videoSelect + (query.category_id ? ' AND c.id=?' : '') + ' ORDER BY v.published_at DESC').all(...[u.id, query.category_id].filter(Boolean));
  if (!withW) rows = rows.filter(r => !r.watched_at);
  const count = {}; rows = rows.filter(r => (count[r.channel_id] = (count[r.channel_id] || 0) + 1) <= per);
  return rows.map(X.video);
});
route('GET', '/api/videos/search', { tag: 'Videos', summary: 'Busca em todos os vídeos guardados (ignora acento e caixa; "jejum" acha "jejuar").', query: { q: 'texto', limit: 'padrão 30' } }, ({ u, query }) => {
  const q = norm(query.q || '').split(/\s+/).filter(Boolean); if (!q.length) throw bad('q is required');
  const rows = db.prepare(videoSelect + ' ORDER BY v.published_at DESC').all(u.id).map(r => {
    const t = norm(r.title), meta = norm(r.channel_name + ' ' + r.category_name); let score = 0;
    for (const w of q) { if (t.includes(w)) score += 3; else if (meta.includes(w)) score += 2; else if (t.split(/\W+/).some(x => stem(x) && stem(x) === stem(w))) score += 1; else return null; }
    return { r, score };
  }).filter(Boolean).sort((a, b) => b.score - a.score || b.r.published_at.localeCompare(a.r.published_at));
  return rows.slice(0, Math.min(200, +query.limit || 30)).map(x => X.video(x.r));
});
route('GET', '/api/videos/favorites', { tag: 'Videos', summary: 'Vídeos favoritos.' }, ({ u }) => db.prepare(videoSelect + ' AND v.favorite_at IS NOT NULL ORDER BY v.favorite_at DESC').all(u.id).map(X.video));
const ownVideo = (u, id) => { const v = db.prepare('SELECT * FROM videos WHERE user_id=? AND youtube_id=?').get(u.id, id); if (!v) throw notFound('Video'); return v; };
for (const [p, col, val, label] of [['watched', 'watched_at', true, 'Marca como visto (some do feed).'], ['favorite', 'favorite_at', true, 'Favorita.']]) {
  route('PUT', `/api/videos/:youtubeId/${p}`, { tag: 'Videos', summary: label }, ({ u, params }) => { ownVideo(u, params.youtubeId); db.prepare(`UPDATE videos SET ${col}=? WHERE user_id=? AND youtube_id=?`).run(Date.now(), u.id, params.youtubeId); return X.video(ownVideo(u, params.youtubeId)); });
  route('DELETE', `/api/videos/:youtubeId/${p}`, { tag: 'Videos', summary: p === 'watched' ? 'Desmarca como visto (volta ao feed).' : 'Tira dos favoritos.' }, ({ u, params }) => { ownVideo(u, params.youtubeId); db.prepare(`UPDATE videos SET ${col}=NULL WHERE user_id=? AND youtube_id=?`).run(u.id, params.youtubeId); return X.video(ownVideo(u, params.youtubeId)); });
}

/* ================= SHORTS: baralho finito com orçamento de tempo ================= */
// Ideia do foco: o tempo é o freio, não a contagem. O orçamento conta só tempo de REPRODUÇÃO
// (o app manda os segundos assistidos) e, zerado, bloqueia por cooldown_hours. Fica no servidor,
// então vale em qualquer aparelho e não some limpando o navegador.
function shortsState(u) {
  const cfg = u.settings.shorts, st = u.settings.shorts_state = { remaining_ms: null, locked_until: 0, deck: [], seen: [], ...(u.settings.shorts_state || {}) }, now = Date.now();
  if (st.locked_until && st.locked_until <= now) { st.locked_until = 0; st.deck = []; st.remaining_ms = cfg.minutes * 60000; }
  if (st.remaining_ms == null) st.remaining_ms = cfg.minutes * 60000;
  return st;
}
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
function shortsDeck(u) {
  const st = shortsState(u), rows = db.prepare(videoSelectAll + ' AND v.is_short=1').all(u.id), byId = new Map(rows.map(r => [r.youtube_id, r]));
  if (st.deck.length) { const d = st.deck.map(id => byId.get(id)).filter(Boolean); if (d.length) return d; }
  const per = new Map(); rows.forEach(r => { if (!per.has(r.channel_name)) per.set(r.channel_name, []); per.get(r.channel_name).push(r); });
  const queues = [...per.values()].map(shuffle), line = [];
  for (let i = 0; queues.some(q => q[i]); i++) queues.forEach(q => q[i] && line.push(q[i])); // intercala canais: nada de 3 do mesmo seguidos
  const seen = new Set(st.seen), fresh = line.filter(r => !seen.has(r.youtube_id));
  const deck = (fresh.length >= u.settings.shorts.deck_size ? fresh : fresh.concat(line.filter(r => seen.has(r.youtube_id)))).slice(0, u.settings.shorts.deck_size);
  st.deck = deck.map(r => r.youtube_id); E.saveSettings(u);
  return deck;
}
function shortsSession(u, withDeck = true) {
  const st = shortsState(u), cfg = u.settings.shorts, locked = st.locked_until > Date.now();
  const out = { enabled: cfg.enabled, budget_minutes: cfg.minutes, cooldown_hours: cfg.cooldown_hours, remaining_seconds: Math.ceil(st.remaining_ms / 1000), locked, locked_until: locked ? X.iso(st.locked_until) : null, unlock_in_minutes: locked ? Math.ceil((st.locked_until - Date.now()) / 60000) : 0 };
  if (withDeck && !locked && cfg.enabled) { const seen = new Set(st.seen); out.deck = shortsDeck(u).map(r => ({ ...X.video(r), seen: seen.has(r.youtube_id) })); }
  E.saveSettings(u);
  return out;
}
route('GET', '/api/shorts/session', { tag: 'Shorts', summary: 'Sessão de Shorts: tempo que resta, bloqueio e o baralho (finito, canais intercalados, os não vistos primeiro).' }, ({ u }) => shortsSession(u));
route('POST', '/api/shorts/session/consume', { tag: 'Shorts', summary: 'Desconta segundos assistidos do orçamento (o app manda a cada poucos segundos de reprodução). Zerou = bloqueia por cooldown_hours.', body: { seconds: 5 } }, ({ u, body }) => {
  const b = pick(body, { seconds: 'number!' }), st = shortsState(u);
  if (st.locked_until > Date.now()) return shortsSession(u, false);
  st.remaining_ms = Math.max(0, st.remaining_ms - Math.min(120, Math.max(0, b.seconds)) * 1000);
  if (!st.remaining_ms) st.locked_until = Date.now() + u.settings.shorts.cooldown_hours * 3600e3;
  return shortsSession(u, false);
});
route('PUT', '/api/shorts/:youtubeId/seen', { tag: 'Shorts', summary: 'Marca um Short como visto (para o próximo baralho não repetir; guarda os últimos 300).' }, ({ u, params }) => {
  const st = shortsState(u); st.seen = [...st.seen.filter(x => x !== params.youtubeId), params.youtubeId].slice(-300); E.saveSettings(u); return { seen: params.youtubeId };
});
route('GET', '/api/shorts', { tag: 'Shorts', summary: 'Todos os Shorts guardados, mais recentes primeiro.', query: { limit: 'padrão 100' } }, ({ u, query }) => db.prepare(videoSelectAll + ' AND v.is_short=1 ORDER BY v.published_at DESC LIMIT ?').all(u.id, Math.min(1000, +query.limit || 100)).map(X.video));
route('PATCH', '/api/shorts/settings', { tag: 'Shorts', summary: 'Liga/desliga a aba e ajusta minutos por sessão, horas de espera e tamanho do baralho.', body: { enabled: true, minutes: 5, cooldown_hours: 1, deck_size: 200 } }, ({ u, body }) => {
  const b = pick(body, { enabled: 'bool', minutes: 'int', cooldown_hours: 'number', deck_size: 'int' });
  if (b.minutes != null && !(b.minutes >= 1 && b.minutes <= 120)) throw bad('minutes must be 1..120');
  if (b.cooldown_hours != null && !(b.cooldown_hours >= 0 && b.cooldown_hours <= 48)) throw bad('cooldown_hours must be 0..48');
  if (b.deck_size != null && !(b.deck_size >= 1 && b.deck_size <= 500)) throw bad('deck_size must be 1..500');
  const old = u.settings.shorts.minutes; u.settings.shorts = { ...u.settings.shorts, ...b };
  const st = shortsState(u); if (b.minutes && b.minutes !== old && !st.locked_until) st.remaining_ms = Math.min(st.remaining_ms + (b.minutes - old) * 60000, b.minutes * 60000);
  if (b.deck_size) st.deck = [];
  E.saveSettings(u); return shortsSession(u, false);
});

/* ================= MÚSICA DE FUNDO ================= */
const ytId = v => (String(v).match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || [])[1] || (/^[\w-]{11}$/.test(v) ? v : null);
// título e artista pelo oEmbed público do YouTube (sem chave). "Artista - Música" vira os dois campos.
async function ytInfo(id) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return {};
    const j = await r.json(), t = String(j.title || ''), k = t.indexOf(' - ');
    return k > 0 ? { artist: t.slice(0, k).trim(), title: t.slice(k + 3).trim() } : { title: t, artist: String(j.author_name || '').replace(/ - Topic$/, '') };
  } catch { return {}; }
}
route('GET', '/api/music', { tag: 'Music', summary: 'Música de fundo do app: lista de faixas do YouTube (tracks, tocadas em sequência), volume e se está ligada.' }, ({ u }) => u.settings.music);
route('PATCH', '/api/music', { tag: 'Music', summary: 'Muda o volume (0 a 100) ou liga/desliga o player. Para as faixas, use /api/music/tracks.', body: { volume: 40, enabled: true } }, ({ u, body }) => {
  const b = pick(body, { volume: 'int', enabled: 'bool' }), m = u.settings.music;
  if (b.volume != null) m.volume = Math.max(0, Math.min(100, b.volume));
  if (b.enabled !== undefined) m.enabled = b.enabled;
  E.saveSettings(u); return m;
});
route('POST', '/api/music/tracks', { tag: 'Music', async: true, status: 201, summary: 'Acrescenta uma faixa no fim da lista (link ou ID do YouTube; o vídeo precisa permitir tocar fora do site). Sem title/artist, vêm do YouTube. Faixa que já está na lista não se repete.', body: { video: 'https://www.youtube.com/watch?v=iqr3khMncqM', title: '', artist: '' } }, async ({ u, body }) => {
  const b = pick(body, { video: 'string!', title: 'string', artist: 'string' }), id = ytId(b.video);
  if (!id) throw bad('video must be a YouTube link or an 11-character video id');
  const info = b.title ? {} : await ytInfo(id);
  return db.transaction(() => {
    const fresh = E.loadUser(u.id), m = fresh.settings.music; // relê: o YouTube pode ter demorado
    if (!m.tracks.some(t => t.video_id === id)) m.tracks.push({ video_id: id, title: (b.title || info.title || '').slice(0, 120), artist: (b.artist || (b.title ? '' : info.artist) || '').slice(0, 120) });
    E.saveSettings(fresh); return m;
  })();
});
route('PATCH', '/api/music/tracks/:video_id', { tag: 'Music', summary: 'Corrige o título ou o artista de uma faixa.', body: { title: 'Idea 25', artist: 'Gibran Alcocer' } }, ({ u, body, params }) => {
  const b = pick(body, { title: 'string', artist: 'string' }), m = u.settings.music, t = m.tracks.find(x => x.video_id === params.video_id);
  if (!t) throw notFound('Track');
  for (const k of ['title', 'artist']) if (b[k] !== undefined) t[k] = b[k].slice(0, 120);
  E.saveSettings(u); return m;
});
route('DELETE', '/api/music/tracks/:video_id', { tag: 'Music', summary: 'Tira uma faixa da lista.' }, ({ u, params }) => {
  const m = u.settings.music, n = m.tracks.length;
  m.tracks = m.tracks.filter(x => x.video_id !== params.video_id);
  if (m.tracks.length === n) throw notFound('Track');
  E.saveSettings(u); return m;
});
