// Uma curadoria pronta (videos.json), para a tela Vídeos não começar vazia.
import { insert } from '../db/db.ts';
import { uid } from '../lib/util.ts';
import SEED from './videos.json' with { type: 'json' };

interface SeedVideo { id: string; title: string; published: string }
const { categories, videos, shorts }: { categories: typeof SEED.categories; videos: Record<string, SeedVideo[]>; shorts: Record<string, SeedVideo[]> } = SEED;

export function addVideos(user: { id: string }): void {
  const user_id = user.id;
  categories.forEach(({ name, channels }, position) => {
    const category_id = uid();
    insert('video_categories', { id: category_id, user_id, name, position });
    for (const { id: youtube_channel_id, name: channel_name } of channels) {
      const channel_id = uid(), add = (list: SeedVideo[] = [], is_short: 0 | 1) => list.forEach(({ id: youtube_id, title, published: published_at }) =>
        insert('videos', { user_id, youtube_id, channel_id, title, channel_name, published_at, is_short }, 'OR IGNORE'));
      insert('video_channels', { id: channel_id, user_id, category_id, name: channel_name, youtube_channel_id });
      add(videos[youtube_channel_id], 0);
      add(shorts[youtube_channel_id], 1);
    }
  });
}
