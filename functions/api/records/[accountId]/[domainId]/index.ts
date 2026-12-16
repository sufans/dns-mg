import { requireAuth } from '../../../../_shared/auth';
import { dnsRecordInputSchema } from '../../../../_shared/validators';
import { getDecryptedAccount } from '../../../../_shared/db';
import { clearDomainCacheSafe } from '../../../../_shared/domain-cache';
import { logOperation } from '../../../../_shared/logger';
import { adapterForAccount } from '../../../../_shared/platforms/factory';
import { reservePlatformRequest } from '../../../../_shared/rate-limit';
import { errorResponse, jsonResponse, notFound } from '../../../../_shared/response';
import { boundedInteger, boundedPathSegment, positiveInteger } from '../../../../_shared/request';
import { getPlatformDescriptor, platformRateLimit } from '../../../../../shared/platform-registry';
import type { Env } from '../../../../_shared/types';

async function load(env: Env, accountId: number) {
  const account = await getDecryptedAccount(env, accountId);
  if (!account || !account.row.enabled) return null;
  return { ...account, adapter: adapterForAccount(account.row) };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const accountId = positiveInteger(params.accountId);
  if (!accountId) return errorResponse('账号 ID 无效', 400, 'invalid_id');
  const domainId = boundedPathSegment(params.domainId, 253);
  if (!domainId) return errorResponse('域名 ID 无效', 400, 'invalid_id');
  const loaded = await load(env, accountId);
  if (!loaded) return notFound();
  const rateLimit = platformRateLimit(loaded.row.platform);
  const url = new URL(request.url);
  await reservePlatformRequest(env, accountId, rateLimit.accountWindowLimit, rateLimit.windowSeconds);
  const records = await loaded.adapter.listRecords(
    { platform: loaded.row.platform, config: loaded.config },
    domainId,
    {
      page: boundedInteger(url.searchParams.get('page'), 1, 1, 10000),
      size: boundedInteger(url.searchParams.get('size'), 100, 1, 500),
      type: url.searchParams.get('type') ?? undefined,
      line: url.searchParams.get('line') ?? undefined,
      keyword: url.searchParams.get('keyword') ?? undefined,
      status: url.searchParams.get('status') ?? undefined
    }
  );
  return jsonResponse({ records });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const accountId = positiveInteger(params.accountId);
  if (!accountId) return errorResponse('账号 ID 无效', 400, 'invalid_id');
  const domainId = boundedPathSegment(params.domainId, 253);
  if (!domainId) return errorResponse('域名 ID 无效', 400, 'invalid_id');
  const loaded = await load(env, accountId);
  if (!loaded) return notFound();
  const input = dnsRecordInputSchema.parse(await request.json());
  if (!getPlatformDescriptor(loaded.row.platform)?.recordTypes.includes(input.type)) {
    return errorResponse(`平台 ${loaded.row.platform} 不支持记录类型 ${input.type}`, 400, 'unsupported_record_type');
  }
  const rateLimit = platformRateLimit(loaded.row.platform);
  await reservePlatformRequest(env, accountId, rateLimit.accountWindowLimit, rateLimit.windowSeconds);
  const record = await loaded.adapter.createRecord({ platform: loaded.row.platform, config: loaded.config }, domainId, input);
  await clearDomainCacheSafe(env, accountId);
  await logOperation(env, request, auth, { action: 'record.create', targetType: 'dns_record', targetId: domainId, detail: { accountId, input: { ...input, value: '***' } }, success: true });
  return jsonResponse({ record });
};
