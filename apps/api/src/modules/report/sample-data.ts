import type { ReportViewModel } from '@vapt/shared';

/**
 * The DMVIC Motor R2 sample used by the Phase 0 report spike.
 * Mirrors the illustrative data in VAPT-report-template.html so a side-by-side
 * comparison with the template proves the renderer output matches the design.
 */
export const sampleDmvicMotorR2: ReportViewModel = {
  classification: 'Confidential',
  engagement: {
    clientName: 'DMVIC',
    clientReference: 'ENG-2026-MOTOR',
    title: 'Motor Insurance Portal',
    targetName: 'Motor Insurance Portal',
    environment: 'UAT',
    approach: 'Grey-box, authenticated',
    frameworks: [
      'OWASP Top 10:2025',
      'OWASP API Top 10:2023',
      'CVSS v3.1',
      'CWE',
      'PTES',
    ],
    preparedBy: 'SwiftAnt Security',
    windowStart: '2026-11-10',
    windowEnd: '2026-11-21',
    testCasesExecuted: 162,
    phaseCount: 7,
  },
  round: {
    label: 'R2',
    kind: 'retest',
    seq: 3,
    reportDate: '2026-12-17',
    testedAppVersion: '2.3.1-rc4',
    note: 'Retested against build 2.3.1-rc4. Three test accounts created in v1.0 remain blocked.',
  },
  versionHistory: [
    {
      label: 'v1.0',
      date: '2026-10-15',
      build: '2.1.0',
      summary: 'Initial test. 30 live findings',
    },
    {
      label: 'R1',
      date: '2026-11-18',
      build: '2.2.3',
      summary: '12 retested: 5 closed, 7 failed. 1 new finding',
    },
    {
      label: 'R2',
      date: '2026-12-17',
      build: '2.3.1-rc4',
      summary: '8 retested: 2 closed, 5 failed, 1 reopened. This report',
      isCurrent: true,
    },
  ],
  severityTotals: {
    Critical: 0,
    High: 1,
    Medium: 10,
    Low: 12,
    Informational: 2,
    closedSinceInitial: 6,
  },
  findings: [
    {
      code: 'F-017',
      title: 'Role ID mass assignment lets a broker admin create a super-admin',
      shortTitle: 'Role ID mass assignment',
      severity: 'Critical',
      cvssScore: 9.6,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:N',
      status: 'Closed',
      owaspTop10: 'A01:2025 Broken Access Control',
      owaspApi: 'API3:2023 Property Level Authorization',
      cweIds: ['CWE-915', 'CWE-269', 'CWE-266'],
      affectedAsset: 'Motor API · user creation endpoint',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'R2 · build 2.3.1-rc4',
      description: [
        'The user-creation endpoint accepts a role identifier supplied by the client and assigns it to the new account without checking whether the caller may grant that role. A broker admin can change the value in the request and create an account with the association-level super-admin role.',
        'A control request with a broker-tier role and the same request with the super-admin role both return HTTP 200. The entity identifier is bound server-side, so the defect is specific to the role field.',
      ],
      businessImpact: [
        'A single broker administrator can create an account that oversees every insurer, broker and agent on the platform.',
        'With control of the activation email, this is a full escalation from one tenant to platform-wide administration.',
      ],
      statusHistory: [
        { roundLabel: 'v1.0', date: '2026-10-15', status: 'Confirmed', reason: 'First seen' },
        {
          roundLabel: 'R1',
          date: '2026-11-18',
          status: 'Retest Failed',
          reason: 'Role check added on one route only',
        },
        {
          roundLabel: 'R2',
          date: '2026-12-17',
          status: 'Closed',
          reason: 'Tampered request returns 403',
          isCurrent: true,
        },
      ],
      steps: [
        {
          n: 1,
          text: 'Sign in as a broker admin test account and confirm that the Add User form offers broker-tier roles only.',
          command: 'Login: https://uat.example.com/login · Users, then Add User',
        },
        {
          n: 2,
          text: 'Send a control request with a broker-tier role. The server returns HTTP 200.',
          command:
            'POST /V1/users/create · Authorization: Bearer [token]\nBody: RoleID=BROKER_VIEWER',
        },
        {
          n: 3,
          text: 'Resend the same request with only the role changed to the super-admin value.',
          command: 'Body: RoleID=SUPER_ADMIN',
        },
      ],
      expectedResult: 'HTTP 403. No account is created.',
      actualResult: 'HTTP 403, as expected. In v1.0 and R1: HTTP 200.',
      evidence: [
        {
          caption: 'Super-admin account listed in the broker tenant',
          phase: 'before',
          roundLabel: 'v1.0',
        },
        {
          caption: 'Tampered request rejected with HTTP 403',
          phase: 'after',
          roundLabel: 'R2',
        },
      ],
      remediation: [
        {
          priority: 'immediate',
          text: "Derive the assignable roles from the caller's own role and entity, both taken from the token. Reject any other role with HTTP 403 before the record is inserted.",
        },
        {
          priority: 'short-term',
          text: 'Publish a role-hierarchy matrix and use it as the single source for every role-granting endpoint. Audit each user-creation call.',
        },
        {
          priority: 'closure',
          text: 'Step 3 returns HTTP 403 for every broker-tier caller.',
        },
      ],
      roundNote:
        'Retested against build 2.3.1-rc4. The three test accounts created in v1.0 remain blocked.',
    },
    {
      code: 'F-008',
      title: 'Cross-entity read of the staff directory',
      shortTitle: 'Cross-entity read of the staff directory',
      severity: 'High',
      cvssScore: 7.7,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N',
      status: 'Retest Failed',
      owaspTop10: 'A01:2025 Broken Access Control',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'R2',
      description: [],
      steps: [],
      evidence: [],
      remediation: [],
    },
    {
      code: 'F-004',
      title: 'Sensitive identity fields returned by the profile API',
      shortTitle: 'Sensitive identity fields in the profile API',
      severity: 'Medium',
      cvssScore: 6.5,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N',
      status: 'Retest Failed',
      owaspTop10: 'A01:2025',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'R2',
      description: [],
      steps: [],
      evidence: [],
      remediation: [],
    },
    {
      code: 'F-014',
      title: 'No server-side password policy',
      shortTitle: 'No server-side password policy',
      severity: 'Medium',
      cvssScore: 4.3,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
      status: 'Potential', // reopened
      owaspTop10: 'A07:2025',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'R2',
      description: [],
      steps: [],
      evidence: [],
      remediation: [],
    },
  ],
  narrative: {
    executiveSummary:
      'Retest of the Motor Insurance Portal against build 2.3.1-rc4 of the UAT environment.',
    riskPostureText:
      'High — one unresolved high-severity cross-entity access control issue remains in R2.',
    conclusion:
      'Two findings were closed since R1; five still reproduce. One previously closed finding has reopened.',
  },
  methodology: {
    phases: [
      { name: 'Pre-engagement interactions', status: 'Complete' },
      { name: 'Intelligence gathering', status: 'Complete' },
      { name: 'Threat modelling', status: 'Complete' },
      { name: 'Vulnerability analysis', status: 'Complete' },
      { name: 'Exploitation', status: 'Complete' },
      { name: 'Post-exploitation', status: 'Complete' },
      { name: 'Reporting', status: 'In progress' },
    ],
    tools: [
      { name: 'Burp Suite Pro', use: 'Proxy, intruder, repeater' },
      { name: 'Nmap', use: 'Service discovery (scoped assets only)' },
      { name: 'ffuf', use: 'Content and parameter discovery' },
    ],
  },
  roadmap: {
    P0: { timeline: '7 days', items: [{ findingCode: 'F-008', actionText: 'Block cross-entity reads.' }] },
    P1: { timeline: '30 days', items: [{ findingCode: 'F-004', actionText: 'Strip sensitive fields from profile responses.' }] },
    P2: { timeline: '90 days', items: [{ findingCode: 'F-014', actionText: 'Enforce password policy on reset too.' }] },
  },
  // These fields are populated from the DB by ViewModelLoader; the seed uses
  // sampleDmvicMotorR2 only for the fields above, so empty stubs suffice here.
  scope: { assets: [], exclusions: [], constraints: [] },
  testAccounts: [],
  incidents: [],
  glossary: [],
  references: [],
  owaspCoverage: [],
  evidenceRegister: [],
  appendixD: {
    rounds: [
      {
        label: 'R2',
        isCurrent: true,
        testedBuild: '2.3.1-rc4',
        closed: 2,
        failed: 5,
        reopened: 1,
        newCount: 0,
        notRetested: 19,
        retested: 8,
      },
      {
        label: 'R1',
        testedBuild: '2.2.3',
        closed: 5,
        failed: 7,
        reopened: 0,
        newCount: 1,
        notRetested: 18,
        retested: 12,
      },
    ],
    statusByRound: [
      {
        code: 'F-017',
        title: 'Role ID mass assignment',
        statuses: [
          { roundLabel: 'v1.0', status: 'Confirmed' },
          { roundLabel: 'R1', status: 'Retest Failed' },
          { roundLabel: 'R2', status: 'Closed' },
        ],
      },
      {
        code: 'F-008',
        title: 'Cross-entity read of the staff directory',
        statuses: [
          { roundLabel: 'v1.0', status: 'Confirmed' },
          { roundLabel: 'R1', status: 'Retest Failed' },
          { roundLabel: 'R2', status: 'Retest Failed' },
        ],
      },
      {
        code: 'F-004',
        title: 'Sensitive identity fields in the profile API',
        statuses: [
          { roundLabel: 'v1.0', status: 'Confirmed' },
          { roundLabel: 'R1', status: 'Not retested' },
          { roundLabel: 'R2', status: 'Retest Failed' },
        ],
      },
      {
        code: 'F-014',
        title: 'No server-side password policy',
        statuses: [
          { roundLabel: 'v1.0', status: 'Confirmed' },
          { roundLabel: 'R1', status: 'Closed' },
          { roundLabel: 'R2', status: 'Confirmed' }, // reopened
        ],
      },
      {
        code: 'F-031',
        title: 'Negative allocation quantity accepted',
        statuses: [
          { roundLabel: 'v1.0', status: 'Confirmed' },
          { roundLabel: 'R1', status: 'Closed' },
          { roundLabel: 'R2', status: 'Closed' },
        ],
      },
      {
        code: 'F-026',
        title: 'Subscription key exposed to a third party',
        statuses: [
          { roundLabel: 'v1.0', status: 'Confirmed' },
          { roundLabel: 'R1', status: 'Retest Failed' },
          { roundLabel: 'R2', status: 'Closed' },
        ],
      },
      {
        code: 'F-032',
        title: 'Password reset link can be used twice',
        statuses: [
          { roundLabel: 'v1.0', status: 'Not yet found' },
          { roundLabel: 'R1', status: 'Confirmed' },
          { roundLabel: 'R2', status: 'Not retested' },
        ],
      },
      {
        code: 'F-009',
        title: 'Stale session accepted after logout',
        statuses: [
          { roundLabel: 'v1.0', status: 'Confirmed' },
          { roundLabel: 'R1', status: 'Closed' },
          { roundLabel: 'R2', status: 'Closed' },
        ],
      },
    ],
    roundNote: {
      roundLabel: 'R2',
      text: 'F-014 was closed in R1 and reproduces again on build 2.3.1-rc4: the password rule is enforced on change but not on reset.',
    },
  },
};
