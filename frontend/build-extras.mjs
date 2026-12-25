// O que fica fora do Angular: os workers de voz (dist/voz-*.js) e o companion (dist/companion.html, um arquivo só).
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

const common = { bundle: true, minify: true, target: 'es2022', legalComments: 'none' };

await build({ ...common, entryPoints: ['voz-ouvido', 'voz-fala', 'voz-microfone'].map(name => `src/workers/${name}.ts`), outdir: 'dist', format: 'esm', tsconfig: 'tsconfig.worker.json' });

const { outputFiles } = await build({ ...common, entryPoints: ['src/companion/main.ts', 'src/companion/companion.css'], outdir: 'companion', format: 'iife', write: false, tsconfig: 'tsconfig.companion.json' });
const output = extension => outputFiles.find(({ path }) => path.endsWith(extension)).text.trim();
const page = (await readFile('src/companion/companion.html', 'utf8'))
  .replace('<!-- estilos -->', () => `<style>${output('.css')}</style>`)
  .replace('<!-- programa -->', () => `<script>${output('.js').replace(/<\/script/g, '<\\/script')}</script>`);
await writeFile('dist/companion.html', page);
console.log(`ok: dist/companion.html (${page.length} bytes) e os workers de voz`);
