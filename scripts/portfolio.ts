import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const workspace = resolve(import.meta.dirname, '..');
export const manifestPath = resolve(workspace, 'release-manifest.json');

export interface ReleaseActor {
  number: number;
  actorName: string;
  title: string;
  implementationPath: string;
  referenceActor: string;
  workstream: string;
  supportedCapabilities: string[];
  sourceStatus: string;
  inputContractStatus: string;
  unitTestStatus: string;
  artifactStatus: string;
  dockerBuildStatus: string;
  dockerSmokeStatus: string;
  localApiStatus?: string;
  standaloneStatus?: string;
  studioFormStatus?: 'SYNTHETIC_TEST_PASSED';
  deploymentStatus: string;
  actorId: string | null;
  consoleUrl: string | null;
  buildId: string | null;
  artifactPath?: string;
  artifactFingerprint?: string;
  localImage?: string;
}

interface Manifest {
  version: string;
  deliveryMode?: 'local';
  studio?: { entry: string; start: string; browserStatus: 'SYNTHETIC_TEST_PASSED'; evidence: string };
  actors: ReleaseActor[];
}

export const artifactFiles = [
  '.actor/actor.json', '.actor/input_schema.json', '.actor/output_schema.json', '.actor/dataset_schema.json',
  'Dockerfile', 'README.md', 'main.mjs', 'package.json', 'package-lock.json',
] as const;

export function loadManifest(): Manifest {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest;
  if (manifest.actors.length !== 20) throw new Error('Expected 20 Actor definitions.');
  const numbers = new Set<number>();
  const names = new Set<string>();
  for (const actor of manifest.actors) {
    if (!/^actors\/(?:0[1-9]|1\d|20)-[a-z0-9-]+$/.test(actor.implementationPath) ||
        !/^scoped-[a-z0-9-]+$/.test(actor.actorName) ||
        Number(actor.implementationPath.slice(7, 9)) !== actor.number ||
        numbers.has(actor.number) || names.has(actor.actorName)) {
      throw new Error('Invalid or duplicated Actor manifest entry.');
    }
    numbers.add(actor.number);
    names.add(actor.actorName);
  }
  return manifest;
}

export function saveManifest(manifest: Manifest): void {
  const tempPath = `${manifestPath}.${randomUUID()}.tmp`;
  writeFileSync(tempPath, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
  renameSync(tempPath, manifestPath);
}

export function fingerprint(directory: string): string {
  const hash = createHash('sha256');
  for (const path of artifactFiles) {
    const content = readFileSync(resolve(directory, path));
    hash.update(`${path}:${content.length}:`);
    hash.update(content);
  }
  return hash.digest('hex');
}

export function currentArtifact(actor: ReleaseActor): string {
  const path = actor.artifactPath;
  if (!path || !/^dist-actors\/build-[^/]+\/scoped-[a-z0-9-]+$/.test(path) ||
      path.split('/').at(-1) !== actor.actorName || !actor.artifactFingerprint) {
    throw new Error(`Build a standalone artifact for ${actor.number} first.`);
  }
  const directory = resolve(workspace, path);
  if (fingerprint(directory) !== actor.artifactFingerprint) {
    throw new Error(`Standalone artifact changed after build for ${actor.number}.`);
  }
  return directory;
}
