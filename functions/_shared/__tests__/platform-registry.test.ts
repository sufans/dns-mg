import { describe, expect, it } from 'vitest';
import {
  allowedUpstreamHosts,
  getPlatformDescriptor,
  isPlatformId,
  missingCredentialKeys,
  platformRateLimit,
  PLATFORM_IDS,
  PLATFORM_OPTIONS,
  PLATFORMS,
  RECORD_TYPES
} from '../../../shared/platform-registry';

describe('platform registry', () => {
  it('defines one complete descriptor for every registered platform', () => {
    expect(PLATFORM_OPTIONS).toHaveLength(PLATFORM_IDS.length);
    for (const id of PLATFORM_IDS) {
      const descriptor = PLATFORMS[id];
      expect(descriptor.id).toBe(id);
      expect(descriptor.label).not.toHaveLength(0);
      expect(descriptor.hosts.length).toBeGreaterThan(0);
      expect(descriptor.credentials.length).toBeGreaterThan(0);
      expect(descriptor.recordTypes.length).toBeGreaterThan(0);
      for (const key of descriptor.maskedCredentialKeys) {
        expect(descriptor.credentials.some((field) => field.key === key)).toBe(true);
      }
    }
  });

  it('rejects unknown platforms and missing required credentials consistently', () => {
    expect(isPlatformId('unknown')).toBe(false);
    expect(getPlatformDescriptor('unknown')).toBeNull();
    expect(missingCredentialKeys('dnshe', { apiKey: 'key' })).toEqual(['apiSecret']);
    expect(missingCredentialKeys('gleam', { apiKey: 'key' })).toEqual([]);
  });

  it('derives the SSRF host allow-list from platform descriptors', () => {
    expect(allowedUpstreamHosts().sort()).toEqual(['api005.dnshe.com', 'sld.0n.pub', 'www.dnsneko.com']);
  });

  it('keeps advanced record capabilities scoped to DNSNEKO', () => {
    expect(PLATFORMS.dnsneko.capabilities.recordStatus).toBe(true);
    expect(PLATFORMS.dnsneko.capabilities.officialBatch).toBe(true);
    expect(PLATFORMS.dnshe.capabilities.recordStatus).toBe(false);
    expect(PLATFORMS.gleam.capabilities.recordStatus).toBe(false);
    expect(PLATFORMS.gleam.capabilities.typeLockedOnUpdate).toBe(true);
  });

  it('keeps editable record fields and TTL/proxy behavior explicit', () => {
    expect(PLATFORMS.dnshe.capabilities.domainPagination).toBe(true);
    expect(PLATFORMS.gleam.capabilities.domainPagination).toBe(false);
    expect(PLATFORMS.dnshe.capabilities.recordName).toBe(true);
    expect(PLATFORMS.dnshe.capabilities.recordTtl).toBe(true);
    expect(PLATFORMS.gleam.capabilities.recordName).toBe(false);
    expect(PLATFORMS.gleam.capabilities.recordTtl).toBe(false);
    expect(PLATFORMS.gleam.capabilities.recordProxied).toBe(true);
    expect(PLATFORMS.gleam.recordTypes).toEqual(['A', 'AAAA', 'CNAME', 'TXT']);
    expect(RECORD_TYPES).toContain('CAA');
  });

  it('exposes rate limits only through the registry descriptor', () => {
    expect(platformRateLimit('dnshe')).toEqual({ accountWindowLimit: 55, windowSeconds: 60 });
    expect(platformRateLimit('dnsneko')).toEqual({ accountWindowLimit: 28, windowSeconds: 60 });
    expect(() => platformRateLimit('unknown')).toThrow('Unsupported platform');
  });
});
