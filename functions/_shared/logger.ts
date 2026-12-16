import { clientIp } from './rate-limit';
import type { AuthContext, Env } from './types';

export async function logOperation(
  env: Env,
  request: Request,
  auth: AuthContext | null,
  payload: {
    action: string;
    targetType?: string;
    targetId?: string;
    detail?: unknown;
    success: boolean;
    errorMessage?: string | null;
  }
): Promise<void> {
  try {
    await env.DB.prepare(
      `INSERT INTO operation_logs (actor, ip, action, target_type, target_id, detail_json, success, error_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        auth?.username ?? 'anonymous',
        clientIp(request),
        payload.action,
        payload.targetType ?? '',
        payload.targetId ?? '',
        JSON.stringify(payload.detail ?? {}),
        payload.success ? 1 : 0,
        payload.errorMessage ?? null
      )
      .run();
  } catch (error) {
    // Logging must never break production requests, but a silently dropped audit
    // entry is a security problem: surface it in the Worker log instead.
    console.error('[logOperation] failed to persist audit log', payload.action, error);
  }
}

export async function purgeOldLogs(env: Env): Promise<void> {
  const stored = await env.DB.prepare("SELECT value FROM settings WHERE key = 'logRetentionDays'")
    .first<{ value: string }>();
  const parsed = Number(stored?.value ?? env.LOG_RETENTION_DAYS ?? 90);
  const days = Number.isFinite(parsed) ? Math.min(Math.max(Math.trunc(parsed), 7), 3650) : 90;
  await env.DB.prepare("DELETE FROM operation_logs WHERE created_at < datetime('now', ?)")
    .bind(`-${days} days`)
    .run();
}
