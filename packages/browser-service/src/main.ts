import { isIP } from 'node:net';
import { createBrowserServiceServer } from './server.ts';

const host = process.env['BROWSER_SERVICE_HOST'] ?? '127.0.0.1';
const port = Number(process.env['BROWSER_SERVICE_PORT'] ?? '8788');
if (!isIP(host) || !Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error('Configure BROWSER_SERVICE_HOST as a valid IP and BROWSER_SERVICE_PORT as a valid TCP port.');
}
if (['0.0.0.0', '::'].includes(host)) {
  throw new Error('Browser Acquisition Service must bind only to a loopback address.');
}

const studioOrigins = process.env['BROWSER_SERVICE_STUDIO_ORIGINS']
  ?.split(',')
  .map(v => v.trim())
  .filter(Boolean);
const approvedLocalTestHosts = process.env['BROWSER_SERVICE_TEST_HOSTS']
  ?.split(',')
  .map(v => v.trim())
  .filter(Boolean);

const server = createBrowserServiceServer({
  port,
  ...(studioOrigins?.length ? { studioOrigins } : {}),
  ...(approvedLocalTestHosts?.length ? { approvedLocalTestHosts } : {}),
});

function shutdown(signal: string): void {
  process.stdout.write(`Stopping Browser Acquisition Service (${signal})...\n`);
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

server.listen(port, host, () => {
  process.stdout.write(`Browser Acquisition Service (Mode B) listening on http://${host.includes(':') ? `[${host}]` : host}:${port}\n`);
});
