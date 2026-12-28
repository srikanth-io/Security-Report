// The companies that can issue a report: their name and logo print on the
// report cover. Fixed in code, not created in Settings (user decision
// 2026-12-28): SwiftAnt for now, plus "no company". Settings → People picks
// one. Add or remove an entry here to change the choice; the backend keeps
// the same ids in backend/src/modules/report/issuers.ts.
export type Issuer = {
  id: string;
  /** Name shown in Settings; the report prints its full name. */
  name: string;
  /** Its built-in logo (frontend/public). */
  logo: string;
};

export const ISSUERS: readonly Issuer[] = [
  { id: 'swiftant', name: 'SwiftAnt', logo: '/issuers/swiftant.png' },
];

/** The id of the "no company" choice: reports carry no issuer at all. */
export const NO_ISSUER_ID = 'none';

/** The issuer a new installation uses. */
export const DEFAULT_ISSUER_ID = 'swiftant';
