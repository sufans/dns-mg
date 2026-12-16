import { describe, expect, it } from 'vitest';
import { adapterForAccount } from '../factory';
import { PLATFORM_IDS, PLATFORMS } from '../../../../shared/platform-registry';
import type { ApiAccountRow } from '../../types';

function accountRow(platform: (typeof PLATFORM_IDS)[number]): ApiAccountRow {
  return {
    id: 1,
    platform,
    name: `${platform}-test`,
    group_id: null,
    group_name: null,
    group_color: null,
    encrypted_config_json: 'encrypted',
    enabled: 1,
    last_check_at: null,
    last_check_status: null,
    last_error: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z'
  };
}

describe('adapter registry contract', () => {
  for (const platform of PLATFORM_IDS) {
    it(`wires every required and optional capability for ${platform}`, () => {
      const adapter = adapterForAccount(accountRow(platform));
      const capabilities = PLATFORMS[platform].capabilities;

      expect(adapter.platform).toBe(platform);
      expect(typeof adapter.listDomains).toBe('function');
      expect(typeof adapter.getDomain).toBe('function');
      expect(typeof adapter.listRecords).toBe('function');
      expect(typeof adapter.createRecord).toBe('function');
      expect(typeof adapter.updateRecord).toBe('function');
      expect(typeof adapter.deleteRecord).toBe('function');

      if (capabilities.recordStatus) expect(typeof adapter.setRecordStatus).toBe('function');
      if (capabilities.officialBatch) expect(typeof adapter.batchOperation).toBe('function');
    });
  }
});
