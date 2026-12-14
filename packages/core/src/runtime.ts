import { performance } from 'node:perf_hooks';
import { Actor, log } from 'apify';
import { ActorError } from './contracts.ts';
import type { ActorDefinition } from './contracts.ts';
import { execute } from './engine.ts';

export async function runActor(definition: ActorDefinition): Promise<void> {
  await Actor.main(async () => {
    const started = performance.now();
    let datasetWriteStarted = false;
    try {
      const result = execute(definition, await Actor.getInput());
      if (result.rows.length > 0) {
        datasetWriteStarted = true;
        await Actor.pushData(result.rows);
      }
      const summary = {
        actor: definition.id,
        status: 'SUCCEEDED',
        source: result.source,
        items: result.rows.length,
        processingDurationMs: Math.round(performance.now() - started),
        residentMemoryBytes: process.memoryUsage.rss(),
      };
      await Actor.setValue('RUN_SUMMARY', summary);
      log.info('Actor processing completed', summary);
    } catch (error: unknown) {
      const known = error instanceof ActorError;
      const code = known ? error.code : 'ACTOR_EXECUTION_FAILED';
      try {
        await Actor.setValue('RUN_SUMMARY', { actor: definition.id, status: 'FAILED', code, datasetWriteStarted });
      } catch {
        log.error('Failed to record run summary', { actor: definition.id, code });
      }
      // Report safe fixed error codes even if a dependency's error contains input or credentials.
      throw new Error(`${definition.id}: ${code}`);
    }
  });
}
