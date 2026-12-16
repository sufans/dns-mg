import type { ApiAccountConfig } from './types';
import { getPlatformDescriptor, missingCredentialKeys } from '../../shared/platform-registry';

export type CredentialInput = Record<string, string>;

/**
 * Builds a complete config for one platform from user input.
 * Returns null when a required credential is missing, so callers can reject the
 * request instead of persisting a config shaped for a different platform.
 */
export function buildAccountConfig(platform: string, credentials: CredentialInput): ApiAccountConfig | null {
  const descriptor = getPlatformDescriptor(platform);
  if (!descriptor || missingCredentialKeys(platform, credentials).length > 0) return null;
  return descriptor.credentials.reduce<ApiAccountConfig>((config, field) => {
    const value = credentials[field.key];
    if (value?.trim()) config[field.key] = value;
    return config;
  }, {});
}

/**
 * Merges partially submitted credentials into the stored config. The edit form
 * never echoes secrets back, so untouched fields arrive blank and must be kept.
 */
export function mergeAccountConfig(platform: string, oldConfig: ApiAccountConfig, credentials?: CredentialInput): ApiAccountConfig {
  if (!credentials) return oldConfig;
  const descriptor = getPlatformDescriptor(platform);
  if (!descriptor) return oldConfig;
  const merged: ApiAccountConfig = {};
  for (const field of descriptor.credentials) {
    const submitted = credentials[field.key];
    const value = submitted?.trim() ? submitted : oldConfig[field.key];
    if (value?.trim()) merged[field.key] = value;
  }
  return merged;
}
