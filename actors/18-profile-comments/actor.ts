import type { ActorDefinition } from '@linkedin-actors/core';
import { profileComments } from '@linkedin-actors/domains/engagement';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '18-profile-comments',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: profileComments,
};
