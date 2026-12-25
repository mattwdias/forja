// Tela Vision board: imagens e frases do que a pessoa quer viver, por ano.
import { AREAS } from '../../game/catalog.ts';
import { moduleRoutes } from '../../http/router.ts';
import { int, list, oneOf, read, required, text } from '../../http/validate.ts';
import * as vision from './vision-board.service.ts';

const route = moduleRoutes('vision-board');
const FIELDS = {
  kind: oneOf(['image', 'quote', 'text']), title: text, text, author: text, image_url: text, image_data_url: text, area: oneOf(AREAS), goal_id: text, year: int, position: int,
};

route('GET', '/api/vision-board', {
  tag: 'Vision board', summary: 'Itens do vision board de um ano (imagens com legenda, frases, textos). Padrão: ano atual.', query: { year: 'YYYY (opcional)' },
}, ({ user, query }) => vision.board(user, Number(query.year) || undefined));

route('POST', '/api/vision-board', {
  status: 201, tag: 'Vision board',
  summary: 'Adiciona um item. kind: image (com image_data_url em base64 ou image_url), quote ou text. "text" é a legenda: o que isso representa para você.',
  body: { kind: 'image', title: 'Meia maratona', text: 'Cruzar a linha de chegada inteiro', image_data_url: 'data:image/jpeg;base64,...', area: 'health', goal_id: 'ID_DA_META', year: 2027 },
}, ({ user, body }) => vision.create(user, read(body, FIELDS)));

route('PATCH', '/api/vision-board/:id', {
  tag: 'Vision board', summary: 'Edita legenda, título, área, meta ligada, ano, posição ou troca a imagem.', body: { text: 'Nova legenda', goal_id: 'ID_DA_META' },
}, ({ user, params, body }) => vision.edit(user, params.id, read(body, FIELDS)));

route('PUT', '/api/vision-board/order', {
  tag: 'Vision board', summary: 'Reordena os itens: lista de ids na ordem desejada.', body: { ids: ['ID1', 'ID2', 'ID3'] },
}, ({ user, body }) => vision.reorder(user, read(body, { ids: required(list) }).ids));

route('DELETE', '/api/vision-board/:id', { tag: 'Vision board', summary: 'Remove um item (e a imagem enviada).' }, ({ user, params }) => vision.destroy(user, params.id));
