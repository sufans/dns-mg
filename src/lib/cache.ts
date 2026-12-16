import { queryClient } from './query';

export const queryKeys = {
  auth: ['auth'] as const,
  accounts: ['accounts'] as const,
  groups: ['groups'] as const,
  domains: ['domains'] as const,
  domainDetails: ['domain-detail'] as const,
  settings: ['settings'] as const,
  logs: ['logs'] as const
};

export function clearAuthCache(): void {
  queryClient.removeQueries({ queryKey: queryKeys.auth });
}

export async function invalidateDomainData(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.domains }),
    queryClient.invalidateQueries({ queryKey: queryKeys.domainDetails })
  ]);
}

export async function invalidateAccountData(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.accounts }),
    invalidateDomainData()
  ]);
}

export async function invalidateGroupData(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.groups }),
    queryClient.invalidateQueries({ queryKey: queryKeys.accounts }),
    invalidateDomainData()
  ]);
}
