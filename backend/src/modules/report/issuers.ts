// The companies that can issue a report, fixed in code (user decision
// 2026-12-28): SwiftAnt for now, or no company at all. Settings → People
// picks one (Organization.reportIssuer). The frontend lists the same ids in
// frontend/src/lib/issuers.ts. Add or remove an entry here to change the choice.
export const ISSUERS = {
  swiftant: { name: 'SwiftAnt Security' },
} as const;

export type IssuerId = keyof typeof ISSUERS;
/** 'none': the report carries no company name or logo. */
export const ISSUER_IDS = [...(Object.keys(ISSUERS) as IssuerId[]), 'none'] as const;
export const DEFAULT_ISSUER: IssuerId = 'swiftant';
