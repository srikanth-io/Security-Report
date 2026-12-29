import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';

export type TokenScope = 'read' | 'write';

const TOKEN_PREFIX = 'srm_';
const DAY_MS = 1000 * 60 * 60 * 24;
export const TOKEN_LIMIT = 20; // per user

export const NewApiTokenSchema = z.object({
  name: z.string().trim().min(1).max(64),
  scope: z.enum(['read', 'write']),
  expiresInDays: z.number().int().min(1).max(365).default(90),
});
export type NewApiToken = z.infer<typeof NewApiTokenSchema>;

export const hashApiToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** A new token and the row that stores it. Unguessable, so a plain hash is enough. */
export function newApiToken({ name, scope, expiresInDays }: NewApiToken) {
  const token = TOKEN_PREFIX + randomBytes(32).toString('base64url');
  return { token, data: { name, scope, tokenHash: hashApiToken(token), expiresAt: new Date(Date.now() + expiresInDays * DAY_MS) } };
}

/** The token in an Authorization header, or null when the header carries none. */
export function bearerToken(header: string | undefined): string | null {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(header ?? '');
  return m ? m[1]! : null;
}

/**
 * The only routes an API token can call, whatever the user's own role. A route
 * missing here is refused, so a new one stays closed until it is added.
 * Left out on purpose: accounts, people, profile, settings, backups, the audit
 * log, issuing a round, running tools on the server, and every delete.
 */
export const TOKEN_ROUTES: Record<TokenScope, readonly string[]> = {
  read: [
    'POST /api/mcp',
    'POST /api/cvss/calculateScore',
    'POST /api/rounds/:id/validateRound',
    'GET /api/clients/listClients',
    'GET /api/dashboard/searchFindings',
    'GET /api/engagements/listEngagements',
    'GET /api/engagements/getEngagement/:id',
    'GET /api/engagements/:engagementId/listAssets',
    'GET /api/engagements/:engagementId/listScopeNotes',
    'GET /api/engagements/:engagementId/listTools',
    'GET /api/engagements/:engagementId/listPhases',
    'GET /api/engagements/:engagementId/listTestCases',
    'GET /api/engagements/:engagementId/listTestAccounts',
    'GET /api/engagements/:engagementId/listIncidents',
    'GET /api/engagements/:engagementId/listEnumItems',
    'GET /api/engagements/:engagementId/listRounds',
    'GET /api/engagements/:engagementId/getFindingsMatrix',
    'GET /api/engagements/:engagementId/compareRounds',
    'GET /api/rounds/getRound/:id',
    'GET /api/rounds/:roundId/listSnapshots',
    'GET /api/rounds/:roundId/getRoundFinding/:findingId',
    'GET /api/findings/getFinding/:id',
    'GET /api/evidence/getEvidenceFile/:id',
    'GET /api/library/listLibraryFindings',
  ],
  write: [
    'POST /api/clients/createClient',
    'POST /api/engagements/createEngagement',
    'PATCH /api/engagements/updateEngagement/:id',
    'POST /api/engagements/:engagementId/createAsset',
    'POST /api/engagements/:engagementId/createScopeNote',
    'POST /api/engagements/:engagementId/createTool',
    'POST /api/engagements/:engagementId/createTestAccount',
    'POST /api/engagements/:engagementId/createIncident',
    'POST /api/engagements/:engagementId/createEnumItem',
    'POST /api/engagements/:engagementId/createTestCase',
    'PATCH /api/engagements/:engagementId/updateTestCase/:id',
    'POST /api/engagements/:engagementId/createRound',
    'PATCH /api/rounds/updateRound/:id',
    'PUT /api/rounds/:id/updateNarrative',
    'PUT /api/rounds/:id/updateRoadmap',
    'POST /api/engagements/:engagementId/createFinding',
    'PATCH /api/findings/updateFinding/:id',
    'PUT /api/findings/setRelatedFindings/:id',
    'PUT /api/rounds/:roundId/updateRoundFinding/:findingId',
    'POST /api/snapshots/:snapshotId/uploadEvidence',
    'POST /api/library/createLibraryFinding',
    'POST /api/engagements/:engagementId/createFindingFromLibrary/:libraryId',
  ],
};

export function tokenMayCall(scope: TokenScope, method: string, route: string | undefined): boolean {
  const key = `${method} ${route}`;
  return TOKEN_ROUTES.read.includes(key) || (scope === 'write' && TOKEN_ROUTES.write.includes(key));
}
