import type { LifeArea, VisionItemDto } from '../../../../shared/api.types.ts';
import { column, insert, owned, remove, rowsOf, run, update, value } from '../../db/db.ts';
import { dropImage, saveImage } from '../../db/images.ts';
import type { VisionRow } from '../../db/tables.ts';
import { mediaUrl, today, type User } from '../../game/user.ts';
import { iso } from '../../lib/dates.ts';
import { badRequest } from '../../lib/errors.ts';
import { uid } from '../../lib/util.ts';

export const visionDto = (row: VisionRow): VisionItemDto => ({
  id: row.id, kind: row.kind, year: row.year, title: row.title, text: row.text, author: row.author, image: mediaUrl(row.media_id) ?? (row.image_url || null),
  area: row.area, goal_id: row.goal_id, position: row.position, created_at: iso(row.created_at),
});
const item = (user: User, id: string): VisionItemDto => visionDto(owned('vision_items', id, user));
const thisYear = (user: User): number => Number(today(user).slice(0, 4));

export function board(user: User, year = thisYear(user)) {
  return {
    year, years: column<number>('SELECT DISTINCT year FROM vision_items WHERE user_id=? ORDER BY year DESC', user.id),
    items: rowsOf('vision_items', user, 'AND year=? ORDER BY position, created_at', year).map(visionDto),
  };
}

type VisionInput = Partial<{
  kind: VisionRow['kind']; title: string; text: string; author: string; image_url: string; image_data_url: string; area: LifeArea; goal_id: string; year: number; position: number;
}>;
export function create(user: User, { image_data_url, year = thisYear(user), ...fields }: VisionInput): VisionItemDto {
  if (fields.goal_id) owned('goals', fields.goal_id, user);
  const media = image_data_url ? saveImage(user, 'vision', image_data_url, 'image_data_url') : null, id = uid();
  if ((fields.kind ?? 'image') === 'image' && !media && !fields.image_url) throw badRequest('Image items need image_data_url or image_url');
  const nextPosition = value<number>('SELECT COALESCE(MAX(position),-1)+1 FROM vision_items WHERE user_id=? AND year=?', user.id, year);
  insert('vision_items', { kind: 'image', position: nextPosition, ...fields, id, user_id: user.id, year, media_id: media, created_at: Date.now() });
  return item(user, id);
}
export function edit(user: User, id: string, { image_data_url, ...changes }: VisionInput): VisionItemDto {
  const current = owned('vision_items', id, user);
  if (changes.goal_id) owned('goals', changes.goal_id, user);
  update('vision_items', id, { ...changes, media_id: image_data_url ? saveImage(user, 'vision', image_data_url, 'image_data_url') : undefined });
  if (image_data_url) dropImage(current.media_id);
  return item(user, id);
}
export function reorder(user: User, ids: unknown[]) {
  ids.forEach((id, position) => run('UPDATE vision_items SET position=? WHERE id=? AND user_id=?', position, String(id), user.id));
  return { ordered: ids.length };
}
export function destroy(user: User, id: string) {
  dropImage(owned('vision_items', id, user).media_id);
  remove('vision_items', id);
  return { deleted: id };
}
