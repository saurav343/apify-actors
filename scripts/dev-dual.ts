import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

function launchService(name: string, args: string[], colorPrefix: string) {
  const child = spawn(process.execPath, args, {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout?.on('data', chunk => {
    process.stdout.write(`[${colorPrefix}] ${String(chunk)}`);
  });
  child.stderr?.on('data', chunk => {
    process.stderr.write(`[${colorPrefix}] ${String(chunk)}`);
  });
  child.on('exit', (code, signal) => {
    process.stdout.write(`[${colorPrefix}] exited (${signal ?? code ?? 0})\n`);
  });
  return { name, child };
}

const services = [
  launchService('mode-a', ['--env-file-if-exists=.env.local', 'packages/backend/src/main.ts'], 'ModeA:8787'),
  launchService('mode-b', ['packages/browser-service/src/main.ts'], 'ModeB:8788'),
];

let stopping = false;
function shutdown(signal: string): void {
  if (stopping) return;
  stopping = true;
  process.stdout.write(`Shutting down dual acquisition services (${signal})...\n`);
  for (const svc of services) {
    if (!svc.child.killed) svc.child.kill('SIGTERM');
  }
  setTimeout(() => {
    for (const svc of services) {
      if (!svc.child.killed) svc.child.kill('SIGKILL');
    }
    process.exit(0);
  }, 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
