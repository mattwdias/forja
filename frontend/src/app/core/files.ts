import type { IconName } from '../ui/icon/icons';
import { LOCALE } from './i18n/language';

export const fileIcon = (mime: string): IconName =>
  mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'volume' : mime.startsWith('video/') ? 'film' : mime.includes('pdf') ? 'book' : 'note';

export const fileSize = (bytes: number) => bytes > 1048576
  ? `${(bytes / 1048576).toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
