import type { ActorDefinition } from '@linkedin-actors/core';
import { profileReactions } from '@linkedin-actors/domains/engagement';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '16-profile-reactions',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: profileReactions,
};
