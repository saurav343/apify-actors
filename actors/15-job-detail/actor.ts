import type { ActorDefinition } from '@linkedin-actors/core';
import { jobDetail } from '@linkedin-actors/domains/jobs';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '15-job-detail',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: jobDetail,
};
