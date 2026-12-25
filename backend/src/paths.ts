// Onde ficam os arquivos. No computador este código roda de backend/src; na Lambda, um arquivo só (lambda.mjs)
// na raiz do pacote, com o site ao lado (infra/deploy.sh).
import path from 'node:path';

const here = import.meta.dirname;
const packaged = path.basename(here) !== 'src';
const backend = packaged ? here : path.join(here, '..');

export const PATHS = {
  env: path.join(backend, '..', '.env'),
  database: path.join(backend, 'data', 'forja.db'),
  voiceModels: path.join(backend, 'data', 'ai'),
  /** pastas de notas prontas para importar (fora do git) */
  noteBundles: path.join(backend, 'import'),
  site: packaged ? path.join(here, 'site') : path.join(backend, '..', 'frontend', 'dist'),
};
