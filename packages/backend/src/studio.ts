import { readFile } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { resolve } from 'node:path';

const assets = new Map([
  ['/', ['Frontend/index.html', 'text/html; charset=utf-8']],
  ['/studio/app.js', ['dist-studio/app.js', 'text/javascript; charset=utf-8']],
  ['/studio/app.css', ['dist-studio/app.css', 'text/css; charset=utf-8']],
  ['/studio/inter.woff2', ['dist-studio/inter.woff2', 'font/woff2']],
]);
const workspace = resolve(import.meta.dirname, '../../..');

export function isStudioPath(path: string): boolean { return assets.has(path); }

export async function serveStudio(path: string, response: ServerResponse): Promise<void> {
  const [file, contentType] = assets.get(path)!;
  try {
    const body = await readFile(resolve(workspace, file!));
    response.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    response.writeHead(200, { 'Content-Type': contentType!, 'Content-Length': body.length });
    response.end(body);
  } catch {
    response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Actor Studio assets are unavailable. Start with npm run start:app.');
  }
}
