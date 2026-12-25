// Depois do Angular: os workers de voz (dist/voz-*.js), o companion (dist/companion.html, um arquivo só) e a versão do service worker.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const common = { bundle: true, minify: true, target: 'es2022', legalComments: 'none' };

await build({ ...common, entryPoints: ['voz-ouvido', 'voz-fala', 'voz-microfone'].map(name => `src/workers/${name}.ts`), outdir: 'dist', format: 'esm', tsconfig: 'tsconfig.worker.json' });

const { outputFiles } = await build({ ...common, entryPoints: ['src/companion/main.ts', 'src/companion/companion.css'], outdir: 'companion', format: 'iife', write: false, tsconfig: 'tsconfig.companion.json' });
const output = extension => outputFiles.find(({ path }) => path.endsWith(extension)).text.trim();
const page = (await readFile('src/companion/companion.html', 'utf8'))
  .replace('<!-- estilos -->', () => `<style>${output('.css')}</style>`)
  .replace('<!-- programa -->', () => `<script>${output('.js').replace(/<\/script/g, '<\\/script')}</script>`);
await writeFile('dist/companion.html', page);

// cada versão do app tem o seu cache: o service worker guarda a página, o programa, o estilo e as telas dela, e apaga os antigos
const files = await readdir('dist'), app = files.filter(file => /^(main|styles)-/.test(file)), screens = files.filter(file => /^chunk-.*\.js$/.test(file));
const version = createHash('sha256').update(await readFile('dist/index.html')).update(page).digest('hex').slice(0, 12);
const worker = await readFile('dist/sw.js', 'utf8'), stamped = worker.replace(/^const BUILD = .*$/m, `const BUILD = ${JSON.stringify({ version, files: app, screens })};`);
if (stamped === worker) throw new Error('sw.js: não achei a linha "const BUILD = …"');
await writeFile('dist/sw.js', stamped);

// cada tela deve baixar um arquivo só (o porquê está em src/app/shared.ts)
for (const file of files.filter(name => name.startsWith('chunk-'))) {
  const shared = (await readFile(`dist/${file}`, 'utf8')).match(/from"\.\/(chunk-[^"]+)"/g);
  if (shared) throw new Error(`dist/${file} depende de outros pedaços (${shared.join(', ')}). Alguma peça é usada por mais de uma tela: ponha em src/app/shared.ts.`);
}

console.log(`ok: dist/companion.html (${page.length} bytes), os workers de voz e o service worker ${version}`);
