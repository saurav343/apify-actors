import type { ActorDefinition } from '@linkedin-actors/core';
import { companyPostsBatch } from '@linkedin-actors/domains/posts';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '08-company-posts-batch',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: companyPostsBatch,
};
