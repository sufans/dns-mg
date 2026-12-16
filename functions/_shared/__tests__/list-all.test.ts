import { describe, expect, it, vi } from 'vitest';
import { listAllDomains, listAllRecords } from '../list-all';
import type { AdapterCredentials, DNSPlatformAdapter, UnifiedDomain, UnifiedRecord } from '../types';

function domain(id: number): UnifiedDomain {
  return {
    id: String(id),
    name: `d${id}.example.com`,
    platform: 'dnshe',
    accountId: 1,
    accountName: 'acc',
    groupId: null,
    groupName: null,
    groupColor: null,
    status: 'active',
    dnsStatus: '正常',
    createdAt: null,
    expiresAt: null,
    expired: false,
    remainingDays: null,
    renewStatus: '正常',
    recordCount: null,
    raw: null
  };
}

function adapterWith(pages: UnifiedDomain[][]): DNSPlatformAdapter {
  return {
    platform: 'dnshe',
    listDomains: vi.fn(async (_credentials, options) => pages[(options?.page ?? 1) - 1] ?? []),
    getDomain: vi.fn(),
    listRecords: vi.fn(),
    createRecord: vi.fn(),
    updateRecord: vi.fn(),
    deleteRecord: vi.fn()
  } as unknown as DNSPlatformAdapter;
}

function record(id: number): UnifiedRecord {
  return {
    id: String(id),
    domainId: '42',
    name: '@',
    type: 'A',
    value: '203.0.113.10',
    line: null,
    ttl: 600,
    priority: null,
    remark: null,
    proxied: null,
    status: 'active',
    updatedAt: null,
    raw: null
  };
}

function recordAdapterWith(pages: UnifiedRecord[][]): DNSPlatformAdapter {
  return {
    platform: 'dnsneko',
    listDomains: vi.fn(),
    getDomain: vi.fn(),
    listRecords: vi.fn(async (_credentials, _domainId, options) => pages[(options?.page ?? 1) - 1] ?? []),
    createRecord: vi.fn(),
    updateRecord: vi.fn(),
    deleteRecord: vi.fn()
  } as unknown as DNSPlatformAdapter;
}

const credentials: AdapterCredentials = { platform: 'dnshe', config: { apiKey: 'k', apiSecret: 's' } };

describe('listAllDomains', () => {
  it('walks every page until a partial page is returned', async () => {
    const full = Array.from({ length: 100 }, (_, i) => domain(i));
    const adapter = adapterWith([full, [domain(100)]]);
    const all = await listAllDomains(adapter, credentials);
    expect(all).toHaveLength(101);
    expect(adapter.listDomains).toHaveBeenCalledTimes(2);
  });

  it('reserves the rate limit before each page request', async () => {
    const full = Array.from({ length: 100 }, (_, i) => domain(i));
    const adapter = adapterWith([full, []]);
    const reserve = vi.fn().mockResolvedValue(undefined);
    await listAllDomains(adapter, credentials, reserve);
    expect(reserve).toHaveBeenCalledTimes(2);
  });

  it('returns a single page when it is not full', async () => {
    const adapter = adapterWith([[domain(1), domain(2)]]);
    expect(await listAllDomains(adapter, credentials)).toHaveLength(2);
    expect(adapter.listDomains).toHaveBeenCalledTimes(1);
  });

  it('treats an all-at-once platform as one page even when it returns over 100 rows', async () => {
    const allAtOnce = Array.from({ length: 250 }, (_, i) => domain(i));
    const adapter = adapterWith([allAtOnce]);
    const reserve = vi.fn().mockResolvedValue(undefined);
    const all = await listAllDomains(adapter, credentials, reserve, false);
    expect(all).toHaveLength(250);
    expect(adapter.listDomains).toHaveBeenCalledTimes(1);
    expect(reserve).toHaveBeenCalledTimes(1);
  });

  it('stops at the page cap when the upstream always returns a full page', async () => {
    const full = Array.from({ length: 100 }, (_, i) => domain(i));
    const adapter = {
      ...adapterWith([]),
      listDomains: vi.fn(async () => full)
    } as unknown as DNSPlatformAdapter;
    const all = await listAllDomains(adapter, credentials);
    expect(adapter.listDomains).toHaveBeenCalledTimes(100);
    expect(all).toHaveLength(100 * 100);
  });
});

describe('listAllRecords', () => {
  it('fetches all pages when the platform advertises record pagination', async () => {
    const full = Array.from({ length: 100 }, (_, i) => record(i));
    const adapter = recordAdapterWith([full, [record(100)]]);
    const reserve = vi.fn().mockResolvedValue(undefined);
    const all = await listAllRecords(adapter, credentials, '42', true, reserve);
    expect(all).toHaveLength(101);
    expect(adapter.listRecords).toHaveBeenCalledTimes(2);
    expect(reserve).toHaveBeenCalledTimes(2);
  });

  it('makes one request when record pagination is not supported', async () => {
    const adapter = recordAdapterWith([[record(1), record(2)]]);
    const reserve = vi.fn().mockResolvedValue(undefined);
    const all = await listAllRecords(adapter, credentials, '42', false, reserve);
    expect(all).toHaveLength(2);
    expect(adapter.listRecords).toHaveBeenCalledTimes(1);
    expect(reserve).toHaveBeenCalledTimes(1);
  });
});
