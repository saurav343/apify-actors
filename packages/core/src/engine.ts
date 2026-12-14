import { Buffer } from 'node:buffer';
import { Ajv } from 'ajv';
import type { ValidateFunction } from 'ajv';
import { ActorError, isRow } from './contracts.ts';
import type { ActorDefinition, Row } from './contracts.ts';
import { assertJson, enforceInputSize, loadSource } from './source.ts';
import type { LoadedSource } from './source.ts';

const MAX_OUTPUT_BYTES = 32 * 1024 * 1024;
const MAX_ROW_BYTES = 8 * 1024 * 1024;
const validator = new Ajv({ strict: false, validateFormats: false, ownProperties: true, allErrors: false });
const inputValidator = new Ajv({
  strict: false, validateFormats: false, ownProperties: true, allErrors: false, useDefaults: true,
});

function validate(check: ValidateFunction, value: unknown, code: string): void {
  if (check(value)) return;
  const error = check.errors?.[0];
  // Schema paths and keywords provide context without logging untrusted values or property names.
  throw new ActorError(code, `Schema validation failed (${error?.keyword ?? 'unknown schema rule'}).`);
}

const blockedKeys = new Set([
  'proto', 'prototype', 'constructor', 'cookie', 'cookies', 'setcookie', 'sessioncookie', 'liat', 'jsessionid',
  'password', 'passwd', 'token', 'accesstoken', 'refreshtoken', 'authtoken', 'apitoken', 'apikey', 'authorization',
  'emailauthorized', 'phone', 'phonenumber', 'telephone', 'mobilephone', 'contactphone',
]);

function sanitize(value: unknown, includeEmail: boolean): unknown {
  if (Array.isArray(value)) return value.map(entry => sanitize(entry, includeEmail));
  if (!isRow(value)) return value;
  const entries = Object.entries(value).filter(([key]) => {
    const normalized = key.replace(/[^a-z]/gi, '').toLowerCase();
    return !blockedKeys.has(normalized) && (includeEmail || !normalized.includes('email'));
  });
  return Object.fromEntries(entries.map(([key, child]) => [key, sanitize(child, includeEmail)]));
}

export interface ProcessingResult {
  rows: Row[];
  source: LoadedSource['kind'];
}

export function validateActorInput(definition: ActorDefinition, raw: unknown): Row {
  if (!isRow(raw)) throw new ActorError('INVALID_INPUT', 'Input must be a JSON object.');
  enforceInputSize(raw);
  const input = structuredClone(raw);
  validate(inputValidator.compile(definition.inputSchema), input, 'INVALID_INPUT');
  return input;
}

export function execute(definition: ActorDefinition, raw: unknown): ProcessingResult {
  const input = validateActorInput(definition, raw);
  const source = loadSource(input, definition.allowProfileHtml === true);
  const includeEmail = input['includeEmail'] === true || input['include_email'] === true;
  const checkOutput = validator.compile(definition.outputSchema);
  let bytes = 0;
  const rows = definition.handler(input, source.data).map(row => {
    assertJson(row);
    const output = sanitize(row, includeEmail);
    if (!isRow(output)) throw new ActorError('INVALID_OUTPUT', 'An Actor output item must be an object.');
    validate(checkOutput, output, 'INVALID_OUTPUT');
    const rowBytes = Buffer.byteLength(JSON.stringify(output));
    bytes += rowBytes;
    if (rowBytes > MAX_ROW_BYTES || bytes > MAX_OUTPUT_BYTES) {
      throw new ActorError('DATA_LIMIT', 'Output exceeds the per-item or per-run JSON size limit.');
    }
    return output;
  });

  return { rows, source: source.kind };
}
