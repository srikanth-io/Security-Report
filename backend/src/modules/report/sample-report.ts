import type { FindingVM, ReportViewModel, Severity } from '@security-report/shared';
import { OWASP_TOP_10_2025 } from '@security-report/shared';

/**
 * A made-up report for Settings → Report templates while the company has no
 * round of its own, so a template can be seen (and downloaded) before the
 * first engagement exists. It names no real company, is never stored, and is
 * replaced by the company's latest round as soon as there is one.
 */
const ROUND = 'v1.0';
const DATE = '2026-01-30T00:00:00.000Z';

function finding(
  n: number,
  title: string,
  severity: Severity,
  cvssScore: number,
  cvssVector: string,
  owasp: number,
  cwe: string,
  asset: string,
  text: { description: string; impact: string[]; steps: { text: string; command?: string }[]; expected: string; actual: string; fix: string[] },
): FindingVM {
  return {
    code: `F-00${n}`,
    title,
    severity,
    cvssScore,
    cvssVector,
    status: 'Confirmed',
    owaspTop10: OWASP_TOP_10_2025[owasp - 1],
    cweIds: [cwe],
    affectedAsset: asset,
    firstSeenRoundLabel: ROUND,
    lastTestedRoundLabel: `${ROUND} · build 1.0.0`,
    description: [text.description],
    businessImpact: text.impact,
    steps: text.steps.map((s, i) => ({ n: i + 1, ...s })),
    expectedResult: text.expected,
    actualResult: text.actual,
    evidence: [],
    remediation: text.fix.map((t, i) => ({ priority: i === 0 ? 'immediate' : 'short-term', text: t })),
  };
}

const FINDINGS: FindingVM[] = [
  finding(1, 'Any user can read another customer’s invoices', 'Critical', 9.1, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N', 1, 'CWE-639', 'api.example.com/invoices/{id}', {
    description: 'The invoice endpoint looks an invoice up by its number and does not check who is asking. Changing the number in the address returns the invoice of another customer.',
    impact: ['Names, addresses and amounts of every customer can be read.', 'Invoices can be collected in bulk, because the numbers follow each other.'],
    steps: [{ text: 'Sign in as customer A and open one of their invoices.' }, { text: 'Ask for an invoice number that belongs to customer B.', command: 'curl -H "Authorization: Bearer <token A>" https://api.example.com/invoices/1002' }],
    expected: 'The server refuses with 403 Forbidden.',
    actual: 'The server answers 200 OK with the invoice of customer B.',
    fix: ['Check on the server that the invoice belongs to the signed-in customer.', 'Add an automated test that asks for another customer’s records.'],
  }),
  finding(2, 'Search field allows SQL injection', 'High', 8.1, 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N', 5, 'CWE-89', 'portal.example.com/search', {
    description: 'The search text is placed into the database query as it was typed. A crafted search changes the query itself.',
    impact: ['A signed-in user can read and change data outside their own account.'],
    steps: [{ text: 'Search for a text that contains a single quote and compare the answers.' }],
    expected: 'The text is searched for as it is.',
    actual: 'The page shows a database error, and the query can be changed.',
    fix: ['Use parameterised queries for every database call.', 'Give the application’s database account only the rights it needs.'],
  }),
  finding(3, 'Sign-in has no limit on wrong passwords', 'Medium', 5.3, 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N', 7, 'CWE-307', 'portal.example.com/login', {
    description: 'Wrong passwords can be tried without a pause or a lock, so weak passwords can be guessed.',
    impact: ['Accounts with a common password can be taken over.'],
    steps: [{ text: 'Send 200 wrong passwords for one account, then the right one.' }],
    expected: 'The account is slowed down or locked after a few attempts.',
    actual: 'Every attempt is answered at once and the last one signs in.',
    fix: ['Slow down and then lock sign-in after repeated wrong passwords.', 'Offer two-factor authentication.'],
  }),
  finding(4, 'Security headers are missing', 'Low', 3.1, 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N', 2, 'CWE-693', 'portal.example.com', {
    description: 'The portal does not send a content security policy or a frame rule.',
    impact: ['Another weakness, such as script injection, becomes easier to use.'],
    steps: [{ text: 'Look at the answer headers of the start page.', command: 'curl -I https://portal.example.com' }],
    expected: 'Content-Security-Policy and X-Frame-Options are present.',
    actual: 'Neither header is sent.',
    fix: ['Send both headers from the web server for every page.'],
  }),
];

/** The parts that come from the company's own settings, so the sample looks like its reports. */
export type SampleSettings = Pick<ReportViewModel, 'glossary' | 'references' | 'reportText' | 'branding'>;

export function sampleReport(settings: SampleSettings): ReportViewModel {
  const item = (code: string, actionText: string) => ({ findingCode: code, findingCodes: [code], actionText });
  return {
    classification: 'Sample',
    engagement: {
      clientName: 'Example Company',
      clientReference: 'SAMPLE-001',
      title: 'Customer Portal Security Assessment',
      targetName: 'Customer Portal',
      environment: 'Staging',
      approach: 'Grey box',
      frameworks: ['OWASP Top 10:2025', 'PTES', 'CVSS v3.1'],
      preparedBy: 'Security team',
      windowStart: '2026-01-12T00:00:00.000Z',
      windowEnd: '2026-01-23T00:00:00.000Z',
      testCasesExecuted: 48,
      phaseCount: 4,
    },
    round: { label: ROUND, kind: 'initial', seq: 1, reportDate: DATE, testedAppVersion: '1.0.0' },
    versionHistory: [{ label: ROUND, date: DATE, build: '1.0.0', summary: 'First assessment', isCurrent: true }],
    severityTotals: { Critical: 1, High: 1, Medium: 1, Low: 1, Informational: 0, closedSinceInitial: 0 },
    findings: FINDINGS,
    narrative: {
      executiveSummary: 'This is a sample report. It shows how a finished report looks in this template, with made-up findings for a made-up company.',
      riskPostureText: 'One critical and one high finding let a user reach data that is not theirs. Both should be fixed before the portal is opened to customers.',
      riskRating: 'High',
      rootCauses: 'Access rights and input are checked in the browser but not again on the server.',
      businessConsequences: 'Customer data could be read by other customers, which would have to be reported.',
      strategicRecommendations: 'Check every request on the server and add security tests to each release.',
      conclusion: 'The portal has a sound base. Fixing the first two findings removes most of the risk.',
    },
    scope: {
      assets: [
        { name: 'Customer portal', url: 'https://portal.example.com', stackNotes: 'Web application' },
        { name: 'Portal API', url: 'https://api.example.com', stackNotes: 'REST API' },
      ],
      exclusions: ['Payment provider'],
      constraints: ['Tests that could interrupt the service were not run.'],
    },
    methodology: {
      phases: [
        { name: 'Information gathering', status: 'done' },
        { name: 'Vulnerability analysis', status: 'done' },
        { name: 'Exploitation', status: 'done' },
        { name: 'Reporting', status: 'done' },
      ],
      tools: [{ name: 'Burp Suite', use: 'Reading and changing requests' }, { name: 'Nmap', use: 'Finding open services' }],
    },
    roadmap: {
      P0: { timeline: 'Within 7 days', items: [item('F-001', 'Check the owner of every invoice on the server')] },
      P1: { timeline: 'Within 30 days', items: [item('F-002', 'Use parameterised queries'), item('F-003', 'Limit wrong passwords')] },
      P2: { timeline: 'Within 90 days', items: [item('F-004', 'Send the missing headers')] },
      extra: [],
    },
    testAccounts: [{ role: 'Customer', maskedIdentifier: 'cust***@example.com' }],
    incidents: [],
    owaspCoverage: OWASP_TOP_10_2025.map((code) => {
      const n = FINDINGS.filter((f) => f.owaspTop10 === code).length;
      return { code, state: n ? 'tested-with-findings' : 'tested-no-findings', findingCount: n };
    }),
    evidenceRegister: [],
    appendixD: {
      rounds: [{ label: ROUND, isCurrent: true, testedBuild: '1.0.0', closed: 0, failed: 0, reopened: 0, newCount: 4, notRetested: 0, retested: 4 }],
      statusByRound: FINDINGS.map((f) => ({ code: f.code, title: f.title, statuses: [{ roundLabel: ROUND, status: f.status }] })),
    },
    ...settings,
  };
}
