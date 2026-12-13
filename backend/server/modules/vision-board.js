// Módulo vision-board. Tela Vision board.
const route = require('../app').moduleRoute('vision-board');
const crypto = require('crypto');
const { db } = require('../db');
const E = require('../engine');
const X = require('../serialize');
const { uid, pick, bad, notFound } = require('../util');
const own = (table, id, u, what) => { const r = db.prepare(`SELECT * FROM ${table} WHERE id=? AND user_id=?`).get(id, u.id); if (!r) throw notFound(what); return r; };

const AREA = 'enum:' + Object.keys(E.LIFE_AREAS).join('|');

/* ================= VISION BOARD ================= */
const visBody = { kind: 'enum:image|quote|text', title: 'string', text: 'string', author: 'string', image_url: 'string', area: AREA, goal_id: 'string', year: 'int', position: 'int' };
function storeImage(u, dataUrl) {
  const m = /^data:(image\/(png|jpe?g|webp|gif));base64,(.+)$/.exec(dataUrl || ''); if (!m) throw bad('image_data_url must be data:image/...;base64,...');
  const buf = Buffer.from(m[3], 'base64'); if (buf.length > 8 * 1024 * 1024) throw bad('Image too large (max 8 MB)');
  const id = crypto.randomBytes(16).toString('hex'); db.prepare('INSERT INTO media (id,user_id,kind,mime,data,created_at) VALUES (?,?,?,?,?,?)').run(id, u.id, 'vision', m[1], buf, Date.now()); return id;
}
route('GET', '/api/vision-board', { tag: 'Vision board', summary: 'Itens do vision board de um ano (imagens com legenda, frases, textos). Padrão: ano atual.', query: { year: 'YYYY (opcional)' } }, ({ u, query }) => {
  const y = +query.year || +E.today(u).slice(0, 4);
  return { year: y, years: db.prepare('SELECT DISTINCT year FROM vision_items WHERE user_id=? ORDER BY year DESC').all(u.id).map(r => r.year), items: db.prepare('SELECT * FROM vision_items WHERE user_id=? AND year=? ORDER BY position, created_at').all(u.id, y).map(X.vision) };
});
route('POST', '/api/vision-board', { status: 201, tag: 'Vision board', summary: 'Adiciona um item. kind: image (com image_data_url em base64 ou image_url), quote ou text. "text" é a legenda: o que isso representa para você.', body: { kind: 'image', title: 'Meia maratona', text: 'Cruzar a linha de chegada inteiro', image_data_url: 'data:image/jpeg;base64,...', area: 'health', goal_id: 'ID_DA_META', year: 2027 } }, ({ u, body }) => {
  const b = pick(body, { ...visBody, image_data_url: 'string' }), id = uid(), y = b.year || +E.today(u).slice(0, 4);
  if (b.goal_id) own('goals', b.goal_id, u, 'Goal');
  const media = b.image_data_url ? storeImage(u, b.image_data_url) : null;
  if ((b.kind || 'image') === 'image' && !media && !b.image_url) throw bad('Image items need image_data_url or image_url');
  const pos = db.prepare('SELECT COALESCE(MAX(position),-1)+1 p FROM vision_items WHERE user_id=? AND year=?').get(u.id, y).p;
  db.prepare('INSERT INTO vision_items (id,user_id,kind,title,text,author,media_id,image_url,area,goal_id,year,position,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id, u.id, b.kind || 'image', b.title || '', b.text || '', b.author || '', media, b.image_url || null, b.area || 'personal', b.goal_id || null, y, b.position ?? pos, Date.now());
  return X.vision(own('vision_items', id, u, 'Vision item'));
});
route('PATCH', '/api/vision-board/:id', { tag: 'Vision board', summary: 'Edita legenda, título, área, meta ligada, ano, posição ou troca a imagem.', body: { text: 'Nova legenda', goal_id: 'ID_DA_META' } }, ({ u, params, body }) => {
  const v = own('vision_items', params.id, u, 'Vision item'), b = pick(body, { ...visBody, image_data_url: 'string' }), n = { ...v, ...b };
  if (b.goal_id) own('goals', b.goal_id, u, 'Goal');
  if (b.image_data_url) { if (v.media_id) db.prepare('DELETE FROM media WHERE id=?').run(v.media_id); n.media_id = storeImage(u, b.image_data_url); }
  db.prepare('UPDATE vision_items SET kind=?,title=?,text=?,author=?,media_id=?,image_url=?,area=?,goal_id=?,year=?,position=? WHERE id=?').run(n.kind, n.title, n.text, n.author, n.media_id, n.image_url, n.area, n.goal_id, n.year, n.position, v.id);
  return X.vision(own('vision_items', v.id, u, 'Vision item'));
});
route('PUT', '/api/vision-board/order', { tag: 'Vision board', summary: 'Reordena os itens: lista de ids na ordem desejada.', body: { ids: ['ID1', 'ID2', 'ID3'] } }, ({ u, body }) => {
  const b = pick(body, { ids: 'array!' }); b.ids.forEach((id, i) => db.prepare('UPDATE vision_items SET position=? WHERE id=? AND user_id=?').run(i, id, u.id)); return { ordered: b.ids.length };
});
route('DELETE', '/api/vision-board/:id', { tag: 'Vision board', summary: 'Remove um item (e a imagem enviada).' }, ({ u, params }) => { const v = own('vision_items', params.id, u, 'Vision item'); if (v.media_id) db.prepare('DELETE FROM media WHERE id=?').run(v.media_id); db.prepare('DELETE FROM vision_items WHERE id=?').run(v.id); return { deleted: v.id }; });
