// Depois do Angular: os workers de voz (dist/voz-*.js) e a versão do service worker.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

await build({
  bundle: true, minify: true, target: 'es2022', legalComments: 'none',
  entryPoints: ['voz-ouvido', 'voz-fala', 'voz-microfone'].map(name => `src/workers/${name}.ts`), outdir: 'dist', format: 'esm', tsconfig: 'tsconfig.worker.json',
});

// cada versão do app tem o seu cache: o service worker guarda a página, o programa, o estilo e as telas dela, e apaga os antigos
const files = await readdir('dist'), app = files.filter(file => /^(main|styles)-/.test(file)), screens = files.filter(file => /^chunk-.*\.js$/.test(file));
const version = createHash('sha256').update(await readFile('dist/index.html')).digest('hex').slice(0, 12);
const worker = await readFile('dist/sw.js', 'utf8'), stamped = worker.replace(/^const BUILD = .*$/m, `const BUILD = ${JSON.stringify({ version, files: app, screens })};`);
if (stamped === worker) throw new Error('sw.js: não achei a linha "const BUILD = …"');
await writeFile('dist/sw.js', stamped);

// cada tela deve baixar um arquivo só (o porquê está em src/app/shared.ts)
for (const file of files.filter(name => name.startsWith('chunk-'))) {
  const shared = (await readFile(`dist/${file}`, 'utf8')).match(/from"\.\/(chunk-[^"]+)"/g);
  if (shared) throw new Error(`dist/${file} depende de outros pedaços (${shared.join(', ')}). Alguma peça é usada por mais de uma tela: ponha em src/app/shared.ts.`);
}

console.log(`ok: os workers de voz e o service worker ${version}`);
