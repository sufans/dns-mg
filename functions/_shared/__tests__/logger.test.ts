import { describe, expect, it, vi } from 'vitest';
import { purgeOldLogs } from '../logger';
import type { Env } from '../types';

describe('purgeOldLogs', () => {
  it('uses the persisted logRetentionDays setting before the environment fallback', async () => {
    const bindings: unknown[][] = [];
    const prepare = vi.fn((sql: string) => {
      const statement = {
        first: vi.fn().mockResolvedValue(sql.includes('SELECT') ? { value: '14' } : null),
        bind: vi.fn((...values: unknown[]) => {
          bindings.push(values);
          return statement;
        }),
        run: vi.fn().mockResolvedValue({ success: true })
      };
      return statement;
    });
    await purgeOldLogs({ DB: { prepare }, LOG_RETENTION_DAYS: '90' } as unknown as Env);
    expect(bindings).toContainEqual(['-14 days']);
  });
});
