import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const srcDir = resolve(root, 'extension');
const outDir = resolve(root, 'dist-extension');
const iconsDir = resolve(outDir, 'icons');

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) !== 0 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const typeBytes = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBytes, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function renderSolidBadgePng(size: number): Buffer {
  // Renders a crisp indigo (#4f63dc) rounded-square badge with white horizontal stack accent lines matching Studio logo.
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const radius = Math.max(2, Math.round(size * 0.22));
  const bg = [79, 99, 220, 255] as const;
  const fg = [255, 255, 255, 255] as const;

  const insideRounded = (x: number, y: number): boolean => {
    const cx = x < radius ? radius - 0.5 : x >= size - radius ? size - radius - 0.5 : x;
    const cy = y < radius ? radius - 0.5 : y >= size - radius ? size - radius - 0.5 : y;
    const dx = x - cx;
    const dy = y - cy;
    return dx * dx + dy * dy <= radius * radius;
  };

  const isMarkPixel = (x: number, y: number): boolean => {
    const nx = x / size;
    const ny = y / size;
    const withinX = nx >= 0.24 && nx <= 0.76;
    if (!withinX) return false;
    const band1 = ny >= 0.31 && ny <= 0.40;
    const band2 = ny >= 0.48 && ny <= 0.56;
    const band3 = ny >= 0.64 && ny <= 0.72;
    return band1 || band2 || band3;
  };

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter none
    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;
      if (!insideRounded(x, y)) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
      } else if (isMarkPixel(x, y)) {
        raw[px] = fg[0];
        raw[px + 1] = fg[1];
        raw[px + 2] = fg[2];
        raw[px + 3] = fg[3];
      } else {
        raw[px] = bg[0];
        raw[px + 1] = bg[1];
        raw[px + 2] = bg[2];
        raw[px + 3] = bg[3];
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const typecheck = spawnSync(
  process.execPath,
  [resolve(root, 'node_modules/typescript/bin/tsc'), '-p', resolve(srcDir, 'tsconfig.json'), '--noEmit'],
  { cwd: root, stdio: 'inherit', timeout: 60_000 },
);
if (typecheck.status !== 0) {
  throw new Error('Extension TypeScript check failed.');
}

await mkdir(iconsDir, { recursive: true });

await Promise.all([
  build({
    entryPoints: [resolve(srcDir, 'src/background/service-worker.ts')],
    outfile: resolve(outDir, 'background.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'chrome120',
    minify: true,
    legalComments: 'eof',
  }),
  build({
    entryPoints: [resolve(srcDir, 'src/popup/popup.ts')],
    outfile: resolve(outDir, 'popup.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'chrome120',
    minify: true,
    legalComments: 'eof',
  }),
  build({
    entryPoints: [resolve(srcDir, 'src/content/page-agent.ts')],
    outfile: resolve(outDir, 'content-agent.js'),
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'chrome120',
    minify: true,
    legalComments: 'eof',
  }),
  copyFile(resolve(srcDir, 'manifest.json'), resolve(outDir, 'manifest.json')),
  copyFile(resolve(srcDir, 'src/popup/popup.html'), resolve(outDir, 'popup.html')),
  copyFile(resolve(srcDir, 'src/popup/popup.css'), resolve(outDir, 'popup.css')),
  writeFile(resolve(iconsDir, 'icon16.png'), renderSolidBadgePng(16)),
  writeFile(resolve(iconsDir, 'icon48.png'), renderSolidBadgePng(48)),
  writeFile(resolve(iconsDir, 'icon128.png'), renderSolidBadgePng(128)),
]);

process.stdout.write('Built Actor Studio Browser Agent MV3 extension to dist-extension/.\n');
