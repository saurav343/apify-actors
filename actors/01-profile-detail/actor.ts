import type { ActorDefinition } from '@linkedin-actors/core';
import { profileDetail } from '@linkedin-actors/domains/profiles';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '01-profile-detail',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: profileDetail,
  allowProfileHtml: true,
};
