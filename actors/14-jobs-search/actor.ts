import type { ActorDefinition } from '@linkedin-actors/core';
import { jobSearch } from '@linkedin-actors/domains/jobs';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '14-jobs-search',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: jobSearch,
};
