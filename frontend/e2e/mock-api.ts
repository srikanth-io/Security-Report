import type { Page } from '@playwright/test';

// Answers the API inside the browser, for specs about how screens look: they
// need only the web server (--no-deps), and touch no database or account.

export type Data = 'empty' | 'full';
export const ID = 'eng-0';

const client = (i: number) => ({ id: `cl-${i}`, name: ['Northwind Bank', 'Alder Clinics', 'Fern Logistics'][i], shortCode: `C${i}`, contacts: [], notes: null, _count: { engagements: 3 } });
const engagement = (i: number) => ({
  id: `eng-${i}`, title: `${['Customer portal', 'Mobile API', 'Claims desk', 'Payments', 'Partner hub', 'Intranet', 'Booking'][i]}`, targetName: 'Portal', environment: 'uat', classification: 'Confidential',
  client: client(i % 3), _count: { rounds: 1, findings: 6 }, windowStart: '2026-12-01', windowEnd: '2027-01-20', stage: 'testing',
  clientReference: null, platformOperator: 'Ops', preparedBy: 'E2E', approach: 'grey-box', frameworks: [], nextFindingSeq: 9,
});
const round = (i: number) => ({ id: `r-${i}`, seq: 1, label: 'v1.0', kind: 'initial', status: 'draft', testedAppVersion: null, reportDate: null, issuedAt: null, notes: null, pdfPath: null, pdfSha256: null, updatedAt: '2026-12-30T10:00:00Z' });
const snapshots = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    findingId: `f-${i}`, status: 'Confirmed', severity: ['Critical', 'High', 'Medium', 'Low'][i % 4], cvssScore: [9.4, 7.8, 5.6, 3.1][i % 4], cvssVector: '',
    finding: { id: `f-${i}`, code: `F-00${i + 1}`, title: ['Password reset accepts any code', 'Order totals can be changed', 'Session stays open after sign-out', 'Version shown in headers'][i % 4], shortTitle: null, owaspTop10: `A0${(i % 4) + 1}` },
  }));

/** Answers every call the screens make; a list with nothing in it by default. */
export async function serve(page: Page, who: 'authed' | 'anon' | 'first-run', data: Data = 'empty', withRound = data === 'full') {
  const full = data === 'full';
  const engagements = full ? [0, 1, 2, 3, 4, 5, 6].map(engagement) : [];
  const answers: Array<[RegExp, unknown]> = [
    [/getSignupStatus/, { required: who === 'first-run' }],
    [/getCurrentUser/, { id: 'u', username: 'endtoend-tester', fullName: 'E2E Tester', email: 'e2e@example.test', theme: null, role: 'owner', organization: { id: 'o', name: 'Example', isHost: true } }],
    [/getPortfolio/, engagements.map((e, i) => ({ engagement: e, rounds: [round(i)], currentRoundId: `r-${i}`, snapshots: snapshots(1 + ((i * 3) % 8)), issuedOpen: null, testCases: { pass: 4, fail: 2 } }))],
    [/listClients/, full ? [0, 1, 2].map(client) : []],
    [/listEngagements/, engagements],
    [/getEngagement\//, engagement(0)],
    [/listRounds/, withRound ? [round(0)] : []],
    [/getRound\//, round(0)],
    [/listSnapshots/, full ? snapshots(8) : []],
    [/getFindingsMatrix/, { rounds: withRound ? [round(0)] : [], rows: [] }],
    [/getProfile/, { id: 'u', username: 'endtoend-tester', email: 'e2e@example.test' }],
    [/getBackupSchedule|getOrganization|getReportText|getNarrativeCounts/, {}],
    [/getReportTemplate/, { template: 'swiftant', templates: ['swiftant'], defaultTemplate: 'swiftant' }],
    [/listMembers/, { members: [], invites: [] }],
    [/validate/i, { blocking: [], warnings: [] }],
    [/audit/, { items: [], total: 0, rows: [], entries: [] }],
  ];
  await page.route(/\/api\//, (route) => {
    const url = route.request().url();
    if (who !== 'authed' && /getCurrentUser/.test(url)) return route.fulfill({ status: 401, json: { rCode: 401, rObj: null, rMsg: ['AUTH_REQUIRED'] } });
    // Live updates: an open stream with no news (and no reconnect during the test).
    if (/listenForChanges/.test(url)) return route.fulfill({ contentType: 'text/event-stream', body: 'retry: 600000\n\n' });
    if (/preview/i.test(url)) return route.fulfill({ contentType: 'text/html', body: '<p>Report</p>' });
    return route.fulfill({ json: { rCode: 200, rObj: answers.find(([re]) => re.test(url))?.[1] ?? [], rMsg: [] } });
  });
}

const TABS = ['overview', 'workspace', 'enumeration', 'coverage', 'findings', 'matrix', 'compare', 'narrative', 'roadmap', 'preview'];
const SCOPE = ['assets', 'exclusions', 'tools', 'phases', 'accounts', 'incidents'];
const SETTINGS = ['account', 'security', 'apiTokens', 'people', 'templates', 'reportText', 'glossary', 'references', 'backup', 'audit'];

/** Every signed-in screen, as [data, name, address]. */
export function screens(): Array<[Data, string, string]> {
  return (['full', 'empty'] as const).flatMap((data) =>
    [
      ['dashboard', '/'],
      ...['clients', 'engagements', 'library', 'checklists', 'search', 'nowhere'].map((x) => [x, `/${x}`]),
      ['new engagement', '/engagements/new'],
      ['client', '/clients/cl-0'],
      ...TABS.map((x) => [`engagement ${x}`, `/engagements/${ID}?tab=${x}`]),
      ...(data === 'full' ? [] : SCOPE.map((x) => [`scope ${x}`, `/engagements/${ID}?tab=scope&section=${x}`])),
      ...(data === 'full' ? [] : SETTINGS.map((x) => [`settings ${x}`, `/settings/${x}`])),
    ].map(([screen, url]) => [data, screen!, url!] as [Data, string, string]),
  );
}
