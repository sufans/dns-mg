import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { mapErrorToResponse, RateLimitedError } from '../errors';
import { UpstreamError } from '../fetcher';

describe('mapErrorToResponse', () => {
  it('maps validation failures to a JSON 400 envelope', async () => {
    const schema = z.object({ name: z.string().min(1) });
    const result = schema.safeParse({ name: '' });
    if (result.success) throw new Error('expected validation failure');
    const response = mapErrorToResponse(result.error);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ ok: false, code: 'validation_error' });
  });

  it('maps malformed JSON to 400 instead of a non-JSON 500', async () => {
    const response = mapErrorToResponse(new SyntaxError('Unexpected token'));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ ok: false, code: 'invalid_json' });
  });

  it('preserves retry metadata for platform rate limits', () => {
    const response = mapErrorToResponse(new RateLimitedError(37));
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('37');
  });

  it('does not turn an upstream credential failure into a panel 401', async () => {
    const response = mapErrorToResponse(new UpstreamError('bad upstream key', 401));
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ ok: false, code: 'upstream_error' });
  });
});
