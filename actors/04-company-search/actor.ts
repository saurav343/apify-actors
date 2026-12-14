import type { ActorDefinition } from '@linkedin-actors/core';
import { companySearch } from '@linkedin-actors/domains/companies';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '04-company-search',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: companySearch,
};
