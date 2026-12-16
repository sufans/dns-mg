import { requireAuth, requireSecondVerification } from '../../_shared/auth';
import { decryptJson } from '../../_shared/crypto';
import { logOperation } from '../../_shared/logger';
import { errorResponse, jsonResponse } from '../../_shared/response';
import { dnsPlatformSchema, importAccountsSchema } from '../../_shared/validators';
import type { Env } from '../../_shared/types';
import { z } from 'zod';

const accountsExportSchema = z.object({
  version: z.literal(1),
  accounts: z.array(z.object({
    platform: dnsPlatformSchema,
    name: z.string().min(1).max(120),
    groupId: z.number().int().positive().nullable(),
    encryptedConfigJson: z.string().min(1),
    enabled: z.boolean()
  })).max(200)
});

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const input = importAccountsSchema.parse(await request.json());
  const second = await requireSecondVerification(input.verifyPassword, env);
  if (second) return second;
  let decrypted: unknown;
  try {
    decrypted = await decryptJson<unknown>(input.encryptedPayload, env.ENCRYPTION_KEY);
  } catch {
    return errorResponse('账号导入内容无法解密', 400, 'invalid_import_payload');
  }
  const payload = accountsExportSchema.parse(decrypted);
  const statements: D1PreparedStatement[] = [];
  for (const account of payload.accounts) {
    statements.push(env.DB.prepare('DELETE FROM api_accounts WHERE platform = ? AND name = ?')
      .bind(account.platform, account.name));
    statements.push(env.DB.prepare(
      `INSERT INTO api_accounts (platform, name, group_id, encrypted_config_json, enabled)
       VALUES (?, ?, (SELECT id FROM api_groups WHERE id = ?), ?, ?)`
    )
      .bind(account.platform, account.name, account.groupId, account.encryptedConfigJson, account.enabled ? 1 : 0));
  }
  if (statements.length > 0) await env.DB.batch(statements);
  await logOperation(env, request, auth, { action: 'account.import', targetType: 'api_account', detail: { count: payload.accounts.length }, success: true });
  return jsonResponse({ imported: payload.accounts.length });
};
