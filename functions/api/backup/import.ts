import { requireAuth, requireSecondVerification } from '../../_shared/auth';
import { decryptJson } from '../../_shared/crypto';
import { logOperation } from '../../_shared/logger';
import { errorResponse, jsonResponse } from '../../_shared/response';
import { backupImportSchema, dnsPlatformSchema } from '../../_shared/validators';
import type { Env } from '../../_shared/types';
import { z } from 'zod';

const backupPayloadSchema = z.object({
  version: z.literal(1),
  groups: z.array(z.object({
    sourceId: z.number().int().positive().optional(),
    id: z.number().int().positive().optional(),
    name: z.string().min(1).max(48),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/)
  })).max(100).default([]),
  accounts: z.array(z.object({
    platform: dnsPlatformSchema,
    name: z.string().min(1).max(120),
    group_id: z.number().int().positive().nullable().optional(),
    encrypted_config_json: z.string().min(1),
    enabled: z.union([z.boolean(), z.number().int().min(0).max(1)])
  })).max(200).default([]),
  settings: z.array(z.object({
    key: z.string().min(1).max(128),
    value: z.string().max(10000)
  })).max(100).default([])
});

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const input = backupImportSchema.parse(await request.json());
  const second = await requireSecondVerification(input.verifyPassword, env);
  if (second) return second;
  let decrypted: unknown;
  try {
    decrypted = await decryptJson<unknown>(input.encryptedPayload, env.ENCRYPTION_KEY);
  } catch {
    return errorResponse('备份内容无法解密，请确认使用了同一 ENCRYPTION_KEY', 400, 'invalid_backup_payload');
  }
  const backup = backupPayloadSchema.parse(decrypted);
  const statements: D1PreparedStatement[] = [];
  const groupNameById = new Map<string, string>();
  for (const group of backup.groups) {
    const sourceId = group.sourceId ?? group.id;
    if (sourceId) groupNameById.set(String(sourceId), group.name);
    statements.push(env.DB.prepare(
      `INSERT INTO api_groups (name, color) VALUES (?, ?)
       ON CONFLICT(name) DO UPDATE SET color = excluded.color, updated_at = ?`
    )
      .bind(group.name, group.color, new Date().toISOString()));
  }
  for (const account of backup.accounts) {
    const groupName = account.group_id ? groupNameById.get(String(account.group_id)) ?? null : null;
    statements.push(env.DB.prepare('DELETE FROM api_accounts WHERE platform = ? AND name = ?')
      .bind(account.platform, account.name));
    statements.push(env.DB.prepare(
      `INSERT INTO api_accounts (platform, name, group_id, encrypted_config_json, enabled)
       VALUES (?, ?, (SELECT id FROM api_groups WHERE name = ?), ?, ?)`
    )
      .bind(account.platform, account.name, groupName, account.encrypted_config_json, account.enabled ? 1 : 0));
  }
  for (const setting of backup.settings) {
    statements.push(env.DB.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
      .bind(setting.key, setting.value, new Date().toISOString()));
  }
  if (statements.length > 0) await env.DB.batch(statements);
  await logOperation(env, request, auth, { action: 'backup.import', targetType: 'backup', detail: { accounts: backup.accounts.length }, success: true });
  return jsonResponse({ imported: true, accounts: backup.accounts.length });
};
