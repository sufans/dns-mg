import { decryptJson, maskSecret } from './crypto';
import type { ApiAccountConfig, ApiAccountRow, Env, PublicApiAccount } from './types';
import { getPlatformDescriptor } from '../../shared/platform-registry';

export function toPublicAccount(row: ApiAccountRow, config?: ApiAccountConfig): PublicApiAccount {
  const descriptor = getPlatformDescriptor(row.platform);
  const maskedCredential = descriptor
    ? descriptor.maskedCredentialKeys.map((key) => {
      const field = descriptor.credentials.find((item) => item.key === key);
      const value = config?.[key];
      return field?.secret ? maskSecret(value) : value || 'unknown';
    }).join(' / ')
    : 'unknown';
  return {
    id: row.id,
    platform: row.platform,
    name: row.name,
    groupId: row.group_id,
    groupName: row.group_name,
    groupColor: row.group_color,
    enabled: Boolean(row.enabled),
    maskedCredential,
    lastCheckAt: row.last_check_at,
    lastCheckStatus: row.last_check_status,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function listAccountRows(env: Env, enabledOnly = false): Promise<ApiAccountRow[]> {
  const query = `SELECT a.*, g.name AS group_name, g.color AS group_color
    FROM api_accounts a LEFT JOIN api_groups g ON g.id = a.group_id
    ${enabledOnly ? 'WHERE a.enabled = 1' : ''}
    ORDER BY a.created_at DESC`;
  const { results } = await env.DB.prepare(query).all<ApiAccountRow>();
  return results ?? [];
}

export async function getAccountRow(env: Env, id: number): Promise<ApiAccountRow | null> {
  return env.DB.prepare(
    `SELECT a.*, g.name AS group_name, g.color AS group_color
     FROM api_accounts a LEFT JOIN api_groups g ON g.id = a.group_id
     WHERE a.id = ?`
  )
    .bind(id)
    .first<ApiAccountRow>();
}

export async function groupExists(env: Env, id: number): Promise<boolean> {
  const row = await env.DB.prepare('SELECT 1 AS found FROM api_groups WHERE id = ?').bind(id).first<{ found: number }>();
  return Boolean(row?.found);
}

export async function accountNameExists(
  env: Env,
  platform: string,
  name: string,
  excludeId?: number
): Promise<boolean> {
  const row = await env.DB.prepare(
    'SELECT 1 AS found FROM api_accounts WHERE platform = ? AND name = ? AND id <> ? LIMIT 1'
  )
    .bind(platform, name, excludeId ?? 0)
    .first<{ found: number }>();
  return Boolean(row?.found);
}

export async function decryptAccountConfig(env: Env, row: Pick<ApiAccountRow, 'encrypted_config_json'>): Promise<ApiAccountConfig> {
  return decryptJson<ApiAccountConfig>(row.encrypted_config_json, env.ENCRYPTION_KEY);
}

export async function getDecryptedAccount(env: Env, id: number): Promise<{ row: ApiAccountRow; config: ApiAccountConfig } | null> {
  const row = await getAccountRow(env, id);
  if (!row) return null;
  return { row, config: await decryptAccountConfig(env, row) };
}
