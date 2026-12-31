/**
 * Proves that change notices reach the right company only, say nothing about
 * the change, stop when the session ends, and survive Supabase Realtime being
 * down. Uses a stand-in for Realtime, or the real one when LIVE_TEST_URL and
 * LIVE_TEST_KEY are set. Needs only an empty throwaway database:
 *   DATABASE_URL=postgresql://… pnpm --filter @security-report/api test:live
 */
import './no-supabase';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import { createApp } from '../src/create-app';
import { LiveService } from '../src/modules/live/live.service';
import { SystemPrisma } from '../src/prisma/prisma.service';

const PASSWORD = `Liv-${randomBytes(9).toString('base64url')}-7a`;
const KEY = 'service';

/** The part of the Realtime protocol the app uses. Small text frames only. */
let down = false;
const sockets = new Set<Socket>();
const sent: string[] = [];
const realtime = createServer();
realtime.on('upgrade', (req, socket: Socket) => {
  if (down || req.headers.apikey !== KEY || req.url!.includes(KEY)) return socket.destroy();
  const accept = createHash('sha1').update(`${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  sockets.add(socket);
  socket.on('close', () => sockets.delete(socket)).on('error', () => undefined);
  const say = (o: object) => {
    const body = Buffer.from(JSON.stringify(o));
    socket.write(Buffer.concat([body.length < 126 ? Buffer.from([0x81, body.length]) : Buffer.from([0x81, 126, body.length >> 8, body.length & 255]), body]));
  };
  let buf = Buffer.alloc(0);
  socket.on('data', (d: Buffer) => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 6) {
      const long = (buf[1]! & 127) === 126;
      const len = long ? buf.readUInt16BE(2) : buf[1]! & 127;
      const at = long ? 4 : 2;
      if (buf.length < at + 4 + len) return;
      const mask = buf.subarray(at, at + 4);
      const text = Buffer.from(buf.subarray(at + 4, at + 4 + len).map((b, i) => b ^ mask[i % 4]!)).toString();
      const opcode = buf[0]! & 15;
      buf = buf.subarray(at + 4 + len);
      if (opcode !== 1) return void socket.end();
      const m = JSON.parse(text);
      if (m.event === 'broadcast') {
        sent.push(JSON.stringify(m.payload.payload));
        say({ topic: m.topic, event: 'broadcast', payload: m.payload, ref: null });
      } else say({ topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: m.event === 'phx_join' && !m.payload.config.private ? 'error' : 'ok', response: {} } });
    }
  });
});

let app: INestApplication;
let base: string;
const cookies: Record<string, string> = {};

async function call(who: string, method: string, url: string, body?: unknown, tab?: string) {
  const res = await fetch(base + url, {
    method,
    headers: { 'content-type': 'application/json', cookie: cookies[who] ?? '', ...(tab ? { 'x-tab-id': tab } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.getSetCookie()[0]?.split(';')[0];
  if (set) cookies[who] = set;
  const json: any = await res.json().catch(() => null);
  return { status: res.status, data: json?.rObj };
}

/** An open stream and everything it received. */
async function listen(who: string, tab: string) {
  const stop = new AbortController();
  const res = await fetch(`${base}/live/listenForChanges?tab=${tab}`, { headers: { cookie: cookies[who] ?? '' }, signal: stop.signal });
  const s = { status: res.status, type: res.headers.get('content-type'), text: '', ended: false, stop: () => stop.abort(), notices: () => s.text.split('data: changed\n\n').length - 1 };
  void (async () => {
    for await (const chunk of res.body as any) s.text += Buffer.from(chunk).toString();
  })().catch(() => undefined).finally(() => (s.ended = true));
  return s;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean, what: string) {
  for (let i = 0; i < 100; i++) {
    if (ok()) return;
    await wait(50);
  }
  assert.fail(what);
}
const addClient = (who: string, tab?: string) => call(who, 'POST', '/clients/createClient', { name: 'Client', shortCode: randomBytes(4).toString('hex').toUpperCase() }, tab);

before(async () => {
  await new Promise<void>((r) => realtime.listen(0, '127.0.0.1', r));
  process.env.SUPABASE_URL = process.env.LIVE_TEST_URL ?? `http://127.0.0.1:${(realtime.address() as AddressInfo).port}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.LIVE_TEST_KEY ?? KEY;
  process.env.FILE_ENCRYPTION_KEY = randomBytes(32).toString('hex');
  app = await createApp();
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api`;
  assert.equal(await app.get(SystemPrisma).user.count(), 0, 'Use an empty throwaway database.');
  assert.equal((await call('ann', 'POST', '/auth/signup', { username: 'ann', email: 'ann@example.com', password: PASSWORD })).status, 201);
  const invite = await call('ann', 'POST', '/organization/inviteMember', { role: 'member' });
  assert.equal((await call('ben', 'POST', '/auth/acceptInvite', { username: 'ben', email: 'ben@example.com', password: PASSWORD, token: invite.data.token })).status, 201);
  // A second company, as an older instance can have.
  const system = app.get(SystemPrisma);
  const other = await system.organization.create({ data: { name: 'Other company' } });
  const { passwordHash } = await system.user.findUniqueOrThrow({ where: { username: 'ann' } });
  await system.user.create({ data: { username: 'eve', email: 'eve@example.com', passwordHash, role: 'owner', organizationId: other.id } });
  assert.equal((await call('eve', 'POST', '/auth/login', { identifier: 'eve', password: PASSWORD })).status, 200);
  await wait(1000);
});

after(async () => {
  await app?.close();
  realtime.close();
  for (const s of sockets) s.destroy();
});

test('a change reaches the company’s other tabs, not another company or the tab that made it', async () => {
  const [ann, ben, eve] = await Promise.all([listen('ann', 'ann-1'), listen('ben', 'ben-1'), listen('eve', 'eve-1')]);
  assert.deepEqual([ann.status, ann.type], [200, 'text/event-stream']);
  assert.equal((await addClient('ann', 'ann-1')).status, 201);
  await until(() => ben.notices() === 1, 'the colleague is told');
  await wait(300);
  assert.deepEqual([ann.notices(), eve.notices()], [0, 0]);
  if (!process.env.LIVE_TEST_URL) assert.equal(sent.length > 0 && sent.every((s) => /^\{"organizationId":"[^"]+","tab":("[^"]+"|null)\}$/.test(s)), true, 'a notice holds no data');
  assert.equal(ben.text.replace('retry: 3000\n\n', '').replace('data: changed\n\n', ''), '');

  await addClient('eve', 'eve-1');
  await wait(300);
  assert.deepEqual([ann.notices(), ben.notices()], [0, 1]);
  [ann, ben, eve].forEach((s) => s.stop());
});

test('reads, failed writes, sign-ins and checks send nothing; a request for an account does', async () => {
  const ann = await listen('ann', 'ann-2');
  await call('ben', 'GET', '/clients/listClients');
  assert.equal((await call('ben', 'POST', '/clients/createClient', {})).status, 400);
  await call('ben', 'PATCH', '/profile/updateProfile', { jobTitle: 'Tester' });
  await call('ben', 'POST', '/cvss/calculateScore', { vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H' });
  await call('again', 'POST', '/auth/login', { identifier: 'ben', password: PASSWORD });
  await wait(400);
  assert.equal(ann.notices(), 0);
  assert.equal((await call('new', 'POST', '/auth/requestAccount', { username: 'cat', email: 'cat@example.com', password: PASSWORD })).status, 202);
  await until(() => ann.notices() === 1, 'the owner sees the request arrive');
  ann.stop();
});

test('only a signed-in browser can listen, and a session that ends closes its stream', async () => {
  assert.equal((await listen('nobody', 'n')).status, 401);
  const made = await call('ann', 'POST', '/auth/createApiToken', { name: 'agent', scope: 'write', password: PASSWORD });
  const token = made.data?.token;
  assert.ok(token);
  assert.equal((await fetch(`${base}/live/listenForChanges`, { headers: { authorization: `Bearer ${token}` } })).status, 403);

  const ben = await listen('ben', 'ben-3');
  await app.get(LiveService).check();
  await until(() => ben.text.includes(': still here'), 'an open session stays');
  await call('ben', 'POST', '/auth/logout');
  await app.get(LiveService).check();
  await until(() => ben.ended, 'the stream closes');
});

test('while Supabase Realtime is down notices still arrive, and it reconnects', { skip: !!process.env.LIVE_TEST_URL }, async () => {
  const [one, two] = await Promise.all([listen('ann', 'one'), listen('ann', 'two')]);
  down = true;
  for (const s of sockets) s.destroy();
  await until(() => two.notices() === 1, 'what may have been lost is loaded again');
  const before = sent.length;
  await addClient('ann', 'one');
  await until(() => two.notices() === 2, 'told directly');
  assert.equal(sent.length, before);
  down = false;
  await until(() => two.notices() === 3, 'told once more when it is back');
  await addClient('ann', 'one');
  await until(() => two.notices() === 4 && sent.length === before + 1, 'over Realtime again');
  one.stop();
  two.stop();
});
