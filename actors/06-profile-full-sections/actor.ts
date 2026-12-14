import type { ActorDefinition } from '@linkedin-actors/core';
import { profileFullSections } from '@linkedin-actors/domains/profiles';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '06-profile-full-sections',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: profileFullSections,
};
