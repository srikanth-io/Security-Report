import { SetMetadata } from '@nestjs/common';

/**
 * Who may call a route, beyond being signed in:
 *   owner     an owner of their own company
 *   host      anyone in the company that runs this instance
 *   hostOwner an owner of the company that runs this instance
 */
export type AccessRule = 'owner' | 'host' | 'hostOwner';

export const ACCESS_RULE = 'ACCESS_RULE';
export const Access = (rule: AccessRule) => SetMetadata(ACCESS_RULE, rule);

export function isAllowed(rule: AccessRule | undefined, who: { role: string; isHost: boolean }): boolean {
  if (!rule) return true;
  const owner = who.role === 'owner';
  if (rule === 'owner') return owner;
  return who.isHost && (rule === 'host' || owner);
}
