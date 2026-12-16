import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchJsonWithRetry, UpstreamError } from '../fetcher';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchJsonWithRetry host allow-list', () => {
  it('rejects a host outside the allow-list without issuing a request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchJsonWithRetry('https://evil.example.com/steal', {})).rejects.toBeInstanceOf(UpstreamError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an invalid URL', async () => {
    await expect(fetchJsonWithRetry('not a url', {})).rejects.toBeInstanceOf(UpstreamError);
  });

  it('rejects plain HTTP even when the host is registered', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchJsonWithRetry('http://api005.dnshe.com/x', {})).rejects.toThrow('HTTPS');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects non-HTTPS ports even on a registered host', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchJsonWithRetry('https://api005.dnshe.com:8443/x', {})).rejects.toThrow('端口');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('allows a whitelisted upstream host', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchJsonWithRetry('https://www.dnsneko.com/api/v1/dns/domains', {})).resolves.toEqual({ ok: true });
  });

  it('retries 5xx responses then throws a descriptive UpstreamError', async () => {
    // A fresh Response per call is required: response bodies can only be read once.
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ message: 'boom' }), { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchJsonWithRetry('https://api005.dnshe.com/x', {}, 1)).rejects.toThrow('boom');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry a non-idempotent write without an idempotency key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'boom' }), { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchJsonWithRetry('https://api005.dnshe.com/x', { method: 'POST' }, 2)).rejects.toThrow('boom');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries an idempotent write when the upstream contract provides a key', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ message: 'boom' }), { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchJsonWithRetry('https://sld.0n.pub/x', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': 'same-key' }
    }, 1)).rejects.toThrow('boom');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('rejects upstream redirects instead of following them', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, {
      status: 302,
      headers: { Location: 'https://evil.example.com/steal' }
    }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchJsonWithRetry('https://api005.dnshe.com/x', {})).rejects.toThrow('重定向');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
