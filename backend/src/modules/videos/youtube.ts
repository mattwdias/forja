// O que o app pega do YouTube, sem chave de API: os feeds públicos (RSS) dos canais e o título de um vídeo (oEmbed).
// O YouTube pode bloquear IPs de datacenter. Da AWS ele responde; se parar, rode o servidor na sua máquina.
const RSS = 'https://www.youtube.com/feeds/videos.xml?';

export interface FeedVideo { id: string; title: string; channel: string; published: string }

const unescape = (text: string): string =>
  text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'").replace(/&amp;/g, '&');
function tag(xml: string, name: string): string {
  const [, content] = new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`).exec(xml) ?? [];
  return content ? unescape(content.trim()) : '';
}
const parseFeed = (xml: string): FeedVideo[] =>
  [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, entry = '']) => ({
    id: tag(entry, 'yt:videoId'), title: tag(entry, 'title'), channel: tag(entry, 'name'), published: tag(entry, 'published'),
  })).filter(video => video.id);

async function feed(query: string): Promise<FeedVideo[]> {
  const response = await fetch(RSS + query, { headers: { 'user-agent': 'sigo-feed' }, signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`${RSS}${query} -> ${response.status}`);
  return parseFeed(await response.text());
}

/** As listas automáticas de um canal têm o id dele com outro prefixo. */
const playlist = (kind: 'UULF' | 'UUSH' | 'UULV', channelId: string) => feed(`playlist_id=${kind}${channelId.slice(2)}`);
const wholeChannel = (channelId: string) => feed('channel_id=' + channelId);
const longVideos = (channelId: string) => playlist('UULF', channelId);

export async function latestVideos(channelId: string): Promise<FeedVideo[]> {
  try {
    return await longVideos(channelId).catch(() => wholeChannel(channelId));
  } catch {
    throw new Error('YouTube feed unreachable (404/blocked). Run the server on your own machine.');
  }
}
/** Pela lista de Shorts do canal ou, sem ela, por eliminação: tudo menos os longos e as lives. */
export async function latestShorts(channelId: string): Promise<FeedVideo[]> {
  const direct = await playlist('UUSH', channelId).catch(() => []);
  if (direct.length) return direct;
  const everything = await wholeChannel(channelId);
  const longs = await longVideos(channelId); // sem ela não dá para eliminar: melhor nenhum Short do que Short errado
  const lives = await playlist('UULV', channelId).catch(() => []);
  const others = new Set([...longs, ...lives].map(video => video.id));
  return everything.filter(video => !others.has(video.id));
}

/** O id do canal (UC…) num link ou sozinho. */
export const channelIdIn = (text: string): string | null => /(UC[0-9A-Za-z_-]{22})/.exec(text)?.[1] ?? null;
/** O id de um vídeo num link ou sozinho. */
export const videoIdIn = (text: string): string | null => /(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/.exec(text)?.[1] ?? (/^[\w-]{11}$/.test(text) ? text : null);

/** Título e canal de um vídeo. null: não existe. Se o YouTube não responde ou não diz (privado, bloqueio): {}. */
export async function videoInfo(videoId: string): Promise<{ title?: string; channel?: string } | null> {
  try {
    const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + videoId)}`, { signal: AbortSignal.timeout(5000) });
    if ([400, 404].includes(response.status)) return null;
    if (!response.ok) return {};
    const { title, author_name } = await response.json() as { title?: string; author_name?: string };
    return { title, channel: author_name };
  } catch { return {}; }
}

/** Título e artista de uma música. "Artista - Música" vira os dois campos. */
export async function trackInfo(videoId: string): Promise<{ title?: string; artist?: string }> {
  try {
    const video = encodeURIComponent('https://www.youtube.com/watch?v=' + videoId);
    const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${video}`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return {};
    const { title: full = '', author_name = '' } = await response.json() as { title?: string; author_name?: string }, dash = full.indexOf(' - ');
    return dash > 0 ? { artist: full.slice(0, dash).trim(), title: full.slice(dash + 3).trim() } : { title: full, artist: author_name.replace(/ - Topic$/, '') };
  } catch { return {}; }
}
