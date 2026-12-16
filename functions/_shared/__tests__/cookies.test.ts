import { describe, expect, it } from 'vitest';
import { parseCookies, staleSessionCookie } from '../cookies';

describe('cookies', () => {
  it('ignores malformed cookie pairs instead of throwing', () => {
    const request = new Request('https://panel.example.com', {
      headers: { Cookie: 'dns_csrf=ok; broken=%E0%A4%A; dns_session=session' }
    });
    expect(parseCookies(request)).toEqual({ dns_csrf: 'ok', dns_session: 'session' });
  });

  it('clears the legacy session cookie on HTTPS only', () => {
    expect(staleSessionCookie(new Request('https://panel.example.com'))).toContain('dns_session=');
    expect(staleSessionCookie(new Request('http://127.0.0.1:8788'))).toBeNull();
  });
});
