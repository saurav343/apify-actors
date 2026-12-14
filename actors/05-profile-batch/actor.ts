import type { ActorDefinition } from '@linkedin-actors/core';
import { profileBatch } from '@linkedin-actors/domains/profiles';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '05-profile-batch',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: profileBatch,
};
