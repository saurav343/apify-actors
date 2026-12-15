export type RightsAction = 'display' | 'retain' | 'export';

export type RetentionClass = 'blocked' | 'ephemeral_display_only' | 'standard_session';

export interface UsageRights {
  permittedSource: boolean;
  display: boolean;
  retain: boolean;
  export: boolean;
  retentionClass: RetentionClass;
  policyId: string;
  reason: string;
  resolvedBy: 'backend_policy';
}

export interface RightsEvaluationInput {
  sourceType: string;
  sourceUrl?: string;
  synthetic?: boolean;
  publisherDisplayOnly?: boolean;
  approvedLocalTestHosts?: readonly string[];
  approvedCustomPolicies?: ReadonlyMap<string, Omit<UsageRights, 'resolvedBy'>>;
}

export class RightsViolationError extends Error {
  readonly code = 'RIGHTS_VIOLATION';
  readonly action: RightsAction;
  readonly policyId: string;

  constructor(action: RightsAction, rights: UsageRights, message?: string) {
    super(message ?? `Action "${action}" is not permitted under backend policy "${rights.policyId}": ${rights.reason}`);
    this.name = 'RightsViolationError';
    this.action = action;
    this.policyId = rights.policyId;
  }
}

const DEFAULT_LOCAL_TEST_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const PERMITTED_EXTERNAL_PUBLIC_HOSTS = new Set(['www.wikidata.org', 'schema.org']);

export function isPermittedExternalPublicHost(hostname: string | undefined): boolean {
  if (!hostname) return false;
  return PERMITTED_EXTERNAL_PUBLIC_HOSTS.has(hostname.toLowerCase());
}

function parseSourceHostname(sourceUrl: string | undefined): { ok: true; hostname?: string; protocol?: string } | { ok: false; error: string } {
  if (!sourceUrl) return { ok: true };
  try {
    const parsed = new URL(sourceUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: `Unsupported source URL protocol "${parsed.protocol}". Only http and https are allowed.` };
    }
    return { ok: true, hostname: parsed.hostname.toLowerCase(), protocol: parsed.protocol };
  } catch {
    return { ok: false, error: `Malformed source URL "${sourceUrl}".` };
  }
}

export function isApprovedLocalTestHost(hostname: string | undefined, extraHosts?: readonly string[]): boolean {
  if (!hostname) return false;
  if (DEFAULT_LOCAL_TEST_HOSTS.has(hostname)) return true;
  if (!extraHosts?.length) return false;
  return extraHosts.some(host => host.toLowerCase() === hostname);
}

/**
 * Resolves effective usage rights exclusively from backend-owned policy rules.
 * Any client-supplied permission flags (such as display/retain/export booleans)
 * are ignored by design.
 */
export function resolveServerUsageRights(input: RightsEvaluationInput): UsageRights {
  const hostCheck = parseSourceHostname(input.sourceUrl);
  if (!hostCheck.ok) {
    return {
      permittedSource: false,
      display: false,
      retain: false,
      export: false,
      retentionClass: 'blocked',
      policyId: 'invalid_source_url',
      reason: hostCheck.error,
      resolvedBy: 'backend_policy',
    };
  }

  const custom = input.approvedCustomPolicies?.get(input.sourceType);
  if (custom) {
    return { ...custom, resolvedBy: 'backend_policy' };
  }

  if (input.sourceType === 'synthetic_contract_smoke' || input.sourceType === 'authorized_json' || input.sourceType === 'authorized_profile_html') {
    if (hostCheck.hostname && !isApprovedLocalTestHost(hostCheck.hostname, input.approvedLocalTestHosts)) {
      return {
        permittedSource: false,
        display: false,
        retain: false,
        export: false,
        retentionClass: 'blocked',
        policyId: 'unapproved_external_host',
        reason: `Host "${hostCheck.hostname}" is not authorized under local supplied/fixture policy.`,
        resolvedBy: 'backend_policy',
      };
    }
    return {
      permittedSource: true,
      display: true,
      retain: true,
      export: true,
      retentionClass: 'standard_session',
      policyId: input.sourceType === 'synthetic_contract_smoke' ? 'synthetic_handoff_smoke' : 'local_supplied_input',
      reason: input.sourceType === 'synthetic_contract_smoke'
        ? 'Synthetic contract verification fixture permitted for local pipeline testing (not live data).'
        : 'User-supplied authorized JSON or HTML input.',
      resolvedBy: 'backend_policy',
    };
  }

  if (input.sourceType === 'controlled_local_page') {
    if (!isApprovedLocalTestHost(hostCheck.hostname, input.approvedLocalTestHosts)) {
      return {
        permittedSource: false,
        display: false,
        retain: false,
        export: false,
        retentionClass: 'blocked',
        policyId: 'controlled_host_required',
        reason: 'Controlled browser extraction requires an explicit loopback or approved local test host.',
        resolvedBy: 'backend_policy',
      };
    }
    return {
      permittedSource: true,
      display: true,
      retain: true,
      export: true,
      retentionClass: 'standard_session',
      policyId: 'local_controlled_test',
      reason: `Authorized local test host (${hostCheck.hostname}).`,
      resolvedBy: 'backend_policy',
    };
  }

  if (input.sourceType === 'owner_portfolio_profile' || input.sourceType === 'linkedin_community_management') {
    return {
      permittedSource: true,
      display: true,
      retain: false,
      export: false,
      retentionClass: 'ephemeral_display_only',
      policyId: `${input.sourceType}_display_only`,
      reason: 'Backend policy restricts this source to ephemeral display-only viewing.',
      resolvedBy: 'backend_policy',
    };
  }

  if (input.sourceType === 'independent_publisher_feed' || input.sourceType === 'mixed_company_sources') {
    const displayOnly = input.publisherDisplayOnly ?? (input.sourceType === 'independent_publisher_feed');
    return {
      permittedSource: true,
      display: true,
      retain: !displayOnly,
      export: !displayOnly,
      retentionClass: displayOnly ? 'ephemeral_display_only' : 'standard_session',
      policyId: displayOnly ? 'publisher_grant_display_only' : 'publisher_grant_exportable',
      reason: displayOnly
        ? 'Publisher feed grant permits display only.'
        : 'Publisher feed / Wikidata grant permits display, retention, and export.',
      resolvedBy: 'backend_policy',
    };
  }

  if (input.sourceType === 'wikidata_company' || input.sourceType === 'nyc_open_data') {
    return {
      permittedSource: true,
      display: true,
      retain: true,
      export: true,
      retentionClass: 'standard_session',
      policyId: `${input.sourceType}_public_api`,
      reason: 'Permitted public structured data API.',
      resolvedBy: 'backend_policy',
    };
  }

  if (input.sourceType === 'permitted_external_public_page') {
    if (!isPermittedExternalPublicHost(hostCheck.hostname)) {
      return {
        permittedSource: false,
        display: false,
        retain: false,
        export: false,
        retentionClass: 'blocked',
        policyId: 'external_host_not_permitted',
        reason: `External host "${hostCheck.hostname ?? 'unknown'}" is not on the explicit open-data allowlist.`,
        resolvedBy: 'backend_policy',
      };
    }
    return {
      permittedSource: true,
      display: true,
      retain: true,
      export: true,
      retentionClass: 'standard_session',
      policyId: `permitted_external_public_${hostCheck.hostname}`,
      reason: `Authorized public open-knowledge host (${hostCheck.hostname}).`,
      resolvedBy: 'backend_policy',
    };
  }

  if (input.sourceType === 'browser_recipe_extraction') {
    if (!isApprovedLocalTestHost(hostCheck.hostname, input.approvedLocalTestHosts)) {
      return {
        permittedSource: false,
        display: false,
        retain: false,
        export: false,
        retentionClass: 'blocked',
        policyId: 'recipe_unapproved_host_blocked',
        reason: `Host "${hostCheck.hostname ?? 'unknown'}" is outside the approved local/controlled origins.`,
        resolvedBy: 'backend_policy',
      };
    }
    return {
      permittedSource: true,
      display: true,
      retain: true,
      export: true,
      retentionClass: 'standard_session',
      policyId: 'browser_recipe_controlled_source',
      reason: `Authorized browser extraction on controlled host (${hostCheck.hostname}).`,
      resolvedBy: 'backend_policy',
    };
  }

  return {
    permittedSource: false,
    display: false,
    retain: false,
    export: false,
    retentionClass: 'blocked',
    policyId: 'unapproved_source_blocked',
    reason: `No backend source authorization exists for sourceType "${input.sourceType}"${hostCheck.hostname ? ` on host "${hostCheck.hostname}"` : ''}.`,
    resolvedBy: 'backend_policy',
  };
}

export function enforceUsageRights(rights: UsageRights, action: RightsAction): void {
  if (!rights.permittedSource) {
    throw new RightsViolationError(action, rights);
  }
  if (!rights[action]) {
    throw new RightsViolationError(action, rights);
  }
}
