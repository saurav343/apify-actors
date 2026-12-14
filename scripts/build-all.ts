import { copyFileSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { build } from 'esbuild';
import { fingerprint, loadManifest, saveManifest, workspace } from './portfolio.ts';

const manifest = loadManifest();
const artifacts = resolve(workspace, 'dist-actors');
mkdirSync(artifacts, { recursive: true });
const out = mkdtempSync(resolve(artifacts, 'build-'));
const runtime = resolve(workspace, 'deployment/runtime');
const runtimePackage = JSON.parse(readFileSync(resolve(runtime, 'package.json'), 'utf8')) as {
  dependencies: Record<string, string>;
};
const corePackage = JSON.parse(readFileSync(resolve(workspace, 'packages/core/package.json'), 'utf8')) as {
  dependencies: Record<string, string>;
  devDependencies: { apify: string };
};
const runtimeDependencies = { ...corePackage.dependencies, apify: corePackage.devDependencies.apify };
if (Object.keys(runtimePackage.dependencies).length !== Object.keys(runtimeDependencies).length ||
    Object.entries(runtimeDependencies).some(([name, version]) => runtimePackage.dependencies[name] !== version)) {
  throw new Error('The standalone runtime dependencies must match the shared core and its Apify adapter.');
}

for (const actor of manifest.actors) {
  const source = resolve(workspace, actor.implementationPath);
  const target = resolve(out, actor.actorName);
  mkdirSync(resolve(target, '.actor'), { recursive: true });
  for (const file of ['actor.json', 'input_schema.json', 'output_schema.json', 'dataset_schema.json']) {
    copyFileSync(resolve(source, '.actor', file), resolve(target, '.actor', file));
  }
  copyFileSync(resolve(source, 'Dockerfile'), resolve(target, 'Dockerfile'));
  copyFileSync(resolve(source, 'README.md'), resolve(target, 'README.md'));
  for (const file of ['package.json', 'package-lock.json']) {
    copyFileSync(resolve(runtime, file), resolve(target, file));
  }
  await build({
    entryPoints: [resolve(source, 'main.ts')],
    outfile: resolve(target, 'main.mjs'),
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'esm',
    external: Object.keys(runtimePackage.dependencies),
    legalComments: 'eof',
  });
  const hash = fingerprint(target);
  if (actor.artifactFingerprint !== hash) {
    actor.dockerBuildStatus = 'NOT_RUN';
    actor.dockerSmokeStatus = 'NOT_RUN';
    delete actor.localImage;
    delete actor.standaloneStatus;
  }
  actor.artifactFingerprint = hash;
  actor.artifactPath = `dist-actors/${basename(out)}/${actor.actorName}`;
  actor.artifactStatus = 'BUILD_READY';
}
saveManifest(manifest);
console.log(`Built ${manifest.actors.length} standalone, fingerprinted Actor artifacts.`);
