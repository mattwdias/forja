import type { IconName } from '../ui/icon/icons';
import { LOCALE } from './i18n/language';

export const fileIcon = (mime: string): IconName =>
  mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'volume' : mime.startsWith('video/') ? 'film' : mime.includes('pdf') ? 'book' : 'note';

export const fileSize = (bytes: number) => bytes > 1048576
  ? `${(bytes / 1048576).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Nome de arquivo seguro em Windows, Mac e Linux. */
export const safeName = (text: string) =>
  text.replace(/[/\\:*?"<>|\x00-\x1f]/g, '-').replace(/^[.\s]+/, '').replace(/\s+/g, ' ').trim().slice(0, 80);

/** Entrega um arquivo feito no aparelho, como um download comum. */
export function download(file: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
