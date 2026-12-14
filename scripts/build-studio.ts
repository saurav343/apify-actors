import { mkdir, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const source = resolve(root, 'Frontend');
const output = resolve(root, 'dist-studio');
await mkdir(output, { recursive: true });
await build({
  entryPoints: [resolve(source, 'src/main.ts')], outfile: resolve(output, 'app.js'),
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true, legalComments: 'eof',
});
await Promise.all([
  copyFile(resolve(source, 'app.css'), resolve(output, 'app.css')),
  copyFile(resolve(root, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'), resolve(output, 'inter.woff2')),
]);
console.log('Built Actor Studio.');
