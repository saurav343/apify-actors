import type { ActorDefinition } from '@linkedin-actors/core';
import { massProfilePosts } from '@linkedin-actors/domains/posts';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '10-mass-profile-posts',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: massProfilePosts,
};
