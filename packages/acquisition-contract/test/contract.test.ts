import { describe, expect, it } from 'vitest';
import { definitions } from '../../backend/src/catalog.ts';

const actor01 = definitions.get('01-profile-detail')!;
import {
  ACQUISITION_CONTRACT_VERSION,
  ContractValidationError,
  RightsViolationError,
  buildAuthorizedEnvelope,
  enforceUsageRights,
  processAcquisitionEnvelope,
  resolveServerUsageRights,
  validateAcquisitionEnvelope,
} from '../src/index.ts';

describe('acquisition-contract v1.0', () => {
  it('ignores client-supplied permission flags and enforces backend policy', () => {
    const rights = resolveServerUsageRights({
      sourceType: 'owner_portfolio_profile',
      sourceUrl: 'https://example.invalid/profile',
    });
    expect(rights.permittedSource).toBe(true);
    expect(rights.display).toBe(true);
    expect(rights.retain).toBe(false);
    expect(rights.export).toBe(false);
    expect(rights.resolvedBy).toBe('backend_policy');
    expect(() => enforceUsageRights(rights, 'export')).toThrow(RightsViolationError);

    const unknownRights = resolveServerUsageRights({
      sourceType: 'unapproved_linkedin_dom',
      sourceUrl: 'https://www.linkedin.com/in/example-user/',
    });
    expect(unknownRights.permittedSource).toBe(false);
    expect(unknownRights.display).toBe(false);
    expect(unknownRights.export).toBe(false);
    expect(() => enforceUsageRights(unknownRights, 'display')).toThrow(RightsViolationError);
  });

  it('rejects client-spoofed resolvedBy or malformed envelope payloads', () => {
    expect(() => validateAcquisitionEnvelope({
      contractVersion: ACQUISITION_CONTRACT_VERSION,
      requestId: 'req-1',
      actorId: '01-profile-detail',
      mode: 'browser_extension',
      sourceType: 'synthetic_contract_smoke',
      acquiredAt: new Date().toISOString(),
      provenance: { sourceLabel: 'Test', capturedAt: new Date().toISOString(), policyId: 'synthetic_handoff_smoke' },
      usageRights: {
        permittedSource: true,
        display: true,
        retain: true,
        export: true,
        retentionClass: 'standard_session',
        policyId: 'synthetic_handoff_smoke',
        reason: 'Fake client override',
        resolvedBy: 'extension_client',
      },
      payload: {},
    })).toThrow(ContractValidationError);
  });

  it('processes valid synthetic contract handoff through Common Data Processing Engine for Actor 01', () => {
    const res = processAcquisitionEnvelope(
      actor01,
      { username: 'synthetic-handoff-user', includeEmail: false },
      {
        requestId: 'req-smoke-01',
        actorId: '01-profile-detail',
        mode: 'browser_extension',
        sourceType: 'synthetic_contract_smoke',
        provenance: {
          sourceLabel: 'Synthetic Phase 1 Contract Handoff Smoke',
          sourceUrl: 'http://127.0.0.1:8788/smoke',
          synthetic: true,
          capturedAt: new Date().toISOString(),
        },
        payload: {
          sourceData: {
            profiles: [{
              username: 'synthetic-handoff-user',
              public_identifier: 'synthetic-handoff-user',
              first_name: 'Synthetic',
              last_name: 'User',
              fullname: 'Synthetic User',
              headline: 'Contract Handoff Verification Profile',
              location: { full: 'Local Verification' },
              experience: [{ company: 'Local Test Harness', title: 'Engineer' }],
            }],
          },
        },
        // Attempt to tamper rights — buildAuthorizedEnvelope ignores non-policy rights
        clientClaimedRights: { export: false },
      },
      'export',
    );

    expect(res.envelope.contractVersion).toBe('1.0.0');
    expect(res.envelope.usageRights.policyId).toBe('synthetic_handoff_smoke');
    expect(res.envelope.provenance.synthetic).toBe(true);
    expect(res.processing.rows).toHaveLength(1);
    const basicInfo = res.processing.rows[0]?.['basic_info'] as Record<string, unknown> | undefined;
    expect(basicInfo?.['public_identifier']).toBe('synthetic-handoff-user');
    expect(basicInfo?.['fullname']).toBe('Synthetic User');
    expect(res.displayOnly).toBe(false);
  });

  it('builds envelope refusing unapproved non-loopback host for controlled_local_page', () => {
    const env = buildAuthorizedEnvelope({
      requestId: 'req-blocked-host',
      actorId: '01-profile-detail',
      mode: 'browser_extension',
      sourceType: 'controlled_local_page',
      provenance: {
        sourceLabel: 'External page',
        sourceUrl: 'https://www.linkedin.com/in/someone/',
        capturedAt: new Date().toISOString(),
      },
      payload: {},
    });
    expect(env.usageRights.permittedSource).toBe(false);
    expect(env.usageRights.export).toBe(false);
  });

  it('normalizes provenance sourceLabel authoritatively for permitted external hosts even if client supplied controlled label', () => {
    const env = buildAuthorizedEnvelope({
      requestId: 'req-wikidata-label-fix',
      actorId: '02-company-detail',
      mode: 'browser_extension',
      sourceType: 'permitted_external_public_page',
      provenance: {
        sourceLabel: 'Browser Extension Controlled Sandbox',
        sourceUrl: 'https://www.wikidata.org/wiki/Q2283',
        capturedAt: new Date().toISOString(),
      },
      payload: {
        sourceData: { companies: [{ public_identifier: 'wikidata:Q2283', name: 'Microsoft' }] },
      },
    });
    expect(env.usageRights.policyId).toBe('permitted_external_public_www.wikidata.org');
    expect(env.usageRights.export).toBe(true);
    expect(env.provenance.sourceLabel).toBe('Wikidata Public Entity (www.wikidata.org · CC0)');
  });
});
