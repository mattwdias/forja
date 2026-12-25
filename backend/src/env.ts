// Lê o .env da raiz (se existir) para process.env, sem mudar o que já veio do terminal. Importe antes de tudo.
// Formato: NOME=valor, uma por linha; linhas com # são comentário. O .env fica fora do git.
import fs from 'node:fs';
import { PATHS } from './paths.ts';

if (fs.existsSync(PATHS.env)) {
  for (const line of fs.readFileSync(PATHS.env, 'utf8').split(/\r?\n/)) {
    const [, name, value] = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line) ?? [];
    if (name && value !== undefined && process.env[name] === undefined) process.env[name] = value.replace(/^(['"])(.*)\1$/, '$2');
  }
}
