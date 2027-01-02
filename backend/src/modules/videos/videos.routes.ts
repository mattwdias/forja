// Tela Vídeos: curadoria de canais, Shorts com tempo limitado e a música de fundo do app.
import { moduleRoutes } from '../../http/router.ts';
import { bool, int, limitOf, number, read, required, text } from '../../http/validate.ts';
import * as music from './music.service.ts';
import * as shorts from './shorts.service.ts';
import * as videos from './videos.service.ts';

const route = moduleRoutes('videos');

/* ---------- categorias e canais ---------- */
route('GET', '/api/videos/categories', { tag: 'Videos', summary: 'Categorias da curadoria com seus canais.' }, ({ user }) => videos.categories(user));

route('POST', '/api/videos/categories', {
  status: 201, tag: 'Videos', summary: 'Cria uma categoria (ex.: Vida, Inglês, Música).', body: { name: 'Inglês' },
}, ({ user, body }) => videos.createCategory(user, read(body, { name: required(text) }).name));

route('PATCH', '/api/videos/categories/:id', {
  tag: 'Videos', summary: 'Renomeia ou reposiciona uma categoria.', body: { name: 'Idiomas' },
}, ({ user, params, body }) => videos.editCategory(user, params.id, read(body, { name: text, position: int })));

route('DELETE', '/api/videos/categories/:id', {
  tag: 'Videos', summary: 'Apaga a categoria, seus canais e vídeos guardados (favoritos também).',
}, ({ user, params }) => videos.destroy('video_categories', user, params.id));

route('POST', '/api/videos/channels', {
  status: 201, async: true, tag: 'Videos', summary: 'Adiciona um canal do YouTube a uma categoria e já busca os vídeos. Aceita o ID UC… ou um link youtube.com/channel/UC…',
  body: { category_id: 'ID_DA_CATEGORIA', youtube_channel: 'UCiKhN0fi01tPKjK5tweGL2Q', name: 'Rafael Gratta' },
}, ({ user, body }) => videos.addChannel(user, read(body, { category_id: required(text), youtube_channel: required(text), name: text })));

route('PATCH', '/api/videos/channels/:id', {
  tag: 'Videos', summary: 'Leva um canal para outra categoria, com os vídeos, os vistos e os favoritos dele.', body: { category_id: 'ID_DA_CATEGORIA' },
}, ({ user, params, body }) => videos.moveChannel(user, params.id, read(body, { category_id: required(text) }).category_id));

route('DELETE', '/api/videos/channels/:id', { tag: 'Videos', summary: 'Remove um canal e os vídeos guardados dele.' }, ({ user, params }) => videos.destroy('video_channels', user, params.id));

route('POST', '/api/videos/refresh', {
  async: true, tag: 'Videos', summary: 'Busca os vídeos novos e os Shorts dos canais (RSS do YouTube, até 15 por canal por vez; o arquivo vai acumulando). Sem corpo, busca em todos; com older_than_hours, só nos que estão há mais que isso sem busca.',
  body: { older_than_hours: 6 },
}, ({ user, body }) => videos.refreshAll(user, read(body, { older_than_hours: number }).older_than_hours));

/* ---------- vídeos ---------- */
route('GET', '/api/videos/feed', {
  tag: 'Videos', summary: 'Os vídeos mais recentes de cada canal (padrão 15 por canal), sem os já vistos. Filtre por categoria.',
  query: { category_id: 'opcional', per_channel: 'padrão 15', include_watched: 'true|false (padrão false)' },
}, ({ user, query }) => videos.feed(user, { category: query.category_id, perChannel: limitOf(query.per_channel, 15, 100), includeWatched: query.include_watched === 'true' }));

route('GET', '/api/videos/search', {
  tag: 'Videos', summary: 'Busca em todos os vídeos guardados (ignora acento e caixa; "jejum" acha "jejuar").', query: { q: 'texto', limit: 'padrão 30' },
}, ({ user, query }) => videos.search(user, query.q ?? '', limitOf(query.limit, 30, 200)));

route('GET', '/api/videos/favorites', { tag: 'Videos', summary: 'Vídeos favoritos: os dos canais e os guardados pelo link (channel_id vazio).' }, ({ user }) => videos.favorites(user));

route('POST', '/api/videos/favorites', {
  status: 201, async: true, tag: 'Videos', summary: 'Favorita um vídeo pelo link do YouTube (ou ID). O canal não precisa estar na curadoria.', body: { url: 'https://www.youtube.com/watch?v=iqr3khMncqM' },
}, ({ user, body }) => videos.addFavorite(user, read(body, { url: required(text) }).url));

route('PUT', '/api/videos/:youtubeId/watched', { tag: 'Videos', summary: 'Marca como visto (some do feed).' }, ({ user, params }) => videos.mark(user, params.youtubeId, 'watched_at', true));
route('DELETE', '/api/videos/:youtubeId/watched', { tag: 'Videos', summary: 'Desmarca como visto (volta ao feed).' }, ({ user, params }) => videos.mark(user, params.youtubeId, 'watched_at', false));
route('PUT', '/api/videos/:youtubeId/favorite', { tag: 'Videos', summary: 'Favorita.' }, ({ user, params }) => videos.mark(user, params.youtubeId, 'favorite_at', true));
route('DELETE', '/api/videos/:youtubeId/favorite', { tag: 'Videos', summary: 'Tira dos favoritos.' }, ({ user, params }) => videos.mark(user, params.youtubeId, 'favorite_at', false));

/* ---------- cursos: links para plataformas externas ---------- */
route('GET', '/api/videos/courses', { tag: 'Videos', summary: 'Cursos guardados, na ordem que a pessoa escolheu.' }, ({ user }) => videos.courses(user));

route('POST', '/api/videos/courses', {
  status: 201, tag: 'Videos', summary: 'Guarda o link de um curso (http ou https). Sem título, usa o nome do site.',
  body: { url: 'https://www.alura.com.br/curso-online-python', title: 'Python básico' },
}, ({ user, body }) => videos.addCourse(user, read(body, { url: required(text), title: text })));

route('PATCH', '/api/videos/courses/:id', {
  tag: 'Videos', summary: 'Muda um curso: título, posição, meta (goal_id; null solta), concluído (done: true/false).', body: { title: 'Python intermediário', goal_id: 'ID_DA_META', done: true },
}, ({ user, params, body }) => videos.editCourse(user, params.id, body));

route('POST', '/api/videos/courses/:id/certificate', {
  status: 201, raw: '6mb', tag: 'Videos',
  summary: 'Anexa o certificado do curso (PDF, PNG, JPG ou WEBP, até 4 MB): corpo binário, Content-Type do arquivo e o nome em X-Filename. Troca o anterior.',
}, ({ user, params, req }) => videos.saveCertificate(user, params.id, req.body, req.get('content-type'), req.get('x-filename')));

route('DELETE', '/api/videos/courses/:id/certificate', { tag: 'Videos', summary: 'Tira o certificado do curso.' }, ({ user, params }) => videos.removeCertificate(user, params.id));

route('DELETE', '/api/videos/courses/:id', { tag: 'Videos', summary: 'Tira um curso da lista. O site não é afetado.' }, ({ user, params }) => videos.removeCourse(user, params.id));

route('GET', '/api/videos/courses/:id/secret', {
  tag: 'Videos', summary: 'Login e senha do curso. Só a sessão logada vê; não pede senha de novo.',
}, ({ user, params }) => videos.courseSecret(user, params.id));

route('PUT', '/api/videos/courses/:id/secret', {
  tag: 'Videos', summary: 'Guarda login e senha do curso. Campos vazios são aceitos.', body: { login: 'usuario', password: 'senha' },
}, ({ user, params, body }) => videos.setCourseSecret(user, params.id, body));

/* ---------- Shorts ---------- */
route('GET', '/api/shorts/session', {
  tag: 'Shorts', summary: 'Sessão de Shorts: tempo que resta, bloqueio e o baralho (finito, canais intercalados, os não vistos primeiro).',
}, ({ user }) => shorts.session(user));

route('POST', '/api/shorts/session/consume', {
  tag: 'Shorts', summary: 'Desconta segundos assistidos do orçamento (o app manda a cada poucos segundos de reprodução). Zerou = bloqueia por cooldown_hours.', body: { seconds: 5 },
}, ({ user, body }) => shorts.consume(user, read(body, { seconds: required(number) }).seconds));

route('PUT', '/api/shorts/:youtubeId/seen', {
  tag: 'Shorts', summary: 'Marca um Short como visto (para o próximo baralho não repetir; guarda os últimos 300).',
}, ({ user, params }) => shorts.markSeen(user, params.youtubeId));

route('GET', '/api/shorts', {
  tag: 'Shorts', summary: 'Todos os Shorts guardados, mais recentes primeiro.', query: { limit: 'padrão 100' },
}, ({ user, query }) => videos.shorts(user, 'ORDER BY v.published_at DESC LIMIT ?', limitOf(query.limit, 100, 1000)).map(videos.videoDto));

route('PATCH', '/api/shorts/settings', {
  tag: 'Shorts', summary: 'Liga/desliga a aba e ajusta minutos por sessão, horas de espera e tamanho do baralho.', body: { enabled: true, minutes: 5, cooldown_hours: 1, deck_size: 200 },
}, ({ user, body }) => shorts.configure(user, read(body, { enabled: bool, minutes: int, cooldown_hours: number, deck_size: int })));

/* ---------- música de fundo ---------- */
route('GET', '/api/music', {
  tag: 'Music', summary: 'Música de fundo do app: lista de faixas do YouTube (tracks, tocadas em sequência), volume e se está ligada.',
}, ({ user }) => user.settings.music);

route('PATCH', '/api/music', {
  tag: 'Music', summary: 'Muda o volume (0 a 100) ou liga/desliga o player. Para as faixas, use /api/music/tracks.', body: { volume: 40, enabled: true },
}, ({ user, body }) => music.configure(user, read(body, { volume: int, enabled: bool })));

route('POST', '/api/music/tracks', {
  tag: 'Music', async: true, status: 201,
  summary: 'Acrescenta uma faixa no fim da lista (link ou ID do YouTube; o vídeo precisa permitir tocar fora do site). Sem title/artist, vêm do YouTube. Faixa que já está na lista não se repete.',
  body: { video: 'https://www.youtube.com/watch?v=iqr3khMncqM', title: '', artist: '' },
}, ({ user, body }) => music.addTrack(user, read(body, { video: required(text), title: text, artist: text })));

route('PATCH', '/api/music/tracks/:video_id', {
  tag: 'Music', summary: 'Corrige o título ou o artista de uma faixa.', body: { title: 'Idea 25', artist: 'Gibran Alcocer' },
}, ({ user, params, body }) => music.editTrack(user, params.video_id, read(body, { title: text, artist: text })));

route('DELETE', '/api/music/tracks/:video_id', { tag: 'Music', summary: 'Tira uma faixa da lista.' }, ({ user, params }) => music.removeTrack(user, params.video_id));
