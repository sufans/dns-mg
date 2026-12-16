import { requireAuth, requireSecondVerification } from '../../../_shared/auth';
import { buildAccountConfig, mergeAccountConfig } from '../../../_shared/account-config';
import { encryptJson } from '../../../_shared/crypto';
import { accountNameExists, decryptAccountConfig, getAccountRow, groupExists, toPublicAccount } from '../../../_shared/db';
import { clearDomainCacheSafe } from '../../../_shared/domain-cache';
import { logOperation } from '../../../_shared/logger';
import { errorResponse, jsonResponse, noContent, notFound } from '../../../_shared/response';
import { positiveInteger } from '../../../_shared/request';
import { updateAccountSchema } from '../../../_shared/validators';
import type { Env } from '../../../_shared/types';

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const id = positiveInteger(params.id);
  if (!id) return errorResponse('账号 ID 无效', 400, 'invalid_id');
  const row = await getAccountRow(env, id);
  if (!row) return notFound();
  const config = await decryptAccountConfig(env, row);
  return jsonResponse({ account: toPublicAccount(row, config) });
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const id = positiveInteger(params.id);
  if (!id) return errorResponse('账号 ID 无效', 400, 'invalid_id');
  const row = await getAccountRow(env, id);
  if (!row) return notFound();
  const input = updateAccountSchema.parse(await request.json());
  if (input.groupId && !(await groupExists(env, input.groupId))) {
    return errorResponse('所选分组不存在', 400, 'invalid_group');
  }
  const platform = input.platform ?? row.platform;
  const name = input.name ?? row.name;
  const platformChanged = platform !== row.platform;
  if (await accountNameExists(env, platform, name, id)) {
    return errorResponse('同平台下已存在同名账号', 409, 'account_name_conflict');
  }
  if (platformChanged && !input.credentials) {
    return errorResponse('切换平台时必须重新提交该平台的凭证', 400, 'credentials_required');
  }
  let oldConfig: Awaited<ReturnType<typeof decryptAccountConfig>> | null = null;
  try {
    oldConfig = await decryptAccountConfig(env, row);
  } catch {
    // A rotated/corrupt encryption key must not lock the account permanently.
    // A complete credential submission below can replace the unreadable value.
    if (!input.credentials) {
      return errorResponse('账号凭证无法解密，请重新填写全部凭证', 400, 'credentials_required');
    }
  }
  // A config built for one platform has a different shape than the target one,
  // so platform switches must start from the submitted credentials alone.
  const candidateConfig = input.credentials
    ? (platformChanged || !oldConfig ? buildAccountConfig(platform, input.credentials) : mergeAccountConfig(platform, oldConfig, input.credentials))
    : oldConfig;
  // Normalize again so a legacy/corrupt config cannot be persisted with
  // missing or obsolete fields after a partial edit.
  const newConfig = candidateConfig ? buildAccountConfig(platform, candidateConfig) : null;
  if (!newConfig) return errorResponse('凭证不完整，请填写该平台要求的全部字段', 400, 'invalid_credentials');
  if (input.credentials || input.platform || input.enabled === false) {
    const second = await requireSecondVerification(input.verifyPassword, env);
    if (second) return second;
  }
  const encrypted = input.credentials ? await encryptJson(newConfig, env.ENCRYPTION_KEY) : row.encrypted_config_json;
  const result = await env.DB.prepare(
    `UPDATE api_accounts SET platform = ?, name = ?, group_id = ?, encrypted_config_json = ?, enabled = ?, updated_at = ?
     WHERE id = ? AND NOT EXISTS (
       SELECT 1 FROM api_accounts WHERE platform = ? AND name = ? AND id <> ?
     )`
  )
    .bind(
      platform,
      name,
      input.groupId === undefined ? row.group_id : input.groupId,
      encrypted,
      input.enabled === undefined ? row.enabled : input.enabled ? 1 : 0,
      new Date().toISOString(),
      id,
      platform,
      name,
      id
    )
    .run();
  if (!result.meta.changes) {
    const exists = await getAccountRow(env, id);
    return exists ? errorResponse('同平台下已存在同名账号', 409, 'account_name_conflict') : notFound();
  }
  await clearDomainCacheSafe(env, id);
  const updated = await getAccountRow(env, id);
  if (!updated) return errorResponse('账号更新失败', 500, 'account_update_failed');
  await logOperation(env, request, auth, { action: 'account.update', targetType: 'api_account', targetId: String(id), success: true });
  return jsonResponse({ account: toPublicAccount(updated, newConfig) });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const id = positiveInteger(params.id);
  if (!id) return errorResponse('账号 ID 无效', 400, 'invalid_id');
  const row = await getAccountRow(env, id);
  if (!row) return notFound();
  const { verifyPassword } = (await request.json().catch(() => ({}))) as { verifyPassword?: string };
  const second = await requireSecondVerification(verifyPassword, env);
  if (second) return second;
  await env.DB.prepare('DELETE FROM api_accounts WHERE id = ?').bind(id).run();
  await clearDomainCacheSafe(env, id);
  await logOperation(env, request, auth, { action: 'account.delete', targetType: 'api_account', targetId: String(id), success: true });
  return noContent();
};
