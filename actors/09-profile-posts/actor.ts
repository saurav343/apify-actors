import type { ActorDefinition } from '@linkedin-actors/core';
import { profilePosts } from '@linkedin-actors/domains/posts';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '09-profile-posts',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: profilePosts,
};
