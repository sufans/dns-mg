import { describe, expect, it } from 'vitest';
import { isSameOrigin } from '../auth';

const appOrigin = 'https://panel.example.com';

function request(headers: Record<string, string>): Request {
  return new Request('https://panel.example.com/api/settings', { method: 'POST', headers });
}

describe('isSameOrigin', () => {
  it('accepts the exact configured origin', () => {
    expect(isSameOrigin(request({ Origin: appOrigin }), appOrigin)).toBe(true);
  });

  it('rejects origin lookalikes', () => {
    expect(isSameOrigin(request({ Origin: `${appOrigin}.evil.example` }), appOrigin)).toBe(false);
    expect(isSameOrigin(request({ Origin: 'https://evil.example' }), appOrigin)).toBe(false);
  });

  it('compares Referer by parsed origin instead of string prefix', () => {
    expect(isSameOrigin(request({ Referer: `${appOrigin}/settings` }), appOrigin)).toBe(true);
    expect(isSameOrigin(request({ Referer: `${appOrigin}.evil.example/settings` }), appOrigin)).toBe(false);
  });

  it('rejects malformed origins and referers', () => {
    expect(isSameOrigin(request({ Origin: 'not an origin' }), appOrigin)).toBe(false);
    expect(isSameOrigin(request({ Referer: 'not a url' }), appOrigin)).toBe(false);
    expect(isSameOrigin(request({}), 'not a url')).toBe(false);
  });

  it('allows requests without Origin/Referer when CSRF token validation still runs', () => {
    expect(isSameOrigin(request({}), appOrigin)).toBe(true);
  });
});
