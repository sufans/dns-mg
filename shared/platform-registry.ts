export const PLATFORM_IDS = ['dnshe', 'dnsneko', 'gleam'] as const;

export type PlatformId = (typeof PLATFORM_IDS)[number];
export type CredentialKey = 'apiKey' | 'apiSecret' | 'username';

export interface PlatformCredentialField {
  key: CredentialKey;
  label: string;
  secret: boolean;
  required: boolean;
  placeholder?: string;
}

export interface PlatformCapabilities {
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
    ipWindowLimit?: number;
    windowSeconds: number;
  };
  credentials: readonly PlatformCredentialField[];
  maskedCredentialKeys: readonly CredentialKey[];
  recordTypes: readonly string[];
  capabilities: PlatformCapabilities;
}

const ALL_RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'CAA'] as const;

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
    recordTypes: ALL_RECORD_TYPES,
    capabilities: {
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
    rateLimit: { accountWindowLimit: 28, ipWindowLimit: 58, windowSeconds: 60 },
    credentials: [
      { key: 'username', label: 'DNSNEKO Username', secret: false, required: true },
      { key: 'apiKey', label: 'API Key', secret: true, required: true }
    ],
    maskedCredentialKeys: ['username', 'apiKey'],
    recordTypes: ALL_RECORD_TYPES,
    capabilities: {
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

export function supportsPlatformCapability(
  platform: string,
  capability: keyof PlatformCapabilities
): boolean {
  return Boolean(getPlatformDescriptor(platform)?.capabilities[capability]);
}
