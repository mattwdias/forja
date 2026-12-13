// Lê o arquivo .env da raiz do projeto (se existir) para process.env, sem sobrescrever o que já veio do terminal.
// Formato: uma variável por linha, NOME=valor. Linhas com # são comentário. O .env fica fora do git.
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', '..', '.env');
try {
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch (e) { if (e.code !== 'ENOENT') console.warn('  .env:', e.message); }
