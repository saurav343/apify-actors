import type { ActorDefinition } from '@linkedin-actors/core';
import { companyPosts } from '@linkedin-actors/domains/posts';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '12-company-posts',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: companyPosts,
};
