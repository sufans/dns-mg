import { z } from 'zod';
import { PLATFORM_IDS, RECORD_TYPES } from '../../shared/platform-registry';

export const dnsPlatformSchema = z.enum(PLATFORM_IDS);

export const loginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256)
});

export const secondVerifySchema = z.object({
  password: z.string().min(1).max(256)
});

export const createAccountSchema = z.object({
  platform: dnsPlatformSchema,
  name: z.string().min(1).max(120),
  groupId: z.number().int().positive().nullable().optional(),
  enabled: z.boolean().default(true),
  credentials: z.record(z.string(), z.string().min(1).max(1024)),
  verifyPassword: z.string().min(1).max(256),
  checkConnection: z.boolean().default(true)
});

export const updateAccountSchema = createAccountSchema.partial().extend({
  verifyPassword: z.string().min(1).max(256).optional(),
  checkConnection: z.boolean().optional()
});

export const groupSchema = z.object({
  name: z.string().min(1).max(48),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/)
});

export const recordTypeSchema = z.enum(RECORD_TYPES);

export const dnsRecordInputSchema = z.object({
  name: z.string().min(1).max(253),
  type: recordTypeSchema,
  value: z.string().min(1).max(4096),
  line: z.string().min(1).max(64).nullable().optional(),
  ttl: z.number().int().min(60).max(86400),
  priority: z.number().int().min(0).max(65535).nullable().optional(),
  remark: z.string().max(256).nullable().optional(),
  proxied: z.boolean().nullable().optional()
});

export const batchRecordSchema = z
  .object({
    accountId: z.number().int().positive(),
    domainId: z.string().min(1).max(128),
    operation: z.enum(['delete', 'status', 'ttl', 'line']),
    ids: z.array(z.string().min(1).max(128)).min(1).max(100),
    value: z.union([z.string(), z.number(), z.boolean()]).optional()
  })
  .superRefine((input, context) => {
    if (input.operation === 'status' && typeof input.value !== 'boolean') {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['value'], message: '批量状态操作需要布尔值' });
    }
    if (input.operation === 'ttl' && (typeof input.value !== 'number' || !Number.isInteger(input.value) || input.value < 60 || input.value > 86400)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['value'], message: '批量 TTL 必须是 60-86400 的整数' });
    }
    if (input.operation === 'line' && (typeof input.value !== 'string' || input.value.trim() === '' || input.value.length > 64)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['value'], message: '批量线路必须是 1-64 字符的字符串' });
    }
  });

export const recordStatusSchema = z.object({ enabled: z.boolean() });

export const domainCacheRefreshSchema = z.object({
  accountId: z.number().int().positive().optional()
});

export const settingsSchema = z.object({
  theme: z.enum(['dark', 'light', 'system']).optional(),
  refreshIntervalMinutes: z.number().int().min(15).max(1440).optional(),
  emailReminderEnabled: z.boolean().optional(),
  emailReminderDays: z.array(z.number().int().min(0).max(365)).min(1).max(10).optional(),
  logRetentionDays: z.number().int().min(7).max(3650).optional()
});

export const importAccountsSchema = z.object({
  encryptedPayload: z.string().min(1),
  verifyPassword: z.string().min(1).max(256)
});

export const backupImportSchema = importAccountsSchema;
