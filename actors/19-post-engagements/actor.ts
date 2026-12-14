import type { ActorDefinition } from '@linkedin-actors/core';
import { postEngagements } from '@linkedin-actors/domains/engagement';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '19-post-engagements',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: postEngagements,
};
