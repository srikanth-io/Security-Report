import type { ReportViewModel } from '@vapt/shared';

/**
 * The DMVIC Motor R2 reference view model, used by the seed and the Phase 0
 * spike. Expanded in Phase 3 to carry 14 fully-populated findings (every
 * finding mentioned in the template summary, retest matrix or roadmap), full
 * narrative, roadmap and appendix-D rows, so a validated draft produces a
 * report the acceptance test can compare against VAPT-report-template.html.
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
    { label: 'v1.0', date: '2026-10-15', build: '2.1.0', summary: 'Initial test. 13 live findings' },
    { label: 'R1', date: '2026-11-18', build: '2.2.3', summary: '8 retested: 3 closed, 4 failed, 1 reopened. 1 new finding' },
    { label: 'R2', date: '2026-12-17', build: '2.3.1-rc4', summary: '10 retested: 2 closed, 7 failed, 1 reopened. This report', isCurrent: true },
  ],
  severityTotals: {
    Critical: 0, High: 1, Medium: 7, Low: 2, Informational: 0, closedSinceInitial: 4,
  },
  findings: [
    // -------- Critical (closed in R2, kept in appendix D only; not in live list) --------
    // F-017 is closed in R2 so it is NOT a live finding for the summary, but it has full data.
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
        { roundLabel: 'R1', date: '2026-11-18', status: 'Retest Failed', reason: 'Role check added on one route only' },
        { roundLabel: 'R2', date: '2026-12-17', status: 'Closed', reason: 'Tampered request returns 403', isCurrent: true },
      ],
      steps: [
        { n: 1, text: 'Sign in as a broker admin test account and confirm that the Add User form offers broker-tier roles only.', command: 'Login: https://uat.example.com/login · Users, then Add User' },
        { n: 2, text: 'Send a control request with a broker-tier role. The server returns HTTP 200.', command: 'POST /V1/users/create · Authorization: Bearer [token]\nBody: RoleID=BROKER_VIEWER' },
        { n: 3, text: 'Resend the same request with only the role changed to the super-admin value.', command: 'Body: RoleID=SUPER_ADMIN' },
      ],
      expectedResult: 'HTTP 403. No account is created.',
      actualResult: 'HTTP 403, as expected. In v1.0 and R1: HTTP 200.',
      evidence: [
        { caption: 'Super-admin account listed in the broker tenant', phase: 'before', roundLabel: 'v1.0' },
        { caption: 'Tampered request rejected with HTTP 403', phase: 'after', roundLabel: 'R2' },
      ],
      remediation: [
        { priority: 'immediate', text: "Derive the assignable roles from the caller's own role and entity, both taken from the token. Reject any other role with HTTP 403 before the record is inserted." },
        { priority: 'short-term', text: 'Publish a role-hierarchy matrix and use it as the single source for every role-granting endpoint. Audit each user-creation call.' },
        { priority: 'closure', text: 'Step 3 returns HTTP 403 for every broker-tier caller.' },
      ],
      roundNote: 'Retested against build 2.3.1-rc4. The three test accounts created in v1.0 remain blocked.',
    },

    // -------- High --------
    {
      code: 'F-008',
      title: 'Cross-entity read of the staff directory',
      shortTitle: 'Cross-entity staff directory read',
      severity: 'High',
      cvssScore: 7.7,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N',
      status: 'Retest Failed',
      owaspTop10: 'A01:2025 Broken Access Control',
      owaspApi: 'API1:2023 Broken Object Level Authorization',
      cweIds: ['CWE-639', 'CWE-284'],
      affectedAsset: 'Motor API · /V1/staff/list',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'R2',
      description: [
        'The staff directory endpoint returns every staff record across every entity when any authenticated caller supplies a differing EntityId query parameter. The server does not scope the result set to the caller’s entity.',
        'Both broker and insurer test accounts retrieved the full roster of each other’s staff including email, role and department.',
      ],
      businessImpact: [
        'Any authenticated user can harvest the full staff roster of every entity on the platform, feeding targeted phishing and account takeover attempts.',
        'Full names and emails constitute personal data; unrestricted cross-tenant read is a GDPR and Kenya Data Protection Act exposure.',
      ],
      statusHistory: [
        { roundLabel: 'v1.0', date: '2026-10-15', status: 'Confirmed' },
        { roundLabel: 'R1', date: '2026-11-18', status: 'Retest Failed', reason: 'Scope filter added to UI only' },
        { roundLabel: 'R2', date: '2026-12-17', status: 'Retest Failed', reason: 'Backend still ignores EntityId', isCurrent: true },
      ],
      steps: [
        { n: 1, text: 'Sign in as broker-tier test account and note the own EntityId.', command: 'Login: https://uat.example.com/login' },
        { n: 2, text: 'Call the staff directory with another EntityId.', command: 'GET /V1/staff/list?EntityId=INS-001 · Authorization: Bearer [token]' },
        { n: 3, text: 'Observe the response contains INS-001’s staff, not the caller’s.' },
      ],
      expectedResult: 'HTTP 403, or the caller’s own entity results only.',
      actualResult: 'HTTP 200 with cross-entity staff records.',
      evidence: [
        { caption: 'Broker account retrieves insurer staff list', phase: 'before', roundLabel: 'v1.0' },
      ],
      remediation: [
        { priority: 'immediate', text: 'Ignore any client-supplied EntityId on the staff list endpoint; derive it from the session token.' },
        { priority: 'short-term', text: 'Add an integration test that fails the build when a different EntityId returns a non-empty result for a non-admin caller.' },
      ],
      roundNote: 'Fix applied to the admin console only; the API response is unchanged.',
    },

    // -------- Medium --------
    {
      code: 'F-004',
      title: 'Sensitive identity fields returned by the profile API',
      shortTitle: 'Sensitive identity fields in profile API',
      severity: 'Medium',
      cvssScore: 6.5,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N',
      status: 'Retest Failed',
      owaspTop10: 'A01:2025 Broken Access Control',
      cweIds: ['CWE-213', 'CWE-200'],
      affectedAsset: 'Motor API · /V1/profile',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'R2',
      description: [
        'The profile endpoint returns the national ID number, date of birth and tax reference alongside the fields the UI needs. The client only renders name and email.',
      ],
      businessImpact: [
        'Any compromised session token leaks a complete identity profile, not just the data visible in the app.',
      ],
      statusHistory: [
        { roundLabel: 'v1.0', date: '2026-10-15', status: 'Confirmed' },
        { roundLabel: 'R2', date: '2026-12-17', status: 'Retest Failed', reason: 'Fields still returned in R2 response', isCurrent: true },
      ],
      steps: [
        { n: 1, text: 'Sign in and call the profile endpoint.', command: 'GET /V1/profile · Authorization: Bearer [token]' },
        { n: 2, text: 'Confirm the response includes nationalId, dateOfBirth, taxRef.' },
      ],
      expectedResult: 'Only name, email and avatar are returned.',
      actualResult: 'Full identity payload returned.',
      evidence: [
        { caption: 'Profile response in R2 still carries national ID and DOB', phase: 'after', roundLabel: 'R2' },
      ],
      remediation: [
        { priority: 'immediate', text: 'Strip nationalId, dateOfBirth and taxRef from the profile DTO.' },
        { priority: 'short-term', text: 'Introduce a view-model layer for every outbound record; put the field whitelist under code review.' },
      ],
    },
    {
      code: 'F-002',
      title: 'Read-only role reaches bulk issuance',
      shortTitle: 'Read-only role reaches bulk issuance',
      severity: 'Medium',
      cvssScore: 5.4,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:L/A:N',
      status: 'Confirmed',
      owaspTop10: 'A01:2025 Broken Access Control',
      cweIds: ['CWE-284'],
      affectedAsset: 'Motor API · /V1/certificates/bulk',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'v1.0',
      description: [
        'The bulk-issuance endpoint accepts requests from read-only roles. The UI hides the button, but there is no server-side authorisation check on the route.',
      ],
      businessImpact: [
        'A read-only agent can submit malformed bulk requests and, under race conditions, cause partial issuance of certificates.',
      ],
      steps: [
        { n: 1, text: 'Sign in as read-only agent.', command: 'Login: https://uat.example.com/login' },
        { n: 2, text: 'Submit a bulk-issuance request via the API directly.', command: 'POST /V1/certificates/bulk · {"count":5}' },
      ],
      expectedResult: 'HTTP 403.',
      actualResult: 'HTTP 202 Accepted.',
      evidence: [
        { caption: 'Read-only token successfully queues bulk issuance', phase: 'before', roundLabel: 'v1.0' },
      ],
      remediation: [
        { priority: 'immediate', text: 'Enforce the role claim on every write route in the certificates controller.' },
        { priority: 'short-term', text: 'Codify a route-to-role matrix and generate the guards from it.' },
      ],
    },
    {
      code: 'F-020',
      title: 'Portal host serves no security response headers',
      shortTitle: 'Portal missing security headers',
      severity: 'Medium',
      cvssScore: 5.4,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:L/I:L/A:N',
      status: 'Confirmed',
      owaspTop10: 'A02:2025 Cryptographic Failures',
      cweIds: ['CWE-693'],
      affectedAsset: 'Portal web host · https://uat.example.com',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'v1.0',
      description: [
        'The portal host returns no Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options, X-Frame-Options or Referrer-Policy header on any response.',
      ],
      businessImpact: [
        'The browser enforces none of the standard hardening headers, opening the portal to clickjacking, MIME-type sniffing and referrer leakage.',
      ],
      steps: [
        { n: 1, text: 'Request the portal landing page.', command: 'curl -I https://uat.example.com/' },
        { n: 2, text: 'Observe no security headers in the response.' },
      ],
      expectedResult: 'CSP, HSTS, XCTO and XFO are present.',
      actualResult: 'None of the five headers are set.',
      evidence: [
        { caption: 'Response headers from the portal landing page', phase: 'before', roundLabel: 'v1.0' },
      ],
      remediation: [
        { priority: 'short-term', text: 'Add a middleware that sets CSP, HSTS (max-age=31536000; includeSubDomains), XCTO nosniff, XFO DENY and a Referrer-Policy of no-referrer-when-downgrade.' },
      ],
    },
    {
      code: 'F-027',
      title: 'No rate limiting on authenticated APIs',
      shortTitle: 'No rate limiting on APIs',
      severity: 'Medium',
      cvssScore: 5.4,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:N/A:L',
      status: 'Retest Failed',
      owaspTop10: 'A06:2025 Vulnerable and Outdated Components',
      owaspApi: 'API4:2023 Unrestricted Resource Consumption',
      cweIds: ['CWE-770'],
      affectedAsset: 'Motor API · all authenticated endpoints',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'R2',
      description: [
        'No per-session or per-IP throttling is enforced on authenticated API endpoints. 10,000 sequential requests to a search endpoint complete without error in roughly 90 seconds.',
      ],
      businessImpact: [
        'A compromised account can scrape the full dataset or exhaust downstream services without triggering any protective control.',
      ],
      statusHistory: [
        { roundLabel: 'v1.0', date: '2026-10-15', status: 'Confirmed' },
        { roundLabel: 'R2', date: '2026-12-17', status: 'Retest Failed', isCurrent: true },
      ],
      steps: [
        { n: 1, text: 'Replay a successful search 10,000 times in a tight loop.', command: 'for i in $(seq 1 10000); do curl -s https://api.uat.example.com/V1/search?q=x -H "Authorization: Bearer $T" > /dev/null; done' },
        { n: 2, text: 'Confirm every request returns HTTP 200.' },
      ],
      remediation: [
        { priority: 'short-term', text: 'Add a token-bucket rate limit (e.g. 60 req/min per session) at the API gateway.' },
        { priority: 'long-term', text: 'Export usage metrics by principal so abuse patterns are visible on the ops dashboard.' },
      ],
      evidence: [
        { caption: '10,000-request flood completes with 200 OK throughout', phase: 'before', roundLabel: 'v1.0' },
      ],
    },
    {
      code: 'F-032',
      title: 'Password reset link can be used twice',
      shortTitle: 'Password reset link reusable',
      severity: 'Medium',
      cvssScore: 5.3,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:L/I:L/A:N',
      status: 'Confirmed',
      owaspTop10: 'A07:2025 Identification and Authentication Failures',
      cweIds: ['CWE-640', 'CWE-287'],
      affectedAsset: 'Motor API · /V1/password/reset',
      firstSeenRoundLabel: 'R1',
      lastTestedRoundLabel: 'R1',
      description: [
        'The password reset token is not invalidated after the first successful password change. A second POST with the same token succeeds within the 30-minute window.',
      ],
      businessImpact: [
        'If a reset link is leaked after use (email forwarded, URL in browser history) the account can be hijacked within half an hour of the legitimate reset.',
      ],
      statusHistory: [
        { roundLabel: 'R1', date: '2026-11-18', status: 'Confirmed', reason: 'Discovered during regression', isCurrent: true },
      ],
      steps: [
        { n: 1, text: 'Request a password reset for a test account.' },
        { n: 2, text: 'Capture the reset link and complete the reset.' },
        { n: 3, text: 'Replay the same POST with a different password.' },
      ],
      expectedResult: 'HTTP 400 token_used.',
      actualResult: 'HTTP 200 and the password changes again.',
      evidence: [
        { caption: 'Reset token redeemed twice in a row', phase: 'before', roundLabel: 'R1' },
      ],
      remediation: [
        { priority: 'immediate', text: 'Mark the token as consumed on first successful use; reject subsequent attempts.' },
        { priority: 'short-term', text: 'Record the IP and user-agent of each reset consumption in the security log.' },
      ],
    },
    {
      code: 'F-011',
      title: 'Email enumeration on password reset',
      shortTitle: 'Email enumeration on reset',
      severity: 'Medium',
      cvssScore: 5.3,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
      status: 'Retest Failed',
      owaspTop10: 'A07:2025 Identification and Authentication Failures',
      cweIds: ['CWE-204'],
      affectedAsset: 'Portal · /password/reset',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'R2',
      description: [
        'The password reset form returns a different message for registered and unknown email addresses. The response text and timing both leak account presence.',
      ],
      businessImpact: [
        'An attacker can enumerate every registered user by submitting candidate emails and reading the response.',
      ],
      statusHistory: [
        { roundLabel: 'v1.0', date: '2026-10-15', status: 'Confirmed' },
        { roundLabel: 'R2', date: '2026-12-17', status: 'Retest Failed', isCurrent: true },
      ],
      steps: [
        { n: 1, text: 'Submit the reset form with a known-registered email.' },
        { n: 2, text: 'Submit the same form with a random email.' },
        { n: 3, text: 'Observe the differing messages.' },
      ],
      expectedResult: 'Identical response text and timing for every submission.',
      actualResult: 'Known emails return "Reset link sent", unknown ones return "Email not found".',
      evidence: [
        { caption: 'Side-by-side responses for known and unknown emails', phase: 'before', roundLabel: 'v1.0' },
      ],
      remediation: [
        { priority: 'immediate', text: 'Return the same response for every submission and introduce a small random delay in the handler.' },
      ],
    },
    {
      code: 'F-014',
      title: 'No server-side password policy',
      shortTitle: 'No server-side password policy',
      severity: 'Medium',
      cvssScore: 4.3,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
      status: 'Confirmed',
      owaspTop10: 'A07:2025 Identification and Authentication Failures',
      cweIds: ['CWE-521'],
      affectedAsset: 'Motor API · /V1/password/set',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'R2',
      description: [
        'The password set endpoint accepts a four-character password with no complexity requirement. The portal enforces a visual check in the browser only.',
      ],
      businessImpact: [
        'Accounts can be left with short and guessable passwords that defeat the lockout threshold within seconds.',
      ],
      statusHistory: [
        { roundLabel: 'v1.0', date: '2026-10-15', status: 'Confirmed' },
        { roundLabel: 'R1', date: '2026-11-18', status: 'Closed', reason: 'Policy added to the change flow' },
        { roundLabel: 'R2', date: '2026-12-17', status: 'Confirmed', reason: 'Policy is missing on the reset flow; reopened', isCurrent: true },
      ],
      steps: [
        { n: 1, text: 'Use the reset flow to set a four-character password.', command: 'POST /V1/password/reset · {"token":"...","newPassword":"abcd"}' },
        { n: 2, text: 'Observe HTTP 200.' },
      ],
      expectedResult: 'HTTP 400 weak_password.',
      actualResult: 'HTTP 200 and the account accepts "abcd".',
      evidence: [
        { caption: 'Reset flow accepts "abcd" in R2', phase: 'after', roundLabel: 'R2' },
      ],
      remediation: [
        { priority: 'immediate', text: 'Enforce the same password policy on the reset endpoint as on the change endpoint: minimum 12 characters and NIST 800-63B rules.' },
        { priority: 'short-term', text: 'Move the policy into a shared validator used by every route that sets a password.' },
      ],
      roundNote: 'F-014 was closed in R1 and reproduces again on build 2.3.1-rc4: the password rule is enforced on change but not on reset.',
    },

    // -------- Low --------
    {
      code: 'F-007',
      title: 'Core API sends no security response headers',
      shortTitle: 'Core API missing security headers',
      severity: 'Low',
      cvssScore: 3.7,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N',
      status: 'Confirmed',
      owaspTop10: 'A02:2025 Cryptographic Failures',
      cweIds: ['CWE-693'],
      affectedAsset: 'Motor API · all JSON endpoints',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'v1.0',
      description: [
        'The core API host returns neither Strict-Transport-Security nor X-Content-Type-Options on any response.',
      ],
      businessImpact: [
        'Browsers that reach the API directly fall back to HTTP on the first visit, exposing bearer tokens to any attacker on the path.',
      ],
      steps: [
        { n: 1, text: 'Request any endpoint.', command: 'curl -I https://api.uat.example.com/V1/ping' },
        { n: 2, text: 'Observe no HSTS or XCTO header.' },
      ],
      evidence: [
        { caption: 'Core API response headers', phase: 'before', roundLabel: 'v1.0' },
      ],
      remediation: [
        { priority: 'short-term', text: 'Apply the same header middleware used on the portal to the API host.' },
      ],
    },
    {
      code: 'F-029',
      title: 'Weak TLS cipher suites enabled',
      shortTitle: 'Weak TLS cipher suites',
      severity: 'Low',
      cvssScore: 3.7,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N',
      status: 'Confirmed',
      owaspTop10: 'A04:2025 Insecure Design',
      cweIds: ['CWE-326'],
      affectedAsset: 'Portal web host · TLS endpoint',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'v1.0',
      description: [
        'The TLS listener accepts TLS 1.0 and TLS 1.1 handshakes and advertises several CBC cipher suites that are obsolete under RFC 9325.',
      ],
      businessImpact: [
        'Legacy protocols and CBC suites are broken under BEAST and POODLE and allow downgrade attacks that expose session traffic.',
      ],
      steps: [
        { n: 1, text: 'Probe the TLS listener.', command: 'sslyze --tlsv1 --tlsv1_1 uat.example.com' },
        { n: 2, text: 'Observe successful handshakes on TLS 1.0 and TLS 1.1.' },
      ],
      evidence: [
        { caption: 'sslyze summary showing legacy protocols', phase: 'before', roundLabel: 'v1.0' },
      ],
      remediation: [
        { priority: 'short-term', text: 'Disable TLS 1.0, TLS 1.1 and every non-AEAD cipher suite at the load balancer. Require TLS 1.2+.' },
      ],
    },

    // -------- Closed (kept in appendix D only) --------
    {
      code: 'F-031',
      title: 'Negative allocation quantity accepted',
      shortTitle: 'Negative allocation quantity',
      severity: 'Medium',
      cvssScore: 5.3,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:L/A:N',
      status: 'Closed',
      owaspTop10: 'A04:2025 Insecure Design',
      cweIds: ['CWE-20'],
      affectedAsset: 'Motor API · /V1/allocations',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'R2',
      description: ['The allocation endpoint accepted negative integers, which credited balances to the caller.'],
      statusHistory: [
        { roundLabel: 'v1.0', date: '2026-10-15', status: 'Confirmed' },
        { roundLabel: 'R1', date: '2026-11-18', status: 'Closed', reason: 'Validator rejects quantities below 1' },
        { roundLabel: 'R2', date: '2026-12-17', status: 'Closed', reason: 'Fix still in place', isCurrent: true },
      ],
      steps: [{ n: 1, text: 'Submit an allocation with quantity -5.', command: 'POST /V1/allocations · {"quantity":-5}' }],
      expectedResult: 'HTTP 400.',
      actualResult: 'HTTP 400, as of R1.',
      evidence: [{ caption: 'R2 response rejects negative quantity', phase: 'after', roundLabel: 'R2' }],
      remediation: [{ priority: 'closure', text: 'Negative quantities return HTTP 400 on every allocation route.' }],
    },
    {
      code: 'F-026',
      title: 'Subscription key exposed to a third party',
      shortTitle: 'Subscription key exposed to CDN',
      severity: 'Medium',
      cvssScore: 5.8,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:L/I:N/A:N',
      status: 'Closed',
      owaspTop10: 'A02:2025 Cryptographic Failures',
      cweIds: ['CWE-200'],
      affectedAsset: 'Portal web host · third-party widget',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'R2',
      description: ['A subscription key was passed to a third-party widget in the page URL, logged in the CDN access log.'],
      statusHistory: [
        { roundLabel: 'v1.0', date: '2026-10-15', status: 'Confirmed' },
        { roundLabel: 'R1', date: '2026-11-18', status: 'Retest Failed' },
        { roundLabel: 'R2', date: '2026-12-17', status: 'Closed', reason: 'Widget removed', isCurrent: true },
      ],
      steps: [{ n: 1, text: 'Open the portal in a browser with devtools; observe third-party request on page load.' }],
      evidence: [{ caption: 'Widget removed in R2 build', phase: 'after', roundLabel: 'R2' }],
      remediation: [{ priority: 'closure', text: 'Widget is no longer loaded; subscription key is only used server-side.' }],
    },
    {
      code: 'F-009',
      title: 'Stale session accepted after logout',
      shortTitle: 'Stale session after logout',
      severity: 'Medium',
      cvssScore: 5.4,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:L/A:N',
      status: 'Closed',
      owaspTop10: 'A07:2025 Identification and Authentication Failures',
      cweIds: ['CWE-613'],
      affectedAsset: 'Portal · /V1/session',
      firstSeenRoundLabel: 'v1.0',
      lastTestedRoundLabel: 'R2',
      description: ['The session token remained valid for several minutes after the user clicked logout.'],
      statusHistory: [
        { roundLabel: 'v1.0', date: '2026-10-15', status: 'Confirmed' },
        { roundLabel: 'R1', date: '2026-11-18', status: 'Closed', reason: 'Token blacklist on logout' },
        { roundLabel: 'R2', date: '2026-12-17', status: 'Closed', reason: 'Blacklist still active', isCurrent: true },
      ],
      steps: [{ n: 1, text: 'Sign in, logout, then replay a saved token.', command: 'DELETE /V1/session · then GET /V1/profile with the same token' }],
      expectedResult: 'HTTP 401 on the replayed token.',
      actualResult: 'HTTP 401 since R1.',
      evidence: [{ caption: 'Replay rejected with 401 after logout', phase: 'after', roundLabel: 'R2' }],
      remediation: [{ priority: 'closure', text: 'Replayed token returns 401 within 200 ms of logout.' }],
    },
  ],

  narrative: {
    executiveSummary:
      'SwiftAnt Security conducted a grey-box VAPT against the UAT environment of the DMVIC Motor Insurance Portal between 10 and 21 November 2026. The initial test (v1.0) surfaced thirteen live findings, headlined by a critical role-ID mass-assignment path (F-017) that let a broker administrator mint a platform super-admin account. A first retest (R1) confirmed five fixes, left seven unresolved and uncovered one new issue during regression. This second retest (R2) checks the ten findings still carried from R1 against build 2.3.1-rc4: two are closed, seven still reproduce, and one previously-closed finding (F-014) has reopened. One high-severity cross-entity access-control issue remains open.',
    riskPostureText:
      'High. The critical mass-assignment path (F-017) is now closed, but the staff-directory cross-entity read (F-008) still returns full rosters across tenants and is the dominant residual risk. Several medium findings cluster around unenforced server-side policy on authentication, rate limiting and profile data exposure.',
    conclusion:
      'The platform has materially improved since v1.0: the critical privilege-escalation path is closed and four of the thirteen initial findings are resolved. The remaining items are concentrated in two root causes - missing server-side authorisation on list-style endpoints and an incomplete password-policy surface - that should be addressed as a single workstream before the production go-live.',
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
      { name: 'sslyze', use: 'TLS configuration review' },
      { name: 'nuclei', use: 'Templated low-impact checks' },
    ],
  },

  roadmap: {
    P0: {
      timeline: '7 days',
      items: [
        { findingCode: 'F-008', actionText: 'Block cross-entity reads of the staff directory.' },
      ],
    },
    P1: {
      timeline: '30 days',
      items: [
        { findingCode: 'F-004', actionText: 'Strip sensitive identity fields from the profile response.' },
        { findingCode: 'F-002', actionText: 'Enforce role claims on every certificates write route.' },
        { findingCode: 'F-020', actionText: 'Add CSP, HSTS, XCTO, XFO and a Referrer-Policy on the portal host.' },
        { findingCode: 'F-027', actionText: 'Introduce per-session rate limits at the API gateway.' },
        { findingCode: 'F-032', actionText: 'Invalidate password-reset tokens on first use.' },
        { findingCode: 'F-011', actionText: 'Return identical response text and timing for every reset submission.' },
        { findingCode: 'F-014', actionText: 'Apply the password policy on the reset flow as well as the change flow.' },
      ],
    },
    P2: {
      timeline: '90 days',
      items: [
        { findingCode: 'F-007', actionText: 'Apply the portal security-header middleware to the API host.' },
        { findingCode: 'F-029', actionText: 'Disable TLS 1.0 / 1.1 and legacy CBC cipher suites.' },
      ],
    },
  },

  // Filled by ViewModelLoader at render time; the seed keeps them empty here.
  scope: { assets: [], exclusions: [], constraints: [] },
  testAccounts: [],
  incidents: [],
  glossary: [],
  references: [],
  owaspCoverage: [],
  evidenceRegister: [],

  appendixD: {
    rounds: [
      { label: 'R2', isCurrent: true, testedBuild: '2.3.1-rc4', closed: 2, failed: 7, reopened: 1, newCount: 0, notRetested: 2, retested: 10 },
      { label: 'R1', testedBuild: '2.2.3', closed: 3, failed: 4, reopened: 1, newCount: 1, notRetested: 4, retested: 8 },
    ],
    statusByRound: [
      { code: 'F-017', title: 'Role ID mass assignment', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Retest Failed' },
        { roundLabel: 'R2', status: 'Closed' },
      ]},
      { code: 'F-008', title: 'Cross-entity read of the staff directory', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Retest Failed' },
        { roundLabel: 'R2', status: 'Retest Failed' },
      ]},
      { code: 'F-004', title: 'Sensitive identity fields in the profile API', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Not retested' },
        { roundLabel: 'R2', status: 'Retest Failed' },
      ]},
      { code: 'F-002', title: 'Read-only role reaches bulk issuance', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Not retested' },
        { roundLabel: 'R2', status: 'Confirmed' },
      ]},
      { code: 'F-020', title: 'Portal host serves no security response headers', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Not retested' },
        { roundLabel: 'R2', status: 'Confirmed' },
      ]},
      { code: 'F-027', title: 'No rate limiting on authenticated APIs', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Retest Failed' },
        { roundLabel: 'R2', status: 'Retest Failed' },
      ]},
      { code: 'F-011', title: 'Email enumeration on password reset', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Not retested' },
        { roundLabel: 'R2', status: 'Retest Failed' },
      ]},
      { code: 'F-014', title: 'No server-side password policy', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Closed' },
        { roundLabel: 'R2', status: 'Confirmed' },
      ]},
      { code: 'F-007', title: 'Core API sends no security response headers', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Not retested' },
        { roundLabel: 'R2', status: 'Confirmed' },
      ]},
      { code: 'F-029', title: 'Weak TLS cipher suites enabled', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Not retested' },
        { roundLabel: 'R2', status: 'Confirmed' },
      ]},
      { code: 'F-031', title: 'Negative allocation quantity accepted', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Closed' },
        { roundLabel: 'R2', status: 'Closed' },
      ]},
      { code: 'F-026', title: 'Subscription key exposed to a third party', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Retest Failed' },
        { roundLabel: 'R2', status: 'Closed' },
      ]},
      { code: 'F-032', title: 'Password reset link can be used twice', statuses: [
        { roundLabel: 'v1.0', status: 'Not yet found' },
        { roundLabel: 'R1', status: 'Confirmed' },
        { roundLabel: 'R2', status: 'Not retested' },
      ]},
      { code: 'F-009', title: 'Stale session accepted after logout', statuses: [
        { roundLabel: 'v1.0', status: 'Confirmed' },
        { roundLabel: 'R1', status: 'Closed' },
        { roundLabel: 'R2', status: 'Closed' },
      ]},
    ],
    roundNote: {
      roundLabel: 'R2',
      text: 'F-014 was closed in R1 and reproduces again on build 2.3.1-rc4: the password rule is enforced on change but not on reset.',
    },
  },
};
