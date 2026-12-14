import { runActor } from '@linkedin-actors/core/runtime';
import { definition } from './actor.ts';

await runActor(definition);
