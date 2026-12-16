import { requireAuth } from '../../../../_shared/auth';
import { dnsRecordInputSchema } from '../../../../_shared/validators';
import { getDecryptedAccount } from '../../../../_shared/db';
import { logOperation } from '../../../../_shared/logger';
import { adapterForAccount } from '../../../../_shared/platforms/factory';
import { reservePlatformRequest } from '../../../../_shared/rate-limit';
import { errorResponse, jsonResponse, noContent, notFound } from '../../../../_shared/response';
import { positiveInteger } from '../../../../_shared/request';
import { getPlatformDescriptor } from '../../../../../shared/platform-registry';
import type { Env } from '../../../../_shared/types';

async function load(env: Env, accountId: number) {
  const account = await getDecryptedAccount(env, accountId);
  if (!account || !account.row.enabled) return null;
  return { ...account, adapter: adapterForAccount(account.row) };
}

export const onRequestPut: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const accountId = positiveInteger(params.accountId);
  if (!accountId) return errorResponse('账号 ID 无效', 400, 'invalid_id');
  const domainId = String(params.domainId);
  const recordId = String(params.recordId);
  const loaded = await load(env, accountId);
  if (!loaded) return notFound();
  const input = dnsRecordInputSchema.parse(await request.json());
  if (!getPlatformDescriptor(loaded.row.platform)?.recordTypes.includes(input.type)) {
    return errorResponse(`平台 ${loaded.row.platform} 不支持记录类型 ${input.type}`, 400, 'unsupported_record_type');
  }
  await reservePlatformRequest(env, accountId, loaded.adapter.rateLimit.accountWindowLimit, loaded.adapter.rateLimit.windowSeconds);
  const record = await loaded.adapter.updateRecord({ platform: loaded.row.platform, config: loaded.config }, domainId, recordId, input);
  await logOperation(env, request, auth, { action: 'record.update', targetType: 'dns_record', targetId: recordId, detail: { accountId, domainId, input: { ...input, value: '***' } }, success: true });
  return jsonResponse({ record });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const accountId = positiveInteger(params.accountId);
  if (!accountId) return errorResponse('账号 ID 无效', 400, 'invalid_id');
  const domainId = String(params.domainId);
  const recordId = String(params.recordId);
  const loaded = await load(env, accountId);
  if (!loaded) return notFound();
  await reservePlatformRequest(env, accountId, loaded.adapter.rateLimit.accountWindowLimit, loaded.adapter.rateLimit.windowSeconds);
  await loaded.adapter.deleteRecord({ platform: loaded.row.platform, config: loaded.config }, domainId, recordId);
  await logOperation(env, request, auth, { action: 'record.delete', targetType: 'dns_record', targetId: recordId, detail: { accountId, domainId }, success: true });
  return noContent();
};
