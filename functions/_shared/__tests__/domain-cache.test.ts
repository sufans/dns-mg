import { describe, expect, it, vi } from 'vitest';
import { readDomainCache } from '../domain-cache';
import type { Env } from '../types';

describe('readDomainCache', () => {
  it('treats malformed cache JSON as a miss and deletes the bad row', async () => {
    const run = vi.fn().mockResolvedValue({ success: true });
    const env = {
      DB: {
        prepare: vi.fn(() => ({
          bind: vi.fn(() => ({
            first: vi.fn().mockResolvedValue({ payload_json: '{broken' }),
            run
          }))
        }))
      }
    } as unknown as Env;

    await expect(readDomainCache(env, 7, 'domain-list')).resolves.toBeNull();
    expect(run).toHaveBeenCalledTimes(1);
  });
});
