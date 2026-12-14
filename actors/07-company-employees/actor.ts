import type { ActorDefinition } from '@linkedin-actors/core';
import { companyEmployees } from '@linkedin-actors/domains/companies';
import inputSchema from './.actor/input_schema.json' with { type: 'json' };
import datasetSchema from './.actor/dataset_schema.json' with { type: 'json' };

export const definition: ActorDefinition = {
  id: '07-company-employees',
  inputSchema,
  outputSchema: datasetSchema.fields,
  handler: companyEmployees,
};
