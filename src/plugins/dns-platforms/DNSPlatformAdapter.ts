import type { DNSPlatform, UnifiedDomain, UnifiedRecord } from '../../types/models';
import type { PlatformCapabilities } from '../../../shared/platform-registry';

export interface DnsRecordInput {
  name: string;
  type: 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS' | 'SRV' | 'CAA';
  value: string;
  line?: string | null;
  ttl: number;
  priority?: number | null;
  remark?: string | null;
}

export interface DNSPlatformAdapter {
  platform: DNSPlatform;
  capabilities: PlatformCapabilities;
  listDomains(): Promise<UnifiedDomain[]>;
  getDomain(domainId: string): Promise<UnifiedDomain>;
  listRecords(domainId: string): Promise<UnifiedRecord[]>;
  createRecord(domainId: string, input: DnsRecordInput): Promise<UnifiedRecord | null>;
  updateRecord(domainId: string, recordId: string, input: DnsRecordInput): Promise<UnifiedRecord | null>;
  deleteRecord(domainId: string, recordId: string): Promise<void>;
  setRecordStatus?(domainId: string, recordId: string, enabled: boolean): Promise<void>;
  batchOperation?(
    domainId: string,
    operation: 'delete' | 'status' | 'ttl' | 'line',
    ids: string[],
    value?: string | number | boolean
  ): Promise<void>;
}
