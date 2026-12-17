/**
 * Idempotent seed for Phase 1.
 * Loads the DMVIC Motor R2 sample view model into SQLite so the renderer can
 * build the ReportViewModel from the database instead of from a hardcoded
 * TypeScript literal.
 *
 *   pnpm --filter @vapt/api db:seed
 *
 * Re-runs delete the DMVIC client (cascade deletes everything under it) and
 * recreate it. No other engagements are touched.
 */
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { sampleDmvicMotorR2 } from '../src/modules/report/sample-data';

const prisma = new PrismaClient();

/** Smallest valid PNG — 1x1 transparent. Used as a stand-in for every seeded
 *  evidence file so the validator's disk check passes and the renderer has a
 *  real image to point at. Not representative of real screenshots.           */
const PLACEHOLDER_PNG = Buffer.from(
  '89504E470D0A1A0A0000000D49484452000000010000000108060000001F15C489' +
    '0000000D49444154789C6200010000050001' +
    '0D0A2DB40000000049454E44AE426082',
  'hex',
);

const EVIDENCE_DIR = path.resolve(
  __dirname, '..', '..', '..', 'data', 'evidence',
);

/** Writes PLACEHOLDER_PNG to data/evidence/<random>.png and returns
 *  { filePath, sha256 } ready for an Evidence row. */
async function writePlaceholderEvidence() {
  await fs.mkdir(EVIDENCE_DIR, { recursive: true });
  const name = `${randomBytes(16).toString('hex')}.png`;
  const abs = path.join(EVIDENCE_DIR, name);
  await fs.writeFile(abs, PLACEHOLDER_PNG, { mode: 0o600 });
  const sha256 = createHash('sha256').update(PLACEHOLDER_PNG).digest('hex');
  return { filePath: name, sha256 };
}

async function main() {
  const vm = sampleDmvicMotorR2;

  // Wipe previous DMVIC data so re-running the seed is clean.
  const existing = await prisma.client.findUnique({
    where: { shortCode: 'DMVIC' },
    include: { engagements: true },
  });
  if (existing) {
    for (const e of existing.engagements) {
      // engagement-owned rows cascade; rounds and findings are kept out of
      // cascade (they reference back) so clear them in the right order.
      await prisma.findingLink.deleteMany({
        where: { fromFinding: { engagementId: e.id } },
      });
      await prisma.finding.deleteMany({ where: { engagementId: e.id } });
      await prisma.round.deleteMany({ where: { engagementId: e.id } });
      await prisma.engagement.delete({ where: { id: e.id } });
    }
    await prisma.client.delete({ where: { id: existing.id } });
    console.log('[seed] removed existing DMVIC client');
  }

  // ---- client + engagement
  const client = await prisma.client.create({
    data: { name: vm.engagement.clientName, shortCode: 'DMVIC' },
  });

  const engagement = await prisma.engagement.create({
    data: {
      clientId: client.id,
      title: vm.engagement.title,
      clientReference: vm.engagement.clientReference,
      preparedBy: vm.engagement.preparedBy,
      targetName: vm.engagement.targetName,
      environment: vm.engagement.environment,
      approach: vm.engagement.approach,
      frameworks: JSON.stringify(vm.engagement.frameworks),
      classification: vm.classification,
      windowStart: new Date(vm.engagement.windowStart),
      windowEnd: new Date(vm.engagement.windowEnd),
      testCasesExecuted: vm.engagement.testCasesExecuted,
      nextFindingSeq: 33,
      phases: {
        create: vm.methodology.phases.map((p, i) => ({
          order: i,
          name: p.name,
          status: p.status,
        })),
      },
      tools: {
        create: vm.methodology.tools.map((t, i) => ({
          order: i,
          name: t.name,
          use: t.use,
        })),
      },
      scopeAssets: {
        create: [
          {
            order: 0,
            name: 'Motor Insurance Portal web UI',
            url: 'https://uat.example.com',
            stackNotes: 'React + .NET 8 behind Azure Front Door',
          },
          {
            order: 1,
            name: 'Motor API',
            url: 'https://api.uat.example.com',
            stackNotes: '.NET 8 Web API, Azure SQL back end',
          },
          {
            order: 2,
            name: 'Admin portal',
            url: 'https://admin.uat.example.com',
            stackNotes: 'Shared backend with the portal, restricted by role',
          },
        ],
      },
      scopeNotes: {
        create: [
          {
            kind: 'exclusion',
            text: 'Production tenants are not in scope. The UAT tenant is the only environment under test.',
          },
          {
            kind: 'exclusion',
            text: 'Denial-of-service testing and load testing are explicitly excluded.',
          },
          {
            kind: 'constraint',
            text: 'All destructive and CRUD tests were run against the three tester-controlled test accounts only.',
          },
          {
            kind: 'constraint',
            text: 'Tests were scheduled between 09:00 and 18:00 EAT to match the UAT support window.',
          },
        ],
      },
      testAccounts: {
        create: [
          {
            role: 'Insurer admin',
            tenant: 'INS-DEMO',
            maskedIdentifier: 'ins-admin-***@swiftant.test',
            notes: 'Primary tester account for the insurer tenant.',
          },
          {
            role: 'Broker admin',
            tenant: 'BRK-DEMO',
            maskedIdentifier: 'brk-admin-***@swiftant.test',
            notes: 'Used for cross-tenant and role-escalation testing.',
          },
          {
            role: 'Read-only agent',
            tenant: 'BRK-DEMO',
            maskedIdentifier: 'agent-ro-***@swiftant.test',
            notes: 'Used to confirm scope of read-only role.',
          },
        ],
      },
      incidents: {
        create: [
          {
            date: new Date('2026-11-13'),
            description:
              'Portal served HTTP 503 for roughly nine minutes during a scheduled background job that overlapped with the test window. Testing was paused; the client confirmed the cause and no retests were lost.',
            cleanupStatus: 'No action required',
          },
          {
            date: new Date('2026-11-17'),
            description:
              'Two notification emails were sent to real broker users as a side effect of the password-reset flow being exercised. Flow was adjusted to use the test-account domain only for the rest of the engagement.',
            cleanupStatus: 'Users notified; no further action',
          },
        ],
      },
    },
  });
  console.log(`[seed] created engagement ${engagement.id} (${vm.engagement.title})`);

  // ---- rounds (v1.0, R1, R2) ordered oldest first so firstSeenRound references resolve
  const roundRecords: Record<string, { id: string; label: string }> = {};
  for (let i = 0; i < vm.versionHistory.length; i++) {
    const h = vm.versionHistory[i];
    const isCurrent = h.label === vm.round.label;
    const r = await prisma.round.create({
      data: {
        engagementId: engagement.id,
        seq: i + 1,
        label: h.label,
        kind: i === 0 ? 'initial' : 'retest',
        testedAppVersion: h.build,
        reportDate: new Date(h.date),
        status: isCurrent ? 'draft' : 'issued',
        issuedAt: isCurrent ? null : new Date(h.date),
        notes: isCurrent ? vm.round.note : h.summary,
      },
    });
    roundRecords[h.label] = { id: r.id, label: r.label };
  }

  const currentRound = roundRecords[vm.round.label];
  if (!currentRound) throw new Error(`current round ${vm.round.label} not created`);

  // ---- narrative + roadmap on the current (draft) round
  await prisma.roundNarrative.create({
    data: {
      roundId: currentRound.id,
      executiveSummary: vm.narrative.executiveSummary,
      riskRating: 'High',
      riskPostureText: vm.narrative.riskPostureText,
      rootCauses:
        'Two root causes underlie more than half of the open findings. First, the API treats client-supplied entity and role identifiers as authoritative on several list- and write-style endpoints, so a legitimate caller can rebind the scope of a request after it reaches the server. Second, the password-policy surface is enforced in the password-change flow and in the browser, but not in the server-side reset flow, leaving a seam that the reopened F-014 exploits.',
      businessConsequences:
        'If the open findings are not addressed before production go-live, the portal exposes DMVIC to cross-tenant disclosure of staff rosters and identity data, to account-takeover via reusable reset links, and to unbounded data scraping from compromised sessions. Each of these items is independently reportable under the Kenya Data Protection Act and triggers an insurer-partner notification under the DMVIC contract.',
      strategicRecommendations:
        'Consolidate the server-side authorisation surface behind a route-to-role matrix that is the single source of truth for every write endpoint. Move the password policy into a shared validator used by every endpoint that sets a password. Add a per-session throttle at the API gateway. Finally, make the integration-test suite fail the build when any list endpoint returns records belonging to a different EntityId for a non-admin caller.',
      conclusion: vm.narrative.conclusion,
    },
  });

  // Roadmap is created AFTER findings below (it references finding ids).

  // ---- findings. Build the union of codes from the current findings list and
  // from Appendix D so every finding referenced anywhere exists.
  const findingBuckets = new Map<string, {
    code: string;
    title: string;
    shortTitle?: string;
    severity: string;
    cvssVector: string;
    cvssScore: number;
    owaspTop10?: string;
    owaspApi?: string;
    cweIds?: string[];
    affectedAsset?: string;
    firstSeenRoundLabel: string;
  }>();

  for (const f of vm.findings) {
    findingBuckets.set(f.code, {
      code: f.code,
      title: f.title,
      shortTitle: f.shortTitle,
      severity: f.severity,
      cvssVector: f.cvssVector,
      cvssScore: f.cvssScore,
      owaspTop10: f.owaspTop10,
      owaspApi: f.owaspApi,
      cweIds: f.cweIds,
      affectedAsset: f.affectedAsset,
      firstSeenRoundLabel: f.firstSeenRoundLabel,
    });
  }
  for (const row of vm.appendixD.statusByRound) {
    if (findingBuckets.has(row.code)) continue;
    const firstRealRound = row.statuses.find((s) => s.status !== 'Not yet found');
    findingBuckets.set(row.code, {
      code: row.code,
      title: row.title,
      severity: 'Medium',
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
      cvssScore: 5.0,
      firstSeenRoundLabel: firstRealRound?.roundLabel ?? 'v1.0',
    });
  }

  for (const [, data] of findingBuckets) {
    const firstSeen = roundRecords[data.firstSeenRoundLabel];
    if (!firstSeen) {
      throw new Error(`firstSeen round ${data.firstSeenRoundLabel} not created`);
    }
    await prisma.finding.create({
      data: {
        engagementId: engagement.id,
        code: data.code,
        title: data.title,
        shortTitle: data.shortTitle,
        owaspTop10: data.owaspTop10,
        owaspApi: data.owaspApi,
        cweIds: data.cweIds ? JSON.stringify(data.cweIds) : null,
        affectedAsset: data.affectedAsset,
        firstSeenRoundId: firstSeen.id,
      },
    });
  }

  // ---- snapshots. Walk the AppendixD matrix so every (finding, round)
  // combination gets a snapshot with the right status.
  for (const row of vm.appendixD.statusByRound) {
    const current = vm.findings.find((f) => f.code === row.code);
    const finding = await prisma.finding.findUniqueOrThrow({
      where: { engagementId_code: { engagementId: engagement.id, code: row.code } },
    });
    for (const cell of row.statuses) {
      if (cell.status === 'Not yet found' || cell.status === 'Not retested') continue;
      const round = roundRecords[cell.roundLabel];
      if (!round) continue;
      const isCurrent = cell.roundLabel === vm.round.label;
      const vector = current?.cvssVector ?? 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N';
      const score = current?.cvssScore ?? 5.0;
      const severity = current?.severity ?? 'Medium';
      await prisma.findingSnapshot.create({
        data: {
          findingId: finding.id,
          roundId: round.id,
          status: cell.status,
          severity,
          cvssVector: vector,
          cvssScore: score,
          description: isCurrent
            ? JSON.stringify(current?.description ?? [])
            : JSON.stringify([]),
          impact: isCurrent
            ? JSON.stringify(current?.businessImpact ?? [])
            : null,
          expectedResult: isCurrent ? current?.expectedResult : null,
          actualResult: isCurrent ? current?.actualResult : null,
          roundNote: isCurrent ? current?.roundNote : null,
          steps: isCurrent && current
            ? {
                create: current.steps.map((s) => ({
                  order: s.n,
                  text: s.text,
                  command: s.command,
                })),
              }
            : undefined,
          remediation: isCurrent && current
            ? {
                create: current.remediation.map((r, i) => ({
                  order: i,
                  priority: r.priority,
                  text: r.text,
                })),
              }
            : undefined,
          },
      });

      if (isCurrent && current && current.evidence.length) {
        for (let i = 0; i < current.evidence.length; i++) {
          const e = current.evidence[i];
          const { filePath, sha256 } = await writePlaceholderEvidence();
          await prisma.evidence.create({
            data: {
              snapshot: { connect: { findingId_roundId: { findingId: finding.id, roundId: round.id } } },
              order: i,
              filePath,
              caption: e.caption,
              phase: e.phase,
              sha256,
              capturedAt: new Date(vm.round.reportDate),
            },
          });
        }
      }
    }
  }

  // ---- roadmap on the current round, now that finding rows exist.
  // The API uses CUIDs as findingIds; the sample uses codes for readability.
  for (const [prio, bucket] of [
    ['P0', vm.roadmap.P0],
    ['P1', vm.roadmap.P1],
    ['P2', vm.roadmap.P2],
  ] as const) {
    await prisma.roadmapBucket.create({
      data: {
        roundId: currentRound.id,
        priority: prio,
        timeline: bucket.timeline,
        items: {
          create: await Promise.all(
            bucket.items.map(async (it, i) => {
              const f = await prisma.finding.findUnique({
                where: { engagementId_code: { engagementId: engagement.id, code: it.findingCode } },
              });
              return {
                findingIds: JSON.stringify(f ? [f.id] : []),
                actionText: it.actionText,
                order: i,
              };
            }),
          ),
        },
      },
    });
  }

  // ---- fixed text
  await prisma.glossaryTerm.deleteMany({});
  for (const [term, definition] of [
    [
      'CVSS v3.1',
      'Common Vulnerability Scoring System v3.1, used to compute severity scores from a vector string.',
    ],
    [
      'VAPT',
      'Vulnerability Assessment and Penetration Testing. An engagement that both assesses and attempts to exploit defects.',
    ],
    [
      'PTES',
      'Penetration Testing Execution Standard. Used to organise test phases from pre-engagement through to reporting.',
    ],
    [
      'OWASP Top 10',
      'A list of the most critical web application security risks, updated periodically by OWASP. The 2025 edition is used in this engagement.',
    ],
    [
      'CWE',
      'Common Weakness Enumeration. A classification of software and hardware weakness types.',
    ],
    [
      'Retest',
      'A later round in an engagement that re-runs a finding’s proof of concept to confirm whether the fix holds.',
    ],
    [
      'Reopened',
      'A finding that was Closed in an earlier round and now reproduces again.',
    ],
  ] as const) {
    await prisma.glossaryTerm.create({ data: { term, definition } });
  }

  await prisma.reference.deleteMany({});
  for (const r of [
    { label: 'OWASP Top 10:2025', url: 'https://owasp.org/Top10/' },
    { label: 'OWASP API Security Top 10:2023', url: 'https://owasp.org/API-Security/' },
    { label: 'CVSS v3.1 specification', url: 'https://www.first.org/cvss/v3.1/specification-document' },
    { label: 'PTES technical guidelines', url: 'http://www.pentest-standard.org/' },
    { label: 'CWE list', url: 'https://cwe.mitre.org/' },
  ]) {
    await prisma.reference.create({ data: r });
  }

  console.log(
    `[seed] done. rounds: ${Object.keys(roundRecords).join(', ')}; findings: ${findingBuckets.size}`,
  );
}

main()
  .catch((e) => {
    console.error('[seed] failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
