import { describe, expect, it } from 'vitest';
import { batchRecordSchema, dnsRecordInputSchema } from '../validators';

const baseBatch = {
  accountId: 1,
  domainId: '42',
  ids: ['1', '2']
};

describe('record validators', () => {
  it('requires operation-specific batch values', () => {
    expect(batchRecordSchema.safeParse({ ...baseBatch, operation: 'status', value: true }).success).toBe(true);
    expect(batchRecordSchema.safeParse({ ...baseBatch, operation: 'status', value: 'true' }).success).toBe(false);
    expect(batchRecordSchema.safeParse({ ...baseBatch, operation: 'ttl', value: 600 }).success).toBe(true);
    expect(batchRecordSchema.safeParse({ ...baseBatch, operation: 'ttl', value: 10 }).success).toBe(false);
    expect(batchRecordSchema.safeParse({ ...baseBatch, operation: 'line', value: 'default' }).success).toBe(true);
    expect(batchRecordSchema.safeParse({ ...baseBatch, operation: 'line', value: '   ' }).success).toBe(false);
  });

  it('accepts an optional proxy flag without changing the common record shape', () => {
    const record = {
      name: '@',
      type: 'A',
      value: '203.0.113.10',
      ttl: 600,
      proxied: true
    };
    expect(dnsRecordInputSchema.parse(record)).toMatchObject(record);
  });
});
