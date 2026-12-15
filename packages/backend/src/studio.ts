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

export async function serveStudio(path: string, response: ServerResponse, browserServiceOrigin?: string): Promise<void> {
  const [file, contentType] = assets.get(path)!;
  const connectSources = ["'self'", 'http://127.0.0.1:8788', 'http://localhost:8788'];
  if (browserServiceOrigin && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/u.test(browserServiceOrigin) && !connectSources.includes(browserServiceOrigin)) {
    connectSources.push(browserServiceOrigin);
  }
  try {
    const body = await readFile(resolve(workspace, file!));
    response.setHeader(
      'Content-Security-Policy',
      `default-src 'self'; connect-src ${connectSources.join(' ')}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
    );
    response.writeHead(200, { 'Content-Type': contentType!, 'Content-Length': body.length });
    response.end(body);
  } catch {
    response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Actor Studio assets are unavailable. Start with npm run start:app.');
  }
}
