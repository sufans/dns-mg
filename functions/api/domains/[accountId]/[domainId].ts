import { requireAuth } from '../../../_shared/auth';
import { getDecryptedAccount } from '../../../_shared/db';
import { listAllRecords } from '../../../_shared/list-all';
import { adapterForAccount } from '../../../_shared/platforms/factory';
import { reservePlatformRequest } from '../../../_shared/rate-limit';
import { errorResponse, jsonResponse, notFound } from '../../../_shared/response';
import { boundedPathSegment, positiveInteger } from '../../../_shared/request';
import { getPlatformDescriptor, platformRateLimit } from '../../../../shared/platform-registry';
import type { Env } from '../../../_shared/types';

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const accountId = positiveInteger(params.accountId);
  if (!accountId) return errorResponse('账号 ID 无效', 400, 'invalid_id');
  const domainId = boundedPathSegment(params.domainId, 253);
  if (!domainId) return errorResponse('域名 ID 无效', 400, 'invalid_id');
  const account = await getDecryptedAccount(env, accountId);
  if (!account || !account.row.enabled) return notFound();
  const adapter = adapterForAccount(account.row);
  const rateLimit = platformRateLimit(account.row.platform);
  const capabilities = getPlatformDescriptor(account.row.platform)?.capabilities;
  if (!capabilities) return notFound();
  // This endpoint makes two upstream calls (domain detail + records), so it
  // consumes one slot for detail plus one per records page.
  const reserve = () => reservePlatformRequest(env, accountId, rateLimit.accountWindowLimit, rateLimit.windowSeconds);
  await reserve();
  const credentials = { platform: account.row.platform, config: account.config } as const;
  const [domain, records] = await Promise.all([
    adapter.getDomain(credentials, domainId),
    listAllRecords(adapter, credentials, domainId, capabilities.recordPagination, reserve)
  ]);
  return jsonResponse({ domain, records });
};
