/**
 * Drives the MCP server the way an AI agent does, with the official MCP client,
 * and proves what an API token can and cannot reach.
 *
 * Needs an empty throwaway database with the migrations applied:
 *   DATABASE_URL=postgresql://… pnpm --filter @security-report/api test:mcp
 * It refuses to run on a database that already has accounts.
 */
import './no-supabase';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { createApp } from '../src/create-app';
import { OrganizationsService } from '../src/modules/organizations/organizations.service';
import { TOKEN_ROUTES } from '../src/modules/auth/api-token';
import { SystemPrisma } from '../src/prisma/prisma.service';

const PASSWORD = `Mcp-${randomBytes(9).toString('base64url')}-7a`;
const VECTOR = 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

let app: INestApplication;
let base: string;
let system: SystemPrisma;
let cookie = '';
let writeToken = '';
let writer: Client;
let reader: Client;
let engagementId = '';
let roundId = '';
let findingId = '';

async function rest(method: string, url: string, headers: Record<string, string>, body?: unknown) {
  const res = await fetch(base + url, {
    method,
    headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json: any = await res.json().catch(() => null);
  return { status: res.status, data: json?.rObj, code: json?.rMsg?.[0], cookie: res.headers.getSetCookie()[0]?.split(';')[0] ?? '' };
}
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
const newToken = async (scope: string, as = cookie) => {
  const res = await rest('POST', '/auth/createApiToken', { cookie: as }, { name: `${scope} agent`, scope, password: PASSWORD });
  assert.equal(res.status, 201, res.code);
  return res.data as { id: string; token: string };
};
async function connect(token: string) {
  const client = new Client({ name: 'test-agent', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: bearer(token) } }));
  return client;
}
/** Runs a tool; a failure is returned as `error`. */
async function run(client: Client, name: string, args: Record<string, unknown> = {}) {
  const res: any = await client.callTool({ name, arguments: args });
  const first = res.content[0];
  if (res.isError) return { error: first.text as string };
  return { data: JSON.parse(first.text) as any };
}
const allRoutes = () => {
  const layers: any[] = (app.getHttpAdapter().getInstance() as any).router.stack;
  return layers.flatMap((l) => (l.route ? Object.keys(l.route.methods).map((m) => ({ method: m.toUpperCase(), path: String(l.route.path) })) : []));
};

before(async () => {
  app = await createApp();
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(app.getHttpServer().address() as { port: number }).port}/api`;
  system = app.get(SystemPrisma);
  assert.equal(await system.user.count(), 0, 'Run this on an empty throwaway database only.');
  const signup = await rest('POST', '/auth/signup', {}, { username: 'mcp-owner', email: 'mcp-owner@example.com', password: PASSWORD, companyName: 'Host' });
  assert.equal(signup.status, 201);
  cookie = signup.cookie;
  writeToken = (await newToken('write')).token;
  writer = await connect(writeToken);
  reader = await connect((await newToken('read')).token);
});

after(async () => {
  await writer?.close();
  await reader?.close();
  await app?.close();
});

test('every route a token may call exists', () => {
  const routes = new Set(allRoutes().map((r) => `${r.method} ${r.path}`));
  for (const route of [...TOKEN_ROUTES.read, ...TOKEN_ROUTES.write]) assert.ok(routes.has(route), route);
});

test('an agent records a finding from nothing to a checked round', async () => {
  const client = await run(writer, 'create_client', { name: 'Acme', shortCode: 'ACME' });
  const engagement = await run(writer, 'create_engagement', {
    clientId: client.data.id, title: 'Portal test', preparedBy: 'Tester', targetName: 'Portal', environment: 'UAT', approach: 'Grey box',
    windowStart: '2026-12-01', windowEnd: '2026-12-10',
  });
  engagementId = engagement.data.id;
  const finding = { engagementId, title: 'IDOR on invoices', cvssVector: VECTOR, description: ['Any user reads any invoice.'] };
  assert.match((await run(writer, 'create_finding', finding)).error!, /ROUND_NOT_FOUND/);
  const round = await run(writer, 'create_round', { engagementId, kind: 'initial' });
  roundId = round.data.id;

  const made = await run(writer, 'create_finding', {
    ...finding, status: 'Confirmed', affectedAsset: 'portal.example.com/api/invoices', cweIds: ['CWE-639'], impact: ['Invoices leak'],
    steps: [{ text: 'Request another id', command: 'GET /api/invoices/2' }, { text: 'Read the answer' }],
    remediation: [{ priority: 'immediate', text: 'Check ownership' }],
  });
  assert.equal(made.error, undefined);
  assert.deepEqual([made.data.code, made.data.status, made.data.severity, made.data.cvssScore], ['F-001', 'Confirmed', 'High', 8.1]);
  findingId = made.data.id;

  assert.equal((await run(writer, 'add_evidence', { findingId, caption: 'Response', text: 'HTTP/1.1 200 OK\n<b>' })).error, undefined);
  assert.equal((await run(writer, 'add_evidence', { findingId, caption: 'Screen', imageBase64: PNG, imageType: 'image/png' })).error, undefined);
  assert.match((await run(writer, 'add_evidence', { findingId, caption: 'Neither' })).error!, /either text or imageBase64/);

  // Changing one field keeps every other one.
  assert.equal((await run(writer, 'update_finding', { findingId, roundNote: 'Seen twice', title: 'IDOR on all invoices' })).error, undefined);
  const { data } = await run(reader, 'get_finding', { findingId });
  assert.equal(data.title, 'IDOR on all invoices');
  assert.deepEqual(data.cweIds, ['CWE-639']);
  assert.equal(data.state.roundNote, 'Seen twice');
  assert.equal(data.state.status, 'Confirmed');
  assert.deepEqual(data.state.steps.map((s: any) => s.text), ['Request another id', 'Read the answer']);
  assert.equal(data.state.steps[0].command, 'GET /api/invoices/2');
  assert.equal(data.state.remediation[0].text, 'Check ownership');
  assert.equal(data.state.evidence.length, 2);
  const files: any[] = await Promise.all(data.state.evidence.map((e: any) => reader.callTool({ name: 'get_evidence', arguments: { evidenceId: e.id } })));
  assert.equal(files[0].content[0].text, 'HTTP/1.1 200 OK\n<b>');
  assert.equal(files[1].content[0].data, PNG);

  // Text evidence prints as text in the report, escaped.
  const report = await (await fetch(`${base}/rounds/${roundId}/getReportHtml`, { headers: { cookie } })).text();
  assert.ok(report.includes('<pre>HTTP/1.1 200 OK\n&lt;b&gt;</pre>'));
  if (process.env.REPORT_OUT) writeFileSync(process.env.REPORT_OUT, report);

  // Narrative texts are merged, not wiped.
  await run(writer, 'update_narrative', { roundId, executiveSummary: 'Summary' });
  await run(writer, 'update_narrative', { roundId, conclusion: 'Conclusion' });
  const roadmap = { roundId, buckets: [{ priority: 'P0', timeline: '7 days', items: [{ findingIds: [findingId], actionText: 'Fix it' }] }] };
  assert.equal((await run(writer, 'replace_roadmap', roadmap)).error, undefined);
  const saved = (await run(reader, 'get_round', { roundId })).data;
  assert.deepEqual([saved.narrative.executiveSummary, saved.narrative.conclusion], ['Summary', 'Conclusion']);
  const codes: string[] = (await run(reader, 'check_round', { roundId })).data.blocking.map((b: any) => b.code);
  assert.ok(!codes.some((c) => c.startsWith('FINDING_')), codes.join());
});

test('every other tool works', async () => {
  const other = (await run(writer, 'create_finding', { engagementId, title: 'Weak TLS', cvssVector: VECTOR, description: ['x'] })).data.id;
  const library = await run(writer, 'create_library_finding', {
    title: 'Template', description: ['x'], impact: ['x'], remediation: [{ priority: 'immediate', text: 'x' }], defaultVector: VECTOR,
  });
  const testCase = await run(writer, 'create_test_case', { engagementId, code: 'T-1', title: 'Access control' });
  const calls: [Client, string, Record<string, unknown>][] = [
    [writer, 'set_related_findings', { findingId, relatedIds: [other] }],
    [writer, 'create_finding_from_library', { engagementId, libraryFindingId: library.data.id }],
    [writer, 'set_test_result', { engagementId, testCaseId: testCase.data.id, result: 'fail', findingId }],
    [writer, 'update_engagement', { engagementId, title: 'Portal retest' }],
    [writer, 'update_round', { roundId, testedAppVersion: '1.2' }],
    [writer, 'add_scope_asset', { engagementId, name: 'Portal', url: 'https://portal.example.com' }],
    [writer, 'add_scope_note', { engagementId, kind: 'exclusion', text: 'No DoS' }],
    [writer, 'add_tool_used', { engagementId, name: 'Burp', use: 'Proxy' }],
    [writer, 'add_test_account', { engagementId, role: 'user', maskedIdentifier: 'u***@example.com' }],
    [writer, 'add_incident', { engagementId, date: '2026-12-02', description: 'Slow', cleanupStatus: 'Done' }],
    [writer, 'add_recon_item', { engagementId, kind: 'host', value: 'portal.example.com' }],
    [reader, 'list_clients', {}],
    [reader, 'list_engagements', {}],
    [reader, 'get_engagement', { engagementId }],
    [reader, 'list_findings', { engagementId, status: 'Confirmed' }],
    [reader, 'search_findings', { query: 'invoices' }],
    [reader, 'get_findings_matrix', { engagementId }],
    [reader, 'compare_rounds', { engagementId, from: roundId, to: roundId }],
    [reader, 'list_test_cases', { engagementId }],
    [reader, 'list_recon_items', { engagementId }],
    [reader, 'list_library_findings', {}],
    [reader, 'calculate_cvss', { vector: VECTOR }],
  ];
  const seen: Record<string, any> = {};
  for (const [client, name, args] of calls) {
    const res = await run(client, name, args);
    assert.equal(res.error, undefined, `${name}: ${res.error}`);
    seen[name] = res.data;
  }
  assert.equal(seen.list_findings.findings.length, 1);
  assert.equal(seen.search_findings.rows[0].id, findingId);
  assert.equal(seen.get_engagement.scopeAssets.length, 1);
  assert.equal(seen.calculate_cvss.score, 8.1);

  // A new tool has to be added to one of these tests.
  const elsewhere = [
    'create_client', 'create_engagement', 'create_round', 'create_finding', 'add_evidence', 'update_finding', 'get_finding', 'get_evidence',
    'update_narrative', 'replace_roadmap', 'get_round', 'check_round', 'create_library_finding', 'create_test_case',
  ];
  const tools = (await writer.listTools()).tools.map((t) => t.name);
  assert.deepEqual(tools.sort(), [...calls.map((c) => c[1]), ...elsewhere].sort());
});

test('mistakes come back as errors the agent can act on', async () => {
  assert.match((await run(writer, 'update_finding', { findingId, cvssVector: 'CVSS:9/x' })).error!, /cvssVector/);
  assert.match((await run(writer, 'update_finding', { findingId, severty: 'High' })).error!, /severty/);
  assert.match((await run(writer, 'update_finding', { findingId, status: 'Retest Failed' })).error!, /FINDING_STATUS_TRANSITION_NOT_ALLOWED/);
  await system.round.update({ where: { id: roundId }, data: { status: 'issued' } });
  assert.match((await run(writer, 'update_narrative', { roundId, conclusion: 'x' })).error!, /ROUND_LOCKED/);
  assert.match((await run(writer, 'update_finding', { findingId, roundNote: 'x' })).error!, /no draft round/);
});

test('an agent records a retest, and a finding that comes back later', async () => {
  assert.equal((await run(writer, 'create_round', { engagementId, kind: 'retest' })).error, undefined);
  assert.equal((await run(writer, 'add_evidence', { findingId, caption: 'Now refused', text: 'HTTP/1.1 403' })).data.phase, 'after');
  assert.equal((await run(writer, 'update_finding', { findingId, status: 'Closed', roundNote: 'Fixed' })).data.status, 'Closed');
  const closed = (await run(reader, 'get_finding', { findingId })).data;
  assert.deepEqual(closed.history.map((h: any) => h.status), ['Confirmed', 'Closed']);
  assert.equal(closed.state.steps.length, 2);

  // R2 does not carry a closed finding over; it reopens with its earlier text.
  await system.round.updateMany({ where: { engagementId }, data: { status: 'issued' } });
  assert.equal((await run(writer, 'create_round', { engagementId, kind: 'retest' })).error, undefined);
  const back = await run(writer, 'update_finding', { findingId, status: 'Confirmed', roundNote: 'Back again' });
  assert.deepEqual([back.error, back.data?.reopened], [undefined, true]);
  assert.equal((await run(reader, 'get_finding', { findingId })).data.state.steps.length, 2);
});

test('a read token reads only', async () => {
  const { tools } = await reader.listTools();
  assert.ok(tools.length > 10 && tools.every((t) => t.annotations?.readOnlyHint));
  assert.ok((await run(reader, 'create_client', { name: 'x', shortCode: 'XX' })).error);
  const token = (await newToken('read')).token;
  assert.equal((await rest('POST', '/clients/createClient', bearer(token), { name: 'x', shortCode: 'XX' })).status, 403);
});

test('a token reaches nothing outside its list', async () => {
  const open = new Set([...TOKEN_ROUTES.read, ...TOKEN_ROUTES.write]);
  const anyone = /\/auth\/(getSignupStatus|signup|requestAccount|readInvite|acceptInvite|login|resetPassword|startPasskeyLogin|finishPasskeyLogin)$/;
  const closed = allRoutes().filter(
    ({ method, path }) =>
      ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && !open.has(`${method} ${path}`) && !anyone.test(path) && path !== '/api/mcp',
  );
  assert.ok(closed.length > 70, String(closed.length));
  for (const { method, path } of closed) {
    const res = await rest(method, path.replace('/api', '').replace(/:\w+/g, findingId), bearer(writeToken));
    assert.deepEqual([res.status, res.code], [403, 'AUTH_FORBIDDEN'], `${method} ${path}`);
  }
});

test('no token, a wrong, expired or revoked one, or a browser session gets no MCP', async () => {
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
  assert.equal((await rest('POST', '/mcp', {}, list)).status, 401);
  assert.equal((await rest('POST', '/mcp', { ...bearer('srm_wrong'), cookie }, list)).code, 'AUTH_TOKEN_INVALID');
  assert.equal((await rest('POST', '/mcp', { cookie }, list)).status, 403);

  const old = await newToken('write');
  assert.equal((await rest('GET', '/clients/listClients', bearer(old.token))).status, 200);
  await system.apiToken.update({ where: { id: old.id }, data: { expiresAt: new Date(0) } });
  assert.equal((await rest('GET', '/clients/listClients', bearer(old.token))).status, 401);
  const gone = await newToken('write');
  await rest('DELETE', `/auth/revokeApiToken/${gone.id}`, { cookie });
  assert.equal((await rest('GET', '/clients/listClients', bearer(gone.token))).status, 401);

  assert.equal((await rest('POST', '/auth/createApiToken', { cookie }, { name: 'x', scope: 'read', password: 'wrong' })).status, 401);
  assert.ok(!JSON.stringify(await system.apiToken.findMany()).includes(writeToken));
});

test('another company’s token sees none of this', async () => {
  const { id: organizationId } = await system.organization.create({ data: { name: 'Beta' }, select: { id: true } });
  const invite = await app.get(OrganizationsService).invite({ organizationId, role: 'owner' });
  const beta = await rest('POST', '/auth/acceptInvite', {}, { username: 'beta-owner', email: 'beta-owner@example.com', password: PASSWORD, token: invite.token });
  const agent = await connect((await newToken('write', beta.cookie)).token);
  assert.deepEqual((await run(agent, 'list_clients')).data, []);
  assert.match((await run(agent, 'get_finding', { findingId })).error!, /FINDING_NOT_FOUND/);
  assert.match((await run(agent, 'update_finding', { findingId, title: 'x' })).error!, /FINDING_NOT_FOUND/);
  await agent.close();
});

test('the audit log names the agent and holds no token', async () => {
  // Rows are written after the answer is sent.
  await new Promise((r) => setTimeout(r, 300));
  const rows = await system.auditLog.findMany();
  const made = rows.find((r) => r.path.endsWith('/createFinding') && r.statusCode === 201)!;
  assert.equal(made.actorUsername, 'mcp-owner');
  assert.match(made.userAgent!, /^\[API token: write agent\] MCP/);
  assert.ok(!rows.some((r) => r.path === '/api/mcp'));
  assert.ok(!JSON.stringify(rows).includes(writeToken));
});
