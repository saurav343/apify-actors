import type { ActorDefinition } from '@linkedin-actors/core';
import { companyDetail } from '@linkedin-actors/domains/companies';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '02-company-detail',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: companyDetail,
};
