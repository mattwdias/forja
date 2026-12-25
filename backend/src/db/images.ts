// Imagens que a pessoa envia (foto, fundo, vision board): chegam em base64 e ficam na tabela media, com id impossível de adivinhar.
import { badRequest } from '../lib/errors.ts';
import { randomHex } from '../lib/util.ts';
import { insert, remove } from './db.ts';
import type { Media } from './tables.ts';

const MAX_BYTES = 8 * 1024 * 1024;

/** Guarda a imagem (data:image/...;base64,...) e devolve o id. `field` é o nome do campo no pedido, para a mensagem de erro. */
export function saveImage(user: { id: string }, kind: Media['kind'], dataUrl: unknown, field: string): string {
  const [, mime, content] = /^data:(image\/(?:png|jpe?g|webp|gif));base64,(.+)$/.exec(String(dataUrl ?? '')) ?? [];
  if (!mime || !content) throw badRequest(`${field} must be a base64 image: data:image/jpeg;base64,...`);
  const data = Buffer.from(content, 'base64');
  if (data.length > MAX_BYTES) throw badRequest('Image too large (max 8 MB)');
  const id = randomHex(16);
  insert('media', { id, user_id: user.id, kind, mime, data, created_at: Date.now() });
  return id;
}
export function dropImage(id: string | null): void {
  if (id) remove('media', id);
}
