import { requireAuth } from '../../_shared/auth';
import { logOperation } from '../../_shared/logger';
import { jsonResponse } from '../../_shared/response';
import { settingsSchema } from '../../_shared/validators';
import type { Env } from '../../_shared/types';

async function readSettings(env: Env): Promise<Record<string, string>> {
  const { results } = await env.DB.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>();
  return Object.fromEntries((results ?? []).map((row) => [row.key, row.value]));
}

async function readSettingsDto(env: Env) {
  const raw = await readSettings(env);
  const theme = raw.theme === 'dark' || raw.theme === 'light' || raw.theme === 'system' ? raw.theme : 'system';
  const refresh = Number(raw.refreshIntervalMinutes);
  const retention = Number(raw.logRetentionDays ?? env.LOG_RETENTION_DAYS);
  const reminderDays = (raw.emailReminderDays ?? '30,7,0')
    .split(',')
    .map(Number)
    .filter((value) => Number.isInteger(value) && value >= 0 && value <= 365);
  return {
    theme,
    refreshIntervalMinutes: Number.isInteger(refresh) && refresh >= 15 && refresh <= 1440 ? refresh : 60,
    emailReminderEnabled: raw.emailReminderEnabled === 'true',
    emailReminderDays: reminderDays.length > 0 ? reminderDays.slice(0, 10) : [30, 7, 0],
    logRetentionDays: Number.isInteger(retention) && retention >= 7 && retention <= 3650 ? retention : 90
  };
}

function serialize(value: unknown): string {
  if (Array.isArray(value)) return value.join(',');
  if (typeof value === 'boolean') return String(value);
  return String(value);
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  return jsonResponse({ settings: await readSettingsDto(env) });
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  const auth = await requireAuth(request, env);
  if (auth instanceof Response) return auth;
  const input = settingsSchema.parse(await request.json());
  const statements: D1PreparedStatement[] = [];
  for (const [key, value] of Object.entries(input)) {
    statements.push(env.DB.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
      .bind(key, serialize(value), new Date().toISOString())
    );
  }
  if (statements.length > 0) await env.DB.batch(statements);
  await logOperation(env, request, auth, { action: 'settings.update', targetType: 'settings', detail: input, success: true });
  return jsonResponse({ settings: await readSettingsDto(env) });
};
