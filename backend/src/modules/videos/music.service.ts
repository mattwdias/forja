// Música de fundo do app: uma lista de faixas do YouTube, tocadas em sequência.
import type { MusicSettings } from '../../../../shared/api.types.ts';
import { transaction } from '../../db/db.ts';
import { loadUser, saveUser, type User } from '../../game/user.ts';
import { badRequest, notFound } from '../../lib/errors.ts';
import { clamp } from '../../lib/util.ts';
import { trackInfo, videoIdIn } from './youtube.ts';

const NAME_MAX = 120;

function save(user: User): MusicSettings {
  saveUser(user);
  return user.settings.music;
}
export function configure(user: User, { volume, enabled }: { volume?: number; enabled?: boolean }): MusicSettings {
  const { music } = user.settings;
  if (volume !== undefined) music.volume = clamp(volume, 0, 100);
  music.enabled = enabled ?? music.enabled;
  return save(user);
}
export async function addTrack(user: User, { video, title, artist }: { video: string; title?: string; artist?: string }): Promise<MusicSettings> {
  const id = videoIdIn(video);
  if (!id) throw badRequest('video must be a YouTube link or an 11-character video id');
  const info = title ? {} : await trackInfo(id);
  return transaction(() => {
    const fresh = loadUser(user.id)!, { tracks } = fresh.settings.music; // relê: o YouTube pode ter demorado
    if (!tracks.some(track => track.video_id === id)) {
      tracks.push({ video_id: id, title: (title || info.title || '').slice(0, NAME_MAX), artist: (artist || info.artist || '').slice(0, NAME_MAX) });
    }
    return save(fresh);
  });
}
export function editTrack(user: User, videoId: string, { title, artist }: { title?: string; artist?: string }): MusicSettings {
  const track = user.settings.music.tracks.find(({ video_id }) => video_id === videoId);
  if (!track) throw notFound('Track');
  track.title = title?.slice(0, NAME_MAX) ?? track.title;
  track.artist = artist?.slice(0, NAME_MAX) ?? track.artist;
  return save(user);
}
export function removeTrack(user: User, videoId: string): MusicSettings {
  const { music } = user.settings, left = music.tracks.filter(({ video_id }) => video_id !== videoId);
  if (left.length === music.tracks.length) throw notFound('Track');
  music.tracks = left;
  return save(user);
}
