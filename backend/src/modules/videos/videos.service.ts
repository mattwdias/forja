// Curadoria: só os vídeos mais recentes de canais escolhidos, sem recomendação e sem rolagem infinita.
import type { CourseLinkDto, VideoCategoryDto, VideoDto } from '../../../../shared/api.types.ts';
import { all, countOf, exists, insert, one, owned, remove, rowsOf, run, transaction, update, value } from '../../db/db.ts';
import type { CourseLinkRow, SavedVideoRow, VideoChannelRow, VideoRow } from '../../db/tables.ts';
import type { User } from '../../game/user.ts';
import { HOUR, iso } from '../../lib/dates.ts';
import { badRequest, conflict, HttpError, notFound } from '../../lib/errors.ts';
import { messageOf, plain, randomHex, uid } from '../../lib/util.ts';
import { channelIdIn, latestShorts, latestVideos, videoIdIn, videoInfo } from './youtube.ts';

export type FullVideo = VideoRow & { category_name?: string };
export const videoDto = (row: FullVideo): VideoDto => ({
  youtube_id: row.youtube_id, title: row.title, channel: row.channel_name, channel_id: row.channel_id, published_at: row.published_at,
  url: `https://www.youtube.com/watch?v=${row.youtube_id}`, thumbnail: `https://i.ytimg.com/vi/${row.youtube_id}/mqdefault.jpg`,
  is_short: !!row.is_short, watched: !!row.watched_at, watched_at: iso(row.watched_at), favorite: !!row.favorite_at, category: row.category_name,
});

/** Os guardados pelo link não têm canal, e o YouTube não diz quando saíram: vale o dia em que entraram. */
const savedAsVideo = ({ added_at, ...row }: SavedVideoRow): FullVideo => ({ ...row, channel_id: '', published_at: iso(added_at)!, is_short: 0 });
const savedVideos = (user: User): FullVideo[] => all<SavedVideoRow>('SELECT * FROM saved_videos WHERE user_id=? AND favorite_at IS NOT NULL', user.id).map(savedAsVideo);

const select = (user: User, isShort: 0 | 1, rest: string, ...args: (string | number)[]) => all<FullVideo>(
  `SELECT v.*, c.name AS category_name FROM videos v JOIN video_channels ch ON ch.id=v.channel_id JOIN video_categories c ON c.id=ch.category_id
   WHERE v.user_id=? AND v.is_short=? ${rest}`, user.id, isShort, ...args);
export const shorts = (user: User, rest = '', ...args: number[]): FullVideo[] => select(user, 1, rest, ...args);

/* ---------- categorias e canais ---------- */
export const categories = (user: User): VideoCategoryDto[] => rowsOf('video_categories', user, 'ORDER BY position, name').map(({ id, name, position }) => ({
  id, name, position,
  channels: rowsOf('video_channels', user, 'AND category_id=? ORDER BY name', id).map(channel => ({
    id: channel.id, name: channel.name, youtube_channel_id: channel.youtube_channel_id, url: `https://www.youtube.com/channel/${channel.youtube_channel_id}`,
    last_fetched_at: iso(channel.last_fetched_at), last_error: channel.last_error, videos: countOf('videos', user, 'AND channel_id=?', channel.id),
  })),
}));

export function createCategory(user: User, name: string) {
  const id = uid(), position = value<number>('SELECT COALESCE(MAX(position),-1)+1 FROM video_categories WHERE user_id=?', user.id)!;
  insert('video_categories', { id, user_id: user.id, name, position });
  return { id, name, position };
}
export function editCategory(user: User, id: string, changes: { name?: string; position?: number }) {
  update('video_categories', owned('video_categories', id, user).id, changes);
  return owned('video_categories', id, user);
}
/** Apagar uma categoria leva os canais dela; apagar um canal leva os vídeos. */
/* ---------- cursos ---------- */
const courseDto = (row: CourseLinkRow): CourseLinkDto => {
  const { id, title, url, platform, position, goal_id, done_at, certificate_id } = row;
  const goal = goal_id ? one<{ title: string }>('SELECT title FROM goals WHERE id=?', goal_id) : undefined;
  const certificate = certificate_id ? one<{ name: string | null }>('SELECT name FROM media WHERE id=?', certificate_id) : undefined;
  return { id, title, url, platform, position, goal_id: goal ? goal_id : null, goal_title: goal?.title ?? null, done_at: iso(done_at),
    certificate: certificate && certificate_id ? { id: certificate_id, name: certificate.name || 'certificado', url: `/media/${certificate_id}` } : null };
};
export const courses = (user: User): CourseLinkDto[] => rowsOf('course_links', user, 'ORDER BY position, created_at').map(courseDto);
/** Só http e https: o link vai para um botão que abre em outra aba. */
export function addCourse(user: User, { url, title }: { url: string; title?: string }): CourseLinkDto {
  let address: URL;
  try { address = new URL(url); } catch { throw badRequest('O endereço do curso precisa começar com https://'); }
  if (!/^https?:$/.test(address.protocol)) throw badRequest('O endereço do curso precisa começar com https://');
  const platform = address.hostname.replace(/^www\./, ''), id = uid();
  const position = value<number>('SELECT COALESCE(MAX(position),-1)+1 FROM course_links WHERE user_id=?', user.id)!;
  insert('course_links', { id, user_id: user.id, title: title || platform, url: address.href, platform, position, created_at: Date.now() });
  return courseDto(owned('course_links', id, user));
}
/** Mudanças de um curso. goal_id null solta da meta; done liga ou desliga o "concluído". */
export function editCourse(user: User, id: string, body: unknown): CourseLinkDto {
  const { title, position, goal_id, done } = (body ?? {}) as Record<string, unknown>;
  const goal = typeof goal_id === 'string' ? owned('goals', goal_id, user).id : goal_id === null ? null : undefined;
  update('course_links', owned('course_links', id, user).id, {
    ...(typeof title === 'string' && title.trim() ? { title: title.trim().slice(0, 200) } : {}),
    ...(typeof position === 'number' && Number.isInteger(position) ? { position } : {}),
    ...(goal !== undefined ? { goal_id: goal } : {}),
    ...(typeof done === 'boolean' ? { done_at: done ? Date.now() : null } : {}),
  });
  return courseDto(owned('course_links', id, user));
}

/* ---------- certificado: um arquivo por curso (PDF ou imagem, até 4 MB) ---------- */
const CERTIFICATE_MAX = 4 * 1024 * 1024;
export function saveCertificate(user: User, id: string, content: unknown, contentType: string | undefined, encodedName: string | undefined): CourseLinkDto {
  const course = owned('course_links', id, user);
  if (!Buffer.isBuffer(content) || !content.length) throw badRequest('Envie o arquivo como corpo binário');
  if (content.length > CERTIFICATE_MAX) throw new HttpError(413, 'too_large', 'O certificado passa de 4 MB');
  const mime = (contentType ?? '').split(';')[0]!.trim().toLowerCase();
  if (!/^(application\/pdf|image\/(png|jpeg|webp))$/.test(mime)) throw badRequest('O certificado precisa ser PDF, PNG, JPG ou WEBP');
  let decoded = 'certificado';
  try { decoded = decodeURIComponent(encodedName ?? 'certificado'); } catch { /* nome estranho: fica o padrão */ }
  const name = decoded.replace(/[/\\\0]/g, '_').slice(0, 160);
  const media = randomHex(16);
  insert('media', { id: media, user_id: user.id, kind: 'certificate', mime, data: content, created_at: Date.now(), name });
  if (course.certificate_id) run("DELETE FROM media WHERE id=? AND user_id=? AND kind='certificate'", course.certificate_id, user.id);
  update('course_links', course.id, { certificate_id: media });
  return courseDto(owned('course_links', id, user));
}
export function removeCertificate(user: User, id: string): CourseLinkDto {
  const course = owned('course_links', id, user);
  if (course.certificate_id) run("DELETE FROM media WHERE id=? AND user_id=? AND kind='certificate'", course.certificate_id, user.id);
  update('course_links', course.id, { certificate_id: null });
  return courseDto(owned('course_links', id, user));
}
/** Login e senha do curso: qualquer sessão logada vê, sem pedir senha de novo. Vazio é válido. */
const plainOf = (value: unknown): string => (typeof value === 'string' ? value.slice(0, 500) : '');
export const hasCourseSecrets = (user: User): boolean => exists("SELECT 1 FROM course_links WHERE user_id=? AND (COALESCE(login,'')<>'' OR COALESCE(password,'')<>'') LIMIT 1", user.id);
export function courseSecret(user: User, id: string): { login: string; password: string } {
  const row = owned('course_links', id, user);
  return { login: row.login ?? '', password: row.password ?? '' };
}
export function setCourseSecret(user: User, id: string, body: unknown): { login: string; password: string } {
  const { login, password } = (body ?? {}) as Record<string, unknown>;
  update('course_links', owned('course_links', id, user).id, { login: plainOf(login), password: plainOf(password) });
  return courseSecret(user, id);
}
export function removeCourse(user: User, id: string) {
  remove('course_links', owned('course_links', id, user).id);
  return { deleted: id };
}

export function destroy(table: 'video_categories' | 'video_channels', user: User, id: string) {
  remove(table, owned(table, id, user).id);
  return { deleted: id };
}

export async function addChannel(user: User, { category_id, youtube_channel, name }: { category_id: string; youtube_channel: string; name?: string }) {
  owned('video_categories', category_id, user);
  const channelId = channelIdIn(youtube_channel);
  if (!channelId) {
    throw badRequest('youtube_channel must contain a channel id starting with UC (22 chars after). To find it from a @handle: open the channel page, view source and look for "channelId" or the canonical link youtube.com/channel/UC…');
  }
  if (exists('SELECT 1 FROM video_channels WHERE user_id=? AND youtube_channel_id=?', user.id, channelId)) throw conflict('channel_exists', 'This channel is already in your curation');
  const id = uid();
  insert('video_channels', { id, user_id: user.id, category_id, name: name || channelId, youtube_channel_id: channelId });
  const result = await refreshChannel(user, owned('video_channels', id, user));
  return { id, name: owned('video_channels', id, user).name, youtube_channel_id: channelId, ...result };
}

/** Os vídeos são do canal, então vão junto sem mudar nada neles. */
export function moveChannel(user: User, id: string, categoryId: string) {
  const channel = owned('video_channels', id, user), category = owned('video_categories', categoryId, user);
  update('video_channels', channel.id, { category_id: category.id });
  return { id: channel.id, name: channel.name, category_id: category.id };
}

/** Busca o que há de novo num canal. Se o YouTube falhar, guarda o erro no canal e segue. */
async function refreshChannel(user: User, channel: VideoChannelRow) {
  try {
    const [videos, shortVideos] = await Promise.all([latestVideos(channel.youtube_channel_id), latestShorts(channel.youtube_channel_id).catch(() => [])]);
    const save = `INSERT INTO videos (user_id,youtube_id,channel_id,title,channel_name,published_at,is_short) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id,youtube_id)`;
    transaction(() => {
      for (const video of shortVideos) run(`${save} DO NOTHING`, user.id, video.id, channel.id, video.title, video.channel || channel.name, video.published, 1);
      for (const video of videos) run(`${save} DO UPDATE SET title=excluded.title WHERE title<>excluded.title`, user.id, video.id, channel.id, video.title, video.channel || channel.name, video.published, 0);
      // o vídeo guardado pelo link chegou pelo canal: fica um só, com a estrela
      run(`UPDATE videos SET favorite_at=COALESCE(videos.favorite_at, s.favorite_at), watched_at=COALESCE(videos.watched_at, s.watched_at)
           FROM saved_videos s WHERE s.user_id=videos.user_id AND s.youtube_id=videos.youtube_id AND videos.user_id=? AND videos.is_short=0`, user.id);
      run('DELETE FROM saved_videos WHERE user_id=? AND youtube_id IN (SELECT youtube_id FROM videos WHERE user_id=? AND is_short=0)', user.id, user.id);
    });
    const isUnnamed = channel.name === channel.youtube_channel_id;
    update('video_channels', channel.id, { last_fetched_at: Date.now(), last_error: null, name: (isUnnamed && videos[0]?.channel) || channel.name });
    return { fetched: videos.length, shorts: shortVideos.length, ok: true };
  } catch (error) {
    update('video_channels', channel.id, { last_error: messageOf(error) });
    return { fetched: 0, ok: false, error: messageOf(error) };
  }
}
/** Todos os canais ao mesmo tempo; com `olderThanHours`, só os que estão há mais que isso sem busca. */
export async function refreshAll(user: User, olderThanHours = 0) {
  const channels = rowsOf('video_channels', user).filter(channel => (channel.last_fetched_at ?? 0) <= Date.now() - olderThanHours * HOUR);
  const results = await Promise.all(channels.map(async channel => ({ channel: channel.name, ...await refreshChannel(user, channel) })));
  const ok = results.filter(result => result.ok).length;
  return { channels: results.length, ok, failed: results.length - ok, results };
}

/* ---------- feed, busca e favoritos ---------- */
const NEWEST = 'ORDER BY v.published_at DESC';

export function feed(user: User, { category, perChannel, includeWatched }: { category?: string; perChannel: number; includeWatched: boolean }): VideoDto[] {
  const rows = category ? select(user, 0, `AND c.id=? ${NEWEST}`, category) : select(user, 0, NEWEST), shown = new Map<string, number>();
  return rows.filter(row => includeWatched || !row.watched_at).filter(({ channel_id }) => {
    shown.set(channel_id, (shown.get(channel_id) ?? 0) + 1);
    return shown.get(channel_id)! <= perChannel;
  }).map(videoDto);
}

/** Tira a terminação, para "jejum" achar "jejuar". */
const stem = (word: string): string => word.replace(/(mente|coes|cao|oes|ar|er|ir|ando|endo|indo|ado|ido|as|es|os|s|a|o|e)$/, '');
/** Cada palavra precisa aparecer: no título vale mais, no canal ou na categoria vale menos, e só a raiz vale o mínimo. */
function score(row: FullVideo, words: string[]): number {
  const title = plain(row.title), about = plain(`${row.channel_name} ${row.category_name ?? ''}`), stems = new Set(title.split(/\W+/).map(stem).filter(Boolean));
  let total = 0;
  for (const word of words) {
    const points = title.includes(word) ? 3 : about.includes(word) ? 2 : stems.has(stem(word)) ? 1 : 0;
    if (!points) return 0;
    total += points;
  }
  return total;
}
export function search(user: User, text: string, limit: number): VideoDto[] {
  const words = plain(text).split(/\s+/).filter(Boolean);
  if (!words.length) throw badRequest('q is required');
  return [...select(user, 0, NEWEST), ...savedVideos(user)].map(row => ({ row, points: score(row, words) })).filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points || b.row.published_at.localeCompare(a.row.published_at)).slice(0, limit).map(({ row }) => videoDto(row));
}
export const favorites = (user: User): VideoDto[] =>
  [...select(user, 0, 'AND v.favorite_at IS NOT NULL'), ...savedVideos(user)].sort((a, b) => b.favorite_at! - a.favorite_at!).map(videoDto);

/** Favorita um vídeo pelo link. O canal não precisa estar na curadoria; se o vídeo já veio de um, só ganha a estrela. */
export async function addFavorite(user: User, url: string): Promise<VideoDto> {
  const id = videoIdIn(url.trim());
  if (!id) throw badRequest('Cole o link de um vídeo do YouTube.');
  const isKnown = () => exists('SELECT 1 FROM videos WHERE user_id=? AND youtube_id=? AND is_short=0', user.id, id) || exists('SELECT 1 FROM saved_videos WHERE user_id=? AND youtube_id=?', user.id, id);
  const info = isKnown() ? {} : await videoInfo(id);
  if (!info) throw new HttpError(404, 'not_found', 'O YouTube não achou esse vídeo. Confira o link.');
  return transaction(() => {
    if (!isKnown()) insert('saved_videos', { user_id: user.id, youtube_id: id, title: info.title || 'Vídeo do YouTube', channel_name: info.channel || '', added_at: Date.now() });
    return mark(user, id, 'favorite_at', true);
  });
}

export function mark(user: User, youtubeId: string, what: 'watched_at' | 'favorite_at', on: boolean): VideoDto {
  const saved = () => one<SavedVideoRow>('SELECT * FROM saved_videos WHERE user_id=? AND youtube_id=?', user.id, youtubeId);
  const table = saved() ? 'saved_videos' : 'videos';
  const video = () => one<VideoRow>('SELECT * FROM videos WHERE user_id=? AND youtube_id=?', user.id, youtubeId);
  if (table === 'videos' && !video()) throw notFound('Video');
  run(`UPDATE ${table} SET ${what}=? WHERE user_id=? AND youtube_id=?`, on ? Date.now() : null, user.id, youtubeId);
  return videoDto(table === 'videos' ? video()! : savedAsVideo(saved()!));
}
