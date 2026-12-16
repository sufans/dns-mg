import { requireAuth, requireSecondVerification } from '../../_shared/auth';
import { encryptJson } from '../../_shared/crypto';
import { accountNameExists, decryptAccountConfig, groupExists, listAccountRows, toPublicAccount } from '../../_shared/db';
import { logOperation } from '../../_shared/logger';
import { errorResponse, jsonResponse } from '../../_shared/response';
import { createAccountSchema } from '../../_shared/validators';
import { adapterForAccount } from '../../_shared/platforms/factory';
import { reservePlatformRequest } from '../../_shared/rate-limit';
import { buildAccountConfig } from '../../_shared/account-config';
import { getPlatformDescriptor, platformRateLimit } from '../../../shared/platform-registry';
import type { ApiAccountConfig, ApiAccountRow, Env } from '../../_shared/types';

async function updateCheckStatus(env: Env, row: ApiAccountRow, config: ApiAccountConfig): Promise<void> {
  const adapter = adapterForAccount(row);
  const supportsDomainPagination = Boolean(getPlatformDescriptor(row.platform)?.capabilities.domainPagination);
  const rateLimit = platformRateLimit(row.platform);
  await reservePlatformRequest(env, row.id, rateLimit.accountWindowLimit, rateLimit.windowSeconds);
  try {
    await adapter.listDomains({ platform: row.platform, config }, supportsDomainPagination ? { page: 1, size: 1 } : undefined);
    await env.DB.prepare('UPDATE api_accounts SET last_check_at = ?, last_check_status = ?, last_error = NULL WHERE id = ?')
      .bind(new Date().toISOString(), 'success', row.id)
      .run();
  } catch (error) {
    const message = error instanceof Error ? error.message : '连接检测失败';
    await env.DB.prepare('UPDATE api_accounts SET last_check_at = ?, last_check_status = ?, last_error = ? WHERE id = ?')
      .bind(new Date().toISOString(), 'failed', message, row.id)
      .run();
    throw error;
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const rows = await listAccountRows(env);
  const accounts = await Promise.all(rows.map(async (row) => {
    try {
      return toPublicAccount(row, await decryptAccountConfig(env, row));
    } catch {
      // One row with a key-rotation/corruption problem must not hide every account.
      return {
        ...toPublicAccount(row),
        lastError: row.last_error ?? '凭证无法解密，请重新录入该账号'
      };
    }
  }));
  return jsonResponse({ accounts });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const input = createAccountSchema.parse(await request.json());
  if (input.groupId && !(await groupExists(env, input.groupId))) {
    return errorResponse('所选分组不存在', 400, 'invalid_group');
  }
  if (await accountNameExists(env, input.platform, input.name)) {
    return errorResponse('同平台下已存在同名账号', 409, 'account_name_conflict');
  }
  const second = await requireSecondVerification(input.verifyPassword, env);
  if (second) return second;

  const config = buildAccountConfig(input.platform, input.credentials);
  if (!config) return errorResponse('凭证不完整，请填写该平台要求的全部字段', 400, 'invalid_credentials');
  const encrypted = await encryptJson(config, env.ENCRYPTION_KEY);
  const result = await env.DB.prepare(
    `INSERT INTO api_accounts (platform, name, group_id, encrypted_config_json, enabled)
     SELECT ?, ?, ?, ?, ?
     WHERE NOT EXISTS (
       SELECT 1 FROM api_accounts WHERE platform = ? AND name = ?
     )`
  )
    .bind(input.platform, input.name, input.groupId ?? null, encrypted, input.enabled ? 1 : 0, input.platform, input.name)
    .run();
  if (!result.meta.changes) return errorResponse('同平台下已存在同名账号', 409, 'account_name_conflict');
  const id = Number(result.meta.last_row_id);
  const row = await env.DB.prepare(
    `SELECT a.*, g.name AS group_name, g.color AS group_color
     FROM api_accounts a LEFT JOIN api_groups g ON g.id = a.group_id WHERE a.id = ?`
  )
    .bind(id)
    .first<ApiAccountRow>();
  if (!row) return errorResponse('账号创建失败', 500, 'account_create_failed');

  let warning: string | null = null;
  if (input.checkConnection) {
    try {
      await updateCheckStatus(env, row, config);
    } catch (error) {
      warning = error instanceof Error ? error.message : '连接检测失败';
    }
  }
  await logOperation(env, request, auth, { action: 'account.create', targetType: 'api_account', targetId: String(id), detail: { platform: input.platform, name: input.name }, success: true });
  return jsonResponse({ account: toPublicAccount(row, config), warning });
};
