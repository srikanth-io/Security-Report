/**
 * Proves that one company cannot see or change another company's data.
 *
 * Needs an empty throwaway database with the migrations applied:
 *   DATABASE_URL=postgresql://… pnpm --filter @security-report/api test:isolation
 * It refuses to run on a database that already has accounts.
 */
import './no-supabase';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import { createApp } from '../src/create-app';
import { COMPANY_TABLES } from '../src/prisma/company-tables';
import { runAsCompany } from '../src/prisma/company-context';
import { PrismaService, SystemPrisma } from '../src/prisma/prisma.service';
import { OrganizationsService } from '../src/modules/organizations/organizations.service';

const SECRET = 'ALPHA-ONLY';
// A fresh password per run (meets the password rules), so none is kept in the repo.
const PASSWORD = `Iso-${randomBytes(9).toString('base64url')}-7a`;

let app: INestApplication;
let base: string;
let system: SystemPrisma;
let db: PrismaService;
let alpha: string;
let beta: string;
const cookies: Record<string, string> = {};
const ids: Record<string, string> = {};

const as = <T>(organizationId: string, fn: () => Promise<T>) => runAsCompany({ organizationId, isHost: false }, fn);
const model = (table: string) => (db as any)[table[0]!.toLowerCase() + table.slice(1)];

async function call(who: string, method: string, url: string, body?: unknown) {
  const res = await fetch(base + url, {
    method,
    headers: { cookie: cookies[who] ?? '', ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const cookie = res.headers.getSetCookie()[0]?.split(';')[0];
  if (cookie && !cookies[who]) cookies[who] = cookie;
  const text = await res.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    /* a file */
  }
  return { status: res.status, text, data: data?.rObj, code: data?.rMsg?.[0] };
}

/** One row in every company table, all belonging to alpha. */
async function seedAlpha() {
  const client = await db.client.create({ data: { name: SECRET, shortCode: 'ALPHA' } });
  const engagement = await db.engagement.create({
    data: {
      clientId: client.id, title: SECRET, clientReference: '', preparedBy: 'x', targetName: SECRET, environment: 'UAT',
      approach: 'Grey box', frameworks: '[]', classification: 'Confidential', windowStart: new Date(), windowEnd: new Date(),
    },
  });
  const engagementId = engagement.id;
  const round = await db.round.create({ data: { engagementId, seq: 1, label: 'v1.0', kind: 'initial', testedAppVersion: '1', reportDate: new Date() } });
  const finding = await db.finding.create({ data: { engagementId, code: 'F-001', title: SECRET, firstSeenRoundId: round.id } });
  const child = await db.finding.create({ data: { engagementId, code: 'F-001-A', title: SECRET, firstSeenRoundId: round.id, parentId: finding.id } });
  const snapshot = await db.findingSnapshot.create({
    data: { findingId: finding.id, roundId: round.id, status: 'Confirmed', severity: 'High', cvssVector: '', cvssScore: 7, description: `["${SECRET}"]` },
  });
  const blob = await db.fileBlob.create({ data: { kind: 'evidence', mime: 'image/png', size: 1, sha256: 'x', data: 'AA==' } });
  const phase = await db.methodPhase.create({ data: { engagementId, order: 1, name: SECRET, status: 'done' } });
  const bucket = await db.roadmapBucket.create({ data: { roundId: round.id, priority: 'P0', timeline: SECRET } });
  const template = await db.checklistTemplate.create({ data: { name: SECRET, framework: 'x' } });
  const text = { executiveSummary: SECRET, riskRating: '', riskPostureText: '', rootCauses: '', businessConsequences: '', strategicRecommendations: '', conclusion: '' };

  const rows: Record<string, { id: string }> = {
    Client: client, Engagement: engagement, Round: round, Finding: finding, FindingSnapshot: snapshot, FileBlob: blob,
    MethodPhase: phase, RoadmapBucket: bucket, ChecklistTemplate: template,
    ScopeAsset: await db.scopeAsset.create({ data: { engagementId, name: SECRET, order: 0 } }),
    ScopeNote: await db.scopeNote.create({ data: { engagementId, kind: 'exclusion', text: SECRET } }),
    ToolUsed: await db.toolUsed.create({ data: { engagementId, name: SECRET, use: 'x' } }),
    TestCase: await db.testCase.create({ data: { engagementId, code: 'T1', title: SECRET, result: 'fail', phaseId: phase.id, findingId: finding.id } }),
    TestAccount: await db.testAccount.create({ data: { engagementId, role: 'x', maskedIdentifier: SECRET } }),
    IncidentLog: await db.incidentLog.create({ data: { engagementId, date: new Date(), description: SECRET, cleanupStatus: 'x' } }),
    IntakeItem: await db.intakeItem.create({ data: { engagementId, order: 0, label: SECRET } }),
    Authorization: await db.authorization.create({ data: { engagementId, approvedBy: SECRET, approvedOn: new Date(), scope: 'x' } }),
    EngagementContact: await db.engagementContact.create({ data: { engagementId, name: SECRET } }),
    EngagementDocument: await db.engagementDocument.create({
      data: { engagementId, name: SECRET, kind: 'other', blobId: (await db.fileBlob.create({ data: { kind: 'document', mime: 'text/plain', size: 1, sha256: 'x', data: 'AA==' } })).id, mime: 'text/plain', size: 1 },
    }),
    RoundNarrative: await db.roundNarrative.create({ data: { roundId: round.id, ...text } }),
    RoadmapItem: await db.roadmapItem.create({ data: { bucketId: bucket.id, findingIds: '[]', actionText: SECRET, order: 0 } }),
    Step: await db.step.create({ data: { snapshotId: snapshot.id, order: 0, text: SECRET } }),
    RemediationItem: await db.remediationItem.create({ data: { snapshotId: snapshot.id, order: 0, priority: 'immediate', text: SECRET } }),
    Evidence: await db.evidence.create({
      data: { snapshotId: snapshot.id, order: 0, filePath: 'a.png', blobId: blob.id, caption: SECRET, phase: 'before', sha256: 'x', capturedAt: new Date() },
    }),
    FindingLink: await db.findingLink.create({ data: { fromFindingId: finding.id, toFindingId: child.id } }),
    LibraryFinding: await db.libraryFinding.create({ data: { title: SECRET, description: '[]', impact: '[]', remediation: '[]' } }),
    GlossaryTerm: await db.glossaryTerm.create({ data: { term: SECRET, definition: 'x' } }),
    Reference: await db.reference.create({ data: { label: SECRET, url: 'https://example.com' } }),
    EnumItem: await db.enumItem.create({ data: { engagementId, kind: 'host', value: SECRET, source: 'manual' } }),
    EnumRun: await db.enumRun.create({ data: { engagementId, tool: 'x', target: SECRET, status: 'done' } }),
    ChecklistItem: await db.checklistItem.create({ data: { templateId: template.id, order: 0, code: 'C1', title: SECRET } }),
  };
  for (const [table, row] of Object.entries(rows)) ids[table] = row.id;
  await db.appSetting.create({ data: { key: 'test.secret', value: SECRET } as any });
}

/** A fingerprint of everything alpha owns. */
async function alphaState() {
  const out: Record<string, unknown> = {};
  for (const table of COMPANY_TABLES) {
    out[table] = await system.$queryRawUnsafe(`SELECT md5(string_agg(t::text, '|' ORDER BY t::text)) AS h, count(*)::int AS n FROM "${table}" t WHERE "organizationId" = $1`, alpha);
  }
  return out;
}

before(async () => {
  app = await createApp();
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(app.getHttpServer().address() as { port: number }).port}/api`;
  system = app.get(SystemPrisma);
  db = app.get(PrismaService);
  assert.equal(await system.user.count(), 0, 'Run this on an empty throwaway database only.');

  const signUp = (username: string) => ({ username, password: PASSWORD, email: `${username}@example.com` });
  assert.equal((await call('host', 'POST', '/auth/signup', { ...signUp('host-owner'), companyName: 'Host' })).status, 201);
  for (const who of ['alpha', 'beta']) {
    // No route creates a second company any more; the isolation must hold all the same.
    const { id: organizationId } = await system.organization.create({ data: { name: who }, select: { id: true } });
    const invite = await app.get(OrganizationsService).invite({ organizationId, role: 'owner' });
    assert.equal((await call(who, 'POST', '/auth/acceptInvite', { ...signUp(`${who}-owner`), token: invite.token })).status, 201);
  }
  alpha = (await call('alpha', 'GET', '/auth/getCurrentUser')).data.organization.id;
  beta = (await call('beta', 'GET', '/auth/getCurrentUser')).data.organization.id;
  await as(alpha, seedAlpha);
});

after(async () => {
  await app?.close();
});

test('every table with company data is protected', async () => {
  const columns = await system.$queryRaw<{ table: string; rls: boolean; policies: number }[]>`
    SELECT c.relname AS "table", c.relrowsecurity AS rls, (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
    WHERE a.attname = 'organizationId' AND NOT a.attisdropped AND c.relkind = 'r' AND c.relnamespace = current_schema()::regnamespace`;
  // These four are read through SystemPrisma only and are not granted to the company role.
  const found = columns.filter((c) => !['User', 'Invite', 'AccountRequest', 'AuditLog'].includes(c.table));
  assert.deepEqual(found.map((c) => c.table).sort(), [...COMPANY_TABLES].sort());
  for (const c of found) assert.ok(c.rls && c.policies === 1, `${c.table} has no row-level security`);

  const granted = await system.$queryRaw<{ table_name: string }[]>`
    SELECT DISTINCT table_name FROM information_schema.role_table_grants WHERE grantee = 'security_report_app'`;
  assert.deepEqual(granted.map((g) => g.table_name).sort(), [...COMPANY_TABLES].sort());
});

test('only the listed services may see every company', () => {
  const allowed = [
    'modules/audit/audit.service.ts',
    'modules/auth/auth.service.ts',
    'modules/auth/passkey.service.ts',
    'modules/auth/totp.service.ts',
    'modules/backup/backup-schedule.service.ts',
    'modules/backup/backup.service.ts',
    'modules/files/file-blob.service.ts',
    'modules/identity/identity.service.ts',
    'modules/mail/mail-queue.ts',
    'modules/organizations/organizations.service.ts',
    'modules/profile/profile.service.ts',
    'modules/recon/recon.service.ts',
  ];
  const src = path.resolve(__dirname, '..', 'src');
  const users = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => f.startsWith('modules/') && f.endsWith('.ts') && readFileSync(path.join(src, f), 'utf8').includes('SystemPrisma'));
  assert.deepEqual(users.sort(), allowed);
});

test('another company cannot read, change, delete or plant rows in any table', async () => {
  const before = await alphaState();
  for (const table of COMPANY_TABLES) {
    assert.ok(await as(alpha, () => model(table).count()), `alpha has no ${table} row to test with`);
    await as(beta, async () => {
      assert.equal(await model(table).count({ where: { organizationId: alpha } }), 0, `beta reads ${table}`);
      assert.equal((await model(table).updateMany({ data: { organizationId: beta } })).count, 0, `beta updates ${table}`);
      assert.equal((await model(table).deleteMany({})).count, 0, `beta deletes ${table}`);
    });
  }
  await as(beta, () => assert.rejects(db.reference.create({ data: { label: 'x', url: 'x', organizationId: alpha } }), /row-level security/));
  assert.deepEqual(await alphaState(), before);
});

test('a row may not point at another company', async () => {
  await as(beta, async () => {
    const refused = (p: Promise<unknown>) => assert.rejects(p, /row-level security/);
    await refused(db.scopeAsset.create({ data: { engagementId: ids.Engagement!, name: 'x', order: 0 } }));
    await refused(db.step.create({ data: { snapshotId: ids.FindingSnapshot!, order: 0, text: 'x' } }));
    await refused(db.$transaction((tx) => tx.roadmapBucket.create({ data: { roundId: ids.Round!, priority: 'P1', timeline: 'x' } })));
    const client = await db.client.create({ data: { name: 'b', shortCode: 'ALPHA' } }); // same code as alpha's: allowed
    await db.client.delete({ where: { id: client.id } });
  });
});

test('without a company every query is refused', async () => {
  await assert.rejects(async () => db.client.findMany(), /COMPANY_CONTEXT_MISSING/);
});

test('requests running at the same time keep their own company', async () => {
  const seen = await Promise.all(
    Array.from({ length: 60 }, async (_, i) => {
      const who = i % 2 ? 'alpha' : 'beta';
      const { data } = await call(who, 'GET', '/clients/listClients');
      return who === 'alpha' ? data.length === 1 : data.length === 0;
    }),
  );
  assert.ok(seen.every(Boolean));
});

test('no route gives or deletes another company’s data', async () => {
  const layers: any[] = (app.getHttpAdapter().getInstance() as any).router.stack;
  const routes = layers.flatMap((l) => (l.route ? Object.keys(l.route.methods).map((m) => ({ method: m.toUpperCase(), path: String(l.route.path) })) : []));
  const swept = routes.filter((r) => ['GET', 'DELETE'].includes(r.method) && !r.path.includes('/auth/') && !r.path.includes('/organization/') && !r.path.includes('/live/')); // live: test:live
  assert.ok(swept.length > 60, `only ${swept.length} routes found`);

  const state = await alphaState();
  const every = Object.values(ids);
  for (const { method, path: route } of swept) {
    const params = [...route.matchAll(/:(\w+)/g)].map((m) => m[1]!);
    // Each id is tried in the last place; the others hold the engagement or round it would sit under.
    const parents = (name: string) => (/round/i.test(name) ? ids.Round! : /finding/i.test(name) ? ids.Finding! : ids.Engagement!);
    for (const id of params.length ? every : ['']) {
      let url = route.replace('/api', '');
      params.forEach((p, i) => (url = url.replace(`:${p}`, i === params.length - 1 ? id : parents(p))));
      const res = await call('beta', method, `${url}${method === 'GET' ? `?q=${SECRET}&from=${ids.Round}&to=${ids.Round}` : ''}`);
      assert.ok(!res.text.includes(SECRET), `${method} ${url} returned alpha's data`);
      assert.notEqual(res.status, 500, `${method} ${url} failed: ${res.text}`);
    }
  }
  assert.deepEqual(await alphaState(), state);
});

test('writes to another company’s records are refused', async () => {
  const state = await alphaState();
  const tries: [string, string, unknown][] = [
    ['PATCH', `/clients/updateClient/${ids.Client}`, { name: 'x' }],
    ['PATCH', `/engagements/updateEngagement/${ids.Engagement}`, { title: 'x' }],
    ['PATCH', `/library/updateLibraryFinding/${ids.LibraryFinding}`, { title: 'x' }],
    ['PATCH', `/glossary/updateGlossaryTerm/${ids.GlossaryTerm}`, { term: 'x' }],
    ['PATCH', `/references/updateReference/${ids.Reference}`, { label: 'x' }],
    ['POST', `/rounds/${ids.Round}/validateRound`, {}],
    ['POST', `/rounds/${ids.Round}/issueRound`, {}],
  ];
  for (const [method, url, body] of tries) {
    const res = await call('beta', method, url, body);
    assert.ok(res.status >= 400 && res.status < 500, `${method} ${url} answered ${res.status} ${res.text}`);
  }
  assert.deepEqual(await alphaState(), state);
});

test('roles: members and other companies are kept out of owner and host routes', async () => {
  const invite = await call('alpha', 'POST', '/organization/inviteMember', { role: 'member' });
  const account = { username: 'alpha-member', email: 'alpha-member@example.com', password: PASSWORD, token: invite.data.token };
  assert.equal((await call('member', 'POST', '/auth/acceptInvite', account)).status, 201);
  assert.equal((await call('x', 'POST', '/auth/acceptInvite', { ...account, username: 'again' })).code, 'INVITE_INVALID');
  assert.equal((await call('member', 'GET', '/clients/listClients')).data.length, 1);

  for (const url of ['/organization/listMembers', '/audit/listAuditLog']) assert.equal((await call('member', 'GET', url)).status, 403, url);
  for (const url of ['/backup/listBackups', '/backup/getBackupSchedule']) {
    assert.equal((await call('alpha', 'GET', url)).status, 403, url);
    assert.equal((await call('host', 'GET', url)).status, 200, url);
  }
  assert.equal((await call('alpha', 'POST', '/backup/createBackup', { passphrase: 'x'.repeat(12) })).status, 403);

  const members = (await call('alpha', 'GET', '/organization/listMembers')).data.members;
  const owner = members.find((m: any) => m.role === 'owner');
  assert.equal((await call('alpha', 'PATCH', `/organization/updateMember/${owner.id}`, { role: 'member' })).code, 'MEMBER_LAST_OWNER');
  assert.equal((await call('beta', 'DELETE', `/organization/removeMember/${owner.id}`)).code, 'MEMBER_NOT_FOUND');

  const audit = await call('beta', 'GET', '/audit/listAuditLog?pageSize=100');
  assert.ok(audit.data.items.length > 0 && !audit.text.includes('alpha-owner'));
});

test('a requested account opens nothing until an owner of the host company approves it', async () => {
  const ask = (username: string) => call('nobody', 'POST', '/auth/requestAccount', { username, password: PASSWORD, email: `${username}@example.com` });
  const login = (who: string, username: string, password = PASSWORD) => call(who, 'POST', '/auth/login', { identifier: username, password });
  const waiting = async () => (await call('host', 'GET', '/organization/listMembers')).data.requests as { id: string; username: string }[];

  assert.equal((await ask('new-person')).status, 202);
  assert.equal(cookies.nobody, undefined, 'no session is opened');
  assert.equal((await ask('new-person')).code, 'AUTH_ACCOUNT_TAKEN');
  assert.equal((await ask('host-owner')).code, 'AUTH_ACCOUNT_TAKEN');
  assert.equal((await login('nobody', 'new-person')).code, 'AUTH_APPROVAL_PENDING');
  assert.equal((await login('nobody', 'new-person', 'wrong')).code, 'AUTH_INVALID_CREDENTIALS');
  assert.equal((await call('nobody', 'GET', '/clients/listClients')).status, 401);

  const [request] = await waiting();
  assert.deepEqual(Object.keys(request!).sort(), ['createdAt', 'email', 'fullName', 'id', 'username'], 'no password hash is sent');
  assert.equal((await call('alpha', 'GET', '/organization/listMembers')).data.requests.length, 0);
  assert.equal((await call('alpha', 'POST', `/organization/approveRequest/${request!.id}`, { role: 'owner' })).code, 'ACCOUNT_REQUEST_NOT_FOUND');
  assert.equal((await call('member', 'POST', `/organization/approveRequest/${request!.id}`, { role: 'owner' })).status, 403);
  assert.equal((await call('host', 'POST', `/organization/approveRequest/${request!.id}`, { role: 'member' })).status, 200);
  assert.equal((await call('host', 'POST', `/organization/approveRequest/${request!.id}`, { role: 'member' })).code, 'ACCOUNT_REQUEST_NOT_FOUND');
  assert.equal((await login('approved', 'new-person')).status, 200);
  assert.equal((await call('approved', 'GET', '/auth/getCurrentUser')).data.role, 'member');

  assert.equal((await ask('unwanted')).status, 202);
  const [other] = await waiting();
  assert.equal((await call('host', 'DELETE', `/organization/declineRequest/${other!.id}`)).status, 200);
  assert.equal((await login('nobody', 'unwanted')).code, 'AUTH_INVALID_CREDENTIALS');
  assert.equal((await ask('one-more')).status, 202);
  assert.equal((await ask('one-too-many')).status, 429, 'the sixth request in ten minutes is refused');
  // Leave the host company as the later tests expect it.
  const gone = (await call('host', 'GET', '/organization/listMembers')).data.members.find((m: any) => m.username === 'new-person');
  assert.equal((await call('host', 'DELETE', `/organization/removeMember/${gone.id}`)).status, 200);
});

test('a company without a round previews the report templates on made-up data', async () => {
  const info = await call('beta', 'GET', '/reportTemplates/getReportTemplate');
  assert.equal(info.data.hasRound, false);
  assert.deepEqual(info.data.templates, ['swiftant', 'lines', 'halftone']);
  for (const id of info.data.templates) assert.equal((await call('beta', 'GET', `/reportTemplates/getTemplatePreview/${id}`)).status, 200, id);
  const preview = await call('beta', 'GET', '/reportTemplates/getTemplatePreview/swiftant');
  assert.equal(preview.status, 200);
  assert.match(preview.text, /Example Company/);
  assert.ok(!preview.text.includes(SECRET), 'nothing of alpha is in it');
  if (process.env.SAMPLE_OUT) writeFileSync(process.env.SAMPLE_OUT, preview.text);
  // Alpha has a round, so it sees its own.
  assert.equal((await call('alpha', 'GET', '/reportTemplates/getReportTemplate')).data.hasRound, true);
  assert.ok((await call('alpha', 'GET', '/reportTemplates/getTemplatePreview/swiftant')).text.includes(SECRET));
});

test('deleting an account takes only what is its own', async () => {
  const gone = (who: string) => call(who, 'POST', '/auth/deleteAccount', { password: PASSWORD, confirm: 'DELETE' });
  assert.equal((await gone('host')).code, 'COMPANY_HOST_IN_USE');

  assert.equal((await gone('member')).status, 200);
  assert.equal((await call('alpha', 'GET', '/clients/listClients')).data.length, 1);

  await as(beta, () => db.client.create({ data: { name: 'beta client', shortCode: 'BETA' } }));
  assert.equal((await gone('alpha')).status, 200);
  assert.equal(await system.engagement.count(), 0);
  assert.equal(await system.organization.count({ where: { id: alpha } }), 0);
  assert.equal((await call('beta', 'GET', '/clients/listClients')).data.length, 1);
});
