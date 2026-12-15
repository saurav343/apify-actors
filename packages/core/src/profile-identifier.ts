const slug = /^[\p{L}\p{N}](?:[\p{L}\p{N}_-]|\.(?=[\p{L}\p{N}_-]))*$/u;

export function memberUrl(value: string): { slug: string; url: string } | undefined {
  const bare = /^(?:[a-z0-9-]+\.)*linkedin\.com\//i.test(value);
  try {
    const url = new URL(bare ? `https://${value}` : value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port ||
        !/^(?:[a-z0-9-]+\.)*linkedin\.com$/i.test(url.hostname)) return undefined;
    const encoded = /^\/in\/([^/]+)\/?$/.exec(url.pathname)?.[1];
    if (!encoded) return undefined;
    const decoded = decodeURIComponent(encoded).normalize('NFKC');
    if (slug.test(decoded)) return { slug: decoded, url: `https://www.linkedin.com/in/${encodeURIComponent(decoded)}/` };
  } catch { /* Invalid or malformed URL. */ }
  return undefined;
}

export function profileKey(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const candidate = value.trim();
  const urn = /^urn:li:(?:member|person|fsd_profile|fs_miniProfile):([a-z0-9_-]+)$/iu.exec(candidate)?.[1];
  if (urn !== undefined) return `urn:${urn}`;
  if (/^AC[ow][A-Za-z0-9_-]{8,}$/u.test(candidate)) return `urn:${candidate}`;
  const wd = /^wikidata:(q\d+)$/iu.exec(candidate)?.[1];
  if (wd !== undefined) return `wikidata:${wd.toLowerCase()}`;
  const identifier = slug.test(candidate) ? candidate : memberUrl(candidate)?.slug;
  return identifier === undefined ? undefined : `slug:${identifier.normalize('NFKC').toLowerCase()}`;
}

export function profileLabel(key: string): string {
  if (key.startsWith('wikidata:')) return `wikidata:${key.slice(9).toUpperCase()}`;
  return key.startsWith('urn:') ? `urn:li:member:${key.slice(4)}` : key.slice(5);
}

const identityAliases = {
  urn: ['profile_urn', 'member_urn', 'profileUrn'],
  public_identifier: ['publicIdentifier', 'username', 'slug'],
  profile_url: ['profileUrl', 'linkedin_url', 'url'],
} as const;

export function profileIdentity(row: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const identity: Record<string, unknown> = {};
  for (const [key, aliases] of Object.entries(identityAliases)) {
    const supplied = [key, ...aliases].find(field => Object.hasOwn(row, field));
    if (supplied !== undefined) identity[key] = row[supplied];
  }
  const address = identity['profile_url'];
  const member = typeof address === 'string' ? memberUrl(address.trim()) : undefined;
  if (member) {
    identity['profile_url'] = member.url;
    if (!Object.hasOwn(identity, 'public_identifier')) identity['public_identifier'] = member.slug;
  }
  return identity;
}

export function profileLookupKeys(profile: Readonly<Record<string, unknown>>): string[] {
  const nested = profile['basic_info'];
  const identity = profileIdentity(nested && typeof nested === 'object' && !Array.isArray(nested) ? { ...profile, ...nested } : profile);
  const keys = [identity['urn'], identity['public_identifier'], identity['profile_url']].map(profileKey);
  return [...new Set(keys.filter((key): key is string => key !== undefined))];
}
