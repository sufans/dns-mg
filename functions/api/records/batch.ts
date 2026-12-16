import { requireAuth } from '../../_shared/auth';
import { batchRecordSchema } from '../../_shared/validators';
import { getDecryptedAccount } from '../../_shared/db';
import { clearDomainCacheSafe } from '../../_shared/domain-cache';
import { logOperation } from '../../_shared/logger';
import { adapterForAccount } from '../../_shared/platforms/factory';
import { reservePlatformRequest } from '../../_shared/rate-limit';
import { errorResponse, jsonResponse, notFound } from '../../_shared/response';
import type { Env } from '../../_shared/types';
import { getPlatformDescriptor, platformRateLimit } from '../../../shared/platform-registry';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const input = batchRecordSchema.parse(await request.json());
  const account = await getDecryptedAccount(env, input.accountId);
  if (!account || !account.row.enabled) return notFound();
  const adapter = adapterForAccount(account.row);
  const capabilities = getPlatformDescriptor(account.row.platform)?.capabilities;
  if (!capabilities?.officialBatch || !adapter.batchOperation) {
    return errorResponse('当前平台不支持官方批量操作，将由前端逐条执行', 400, 'unsupported_batch_operation');
  }
  if (input.operation === 'status' && !capabilities.recordStatus) {
    return errorResponse('当前平台不支持暂停/启用解析记录', 400, 'unsupported_operation');
  }
  if (input.operation === 'line' && !capabilities.recordLine) {
    return errorResponse('当前平台不支持记录线路', 400, 'unsupported_operation');
  }
  if (input.operation === 'ttl' && !capabilities.recordTtl) {
    return errorResponse('当前平台不允许修改记录 TTL', 400, 'unsupported_operation');
  }
  const rateLimit = platformRateLimit(account.row.platform);
  await reservePlatformRequest(env, input.accountId, rateLimit.accountWindowLimit, rateLimit.windowSeconds);
  await adapter.batchOperation({ platform: account.row.platform, config: account.config }, input.domainId, input.operation, input.ids, input.value);
  await clearDomainCacheSafe(env, input.accountId);
  await logOperation(env, request, auth, { action: `record.batch.${input.operation}`, targetType: 'dns_record', targetId: input.domainId, detail: { accountId: input.accountId, ids: input.ids }, success: true });
  return jsonResponse({ ok: true });
};
