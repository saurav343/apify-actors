import type { ActorDefinition } from '@linkedin-actors/core';
import { postsSearch } from '@linkedin-actors/domains/posts';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '11-posts-search',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: postsSearch,
};
