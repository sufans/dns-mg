import { createDnsheAdapter } from './dnshe';
import { createDnsNekoAdapter } from './dnsneko';
import { createGleamAdapter } from './gleam';
import type { ApiAccountRow, DNSPlatformAdapter } from '../types';
import type { PlatformId } from '../../../shared/platform-registry';

type AccountMeta = {
  id: number;
  name: string;
  groupId: number | null;
  groupName: string | null;
  groupColor: string | null;
};

const ADAPTER_FACTORIES: Record<PlatformId, (meta: AccountMeta) => DNSPlatformAdapter> = {
  dnshe: createDnsheAdapter,
  dnsneko: createDnsNekoAdapter,
  gleam: createGleamAdapter
};

export function adapterForAccount(row: ApiAccountRow): DNSPlatformAdapter {
  const meta = {
    id: row.id,
    name: row.name,
    groupId: row.group_id,
    groupName: row.group_name,
    groupColor: row.group_color
  };
  const createAdapter = ADAPTER_FACTORIES[row.platform];
  if (!createAdapter) throw new Error(`Unsupported platform: ${row.platform}`);
  const adapter = createAdapter(meta);
  if (adapter.platform !== row.platform) {
    throw new Error(`Adapter platform mismatch: expected ${row.platform}, got ${adapter.platform}`);
  }
  return adapter;
}
