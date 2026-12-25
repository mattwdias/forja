// Os arquivos de uma conversa: sobem antes da mensagem (POST /api/assistant/attachments) e ela leva os ids.
import type { AttachmentDto } from '../../../../shared/api.types.ts';
import { insert, one, run } from '../../db/db.ts';
import type { User } from '../../game/user.ts';
import { badRequest, HttpError } from '../../lib/errors.ts';
import { randomHex } from '../../lib/util.ts';

const MAX_FILE = 4 * 1024 * 1024; // na AWS cada chamada aceita até ~6 MB (o app reduz as fotos antes)
const MAX_PER_MESSAGE = 10, MAX_NAME = 160;

const attachmentDto = ({ id, name, mime, size }: { id: string; name: string | null; mime: string; size: number }): AttachmentDto =>
  ({ id, name: name || 'arquivo', mime, size, url: `/media/${id}` });

export function save(user: User, content: unknown, contentType: string | undefined, encodedName: string | undefined): AttachmentDto {
  if (!Buffer.isBuffer(content) || !content.length) throw badRequest('Send the file as the raw request body');
  if (content.length > MAX_FILE) throw new HttpError(413, 'too_large', 'File is larger than 4 MB');
  const id = randomHex(16), mime = (contentType ?? '').split(';')[0]!.trim().toLowerCase() || 'application/octet-stream';
  const name = decodeName(encodedName ?? 'arquivo').replace(/[/\\\0]/g, '_').slice(0, MAX_NAME);
  insert('media', { id, user_id: user.id, kind: 'chat', mime, data: content, created_at: Date.now(), name });
  return attachmentDto({ id, name, mime, size: content.length });
}
function decodeName(name: string): string {
  try { return decodeURIComponent(name); } catch { return 'arquivo'; }
}

export const attachmentIds = (ids: unknown[] = []): string[] => ids.slice(0, MAX_PER_MESSAGE).map(String);
export const attachments = (user: User, ids: string[]): AttachmentDto[] => ids.map(id => {
  const file = one<{ id: string; name: string | null; mime: string; size: number }>("SELECT id, name, mime, length(data) size FROM media WHERE id=? AND user_id=? AND kind='chat'", id, user.id);
  if (!file) throw badRequest(`Unknown attachment: ${id}`);
  return attachmentDto(file);
});
export const remove = (user: User, files: AttachmentDto[]): void => files.forEach(({ id }) => run("DELETE FROM media WHERE id=? AND user_id=? AND kind='chat'", id, user.id));
