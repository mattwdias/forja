// GET /media/:id: imagens e arquivos enviados. Não pede token: o id é aleatório e impossível de adivinhar.
import type { Request, Response } from 'express';
import { one } from '../db/db.ts';
import type { Media } from '../db/tables.ts';
import { messageOf } from '../lib/util.ts';
import { loadMedia, mediaShortcut, withStore } from './store.ts';

const FOREVER = 'private, max-age=31536000, immutable';

export async function serveMedia(req: Request<{ id: string }>, res: Response): Promise<void> {
  const { id } = req.params, isDownload = !!req.query.download;
  // erro ou resposta vazia não pode ficar no cache do navegador: o ano inteiro vale só para os bytes certos
  const fail = (status: 404 | 503) => void res.set('Cache-Control', 'no-store').status(status).end();
  const quick = isDownload ? null : await mediaShortcut(id).catch(error => logFailure(id, error)); // se falhar, segue pelo caminho normal
  if (quick) return void res.set({ 'Content-Type': quick.mime, 'Cache-Control': FOREVER }).send(quick.data);

  let file: Media | undefined;
  try {
    file = await withStore(req, async () => {
      await loadMedia([id]);
      return one<Media>('SELECT * FROM media WHERE id=?', id);
    }, 0, id);
  } catch (error) {
    logFailure(id, error);
    return fail(503);
  }
  if (!file) return fail(404);
  if (!file.data?.length) {
    logFailure(id, 'bytes vazios');
    return fail(503);
  }
  if (file.name) res.set('Content-Disposition', `${isDownload ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  if (!isHarmless(file.mime)) res.set({ 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'" });
  res.set({ 'Content-Type': file.mime, 'Cache-Control': FOREVER }).send(file.data);
}
/** O navegador só mostra. O resto (svg, html…) poderia rodar código no endereço do app: abre isolado. */
const isHarmless = (mime: string): boolean => (/^(image|audio|video)\//.test(mime) || mime === 'application/pdf') && !/svg|xml|html/.test(mime);
function logFailure(id: string, error: unknown): null {
  console.error('media', id, messageOf(error));
  return null;
}
