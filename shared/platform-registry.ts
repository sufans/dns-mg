export const PLATFORM_IDS = ['dnshe', 'dnsneko', 'gleam'] as const;

export type PlatformId = (typeof PLATFORM_IDS)[number];
// Credential keys stay open-ended so a new platform can add fields without
// changing shared types, API models, or the account form implementation.
export type CredentialKey = string;
export const RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'CAA'] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

export interface PlatformCredentialField {
  key: CredentialKey;
  label: string;
  secret: boolean;
  required: boolean;
  placeholder?: string;
}

export interface PlatformCapabilities {
  domainPagination: boolean;
  recordName: boolean;
  recordTtl: boolean;
  recordProxied: boolean;
  recordPagination: boolean;
  recordStatus: boolean;
  officialBatch: boolean;
  recordLine: boolean;
  recordPriority: boolean;
  recordRemark: boolean;
  typeLockedOnUpdate: boolean;
}

export interface PlatformDescriptor {
  id: PlatformId;
  label: string;
  hosts: readonly string[];
  rateLimit: {
    accountWindowLimit: number;
    windowSeconds: number;
  };
  credentials: readonly PlatformCredentialField[];
  maskedCredentialKeys: readonly CredentialKey[];
  recordTypes: readonly RecordType[];
  capabilities: PlatformCapabilities;
}

export const PLATFORMS = {
  dnshe: {
    id: 'dnshe',
    label: 'DNSHE',
    hosts: ['api005.dnshe.com'],
    rateLimit: { accountWindowLimit: 55, windowSeconds: 60 },
    credentials: [
      { key: 'apiKey', label: 'API Key', secret: true, required: true },
      { key: 'apiSecret', label: 'API Secret', secret: true, required: true }
    ],
    maskedCredentialKeys: ['apiKey'],
    recordTypes: RECORD_TYPES,
    capabilities: {
      domainPagination: true,
      recordName: true,
      recordTtl: true,
      recordProxied: false,
      recordPagination: false,
      recordStatus: false,
      officialBatch: false,
      recordLine: true,
      recordPriority: true,
      recordRemark: false,
      typeLockedOnUpdate: false
    }
  },
  dnsneko: {
    id: 'dnsneko',
    label: 'DNSNEKO',
    hosts: ['www.dnsneko.com'],
    rateLimit: { accountWindowLimit: 28, windowSeconds: 60 },
    credentials: [
      { key: 'username', label: 'DNSNEKO Username', secret: false, required: true },
      { key: 'apiKey', label: 'API Key', secret: true, required: true }
    ],
    maskedCredentialKeys: ['username', 'apiKey'],
    recordTypes: RECORD_TYPES,
    capabilities: {
      domainPagination: true,
      recordName: true,
      recordTtl: true,
      recordProxied: false,
      recordPagination: true,
      recordStatus: true,
      officialBatch: true,
      recordLine: true,
      recordPriority: true,
      recordRemark: true,
      typeLockedOnUpdate: false
    }
  },
  gleam: {
    id: 'gleam',
    label: 'GLEAM',
    hosts: ['sld.0n.pub'],
    rateLimit: { accountWindowLimit: 55, windowSeconds: 60 },
    credentials: [
      {
        key: 'apiKey',
        label: 'GLEAM API Key',
        secret: true,
        required: true,
        placeholder: 'hl6_xxxxxxxxxxxx'
      }
    ],
    maskedCredentialKeys: ['apiKey'],
    recordTypes: ['A', 'AAAA', 'CNAME', 'TXT'],
    capabilities: {
      domainPagination: false,
      recordName: false,
      recordTtl: false,
      recordProxied: true,
      recordPagination: false,
      recordStatus: false,
      officialBatch: false,
      recordLine: false,
      recordPriority: false,
      recordRemark: false,
      typeLockedOnUpdate: true
    }
  }
} as const satisfies Record<PlatformId, PlatformDescriptor>;

export const PLATFORM_OPTIONS: readonly PlatformDescriptor[] = PLATFORM_IDS.map((id) => PLATFORMS[id]);

export function isPlatformId(value: string): value is PlatformId {
  return (PLATFORM_IDS as readonly string[]).includes(value);
}

export function getPlatformDescriptor(platform: string): PlatformDescriptor | null {
  return isPlatformId(platform) ? PLATFORMS[platform] : null;
}

export function requiredCredentialKeys(platform: string): CredentialKey[] {
  const descriptor = getPlatformDescriptor(platform);
  if (!descriptor) return [];
  return descriptor.credentials.filter((field) => field.required).map((field) => field.key);
}

export function missingCredentialKeys(platform: string, credentials: Record<string, string | undefined>): CredentialKey[] {
  return requiredCredentialKeys(platform).filter((key) => !credentials[key]?.trim());
}

export function allowedUpstreamHosts(): string[] {
  return [...new Set(PLATFORM_OPTIONS.flatMap((platform) => platform.hosts))];
}

export function platformRateLimit(platform: string): PlatformDescriptor['rateLimit'] {
  const descriptor = getPlatformDescriptor(platform);
  if (!descriptor) throw new Error(`Unsupported platform: ${platform}`);
  return descriptor.rateLimit;
}

export function supportsPlatformCapability(
  platform: string,
  capability: keyof PlatformCapabilities
): boolean {
  return Boolean(getPlatformDescriptor(platform)?.capabilities[capability]);
}
