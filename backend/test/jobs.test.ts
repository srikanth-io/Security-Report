import './no-supabase';
// Background jobs (deploy/supabase-jobs.sql): email retries and the hourly
// clean-up. Needs a database that file was run on; skipped otherwise.
import { createServer, type Server } from 'node:net';
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { MailQueue } from '../src/modules/mail/mail-queue';
import { MailService } from '../src/modules/mail/mail.service';
import { SystemPrisma } from '../src/prisma/prisma.service';

process.env.MAIL_FROM = 'App <app@example.test>';
process.env.FILE_ENCRYPTION_KEY = 'ab'.repeat(32);

/** A mail server that takes a message, or answers the recipient with `refusal`. */
let refusal: string | null = null;
let inbox: string[] = [];
const smtp: Server = createServer((socket) => {
  let body: string | null = null;
  let pending = '';
  socket.on('error', () => {});
  socket.write('220 test\r\n');
  socket.on('data', (chunk) => {
    pending += chunk;
    for (let end; (end = pending.indexOf('\r\n')) >= 0; pending = pending.slice(end + 2)) {
      const line = pending.slice(0, end);
      if (body !== null) {
        if (line !== '.') body += `${line}\n`;
        else {
          inbox.push(body);
          body = null;
          socket.write('250 taken\r\n');
        }
      } else if (/^DATA/i.test(line)) {
        body = '';
        socket.write('354 go on\r\n');
      } else if (/^RCPT/i.test(line) && refusal) socket.write(`${refusal}\r\n`);
      else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n');
      else socket.write('250 ok\r\n');
    }
  });
});

const db = new SystemPrisma();
let mail: MailService;
let ready = false;
const rows = () => db.$queryRaw<{ message: { sealed: string }; read_ct: number; wait: number }[]>`
  SELECT message, read_ct, extract(epoch FROM vt - clock_timestamp())::int AS wait FROM pgmq.q_mail_retry`;
const makeDue = () => db.$executeRaw`UPDATE pgmq.q_mail_retry SET vt = clock_timestamp()`;
const invite = () => mail.sendInvite('new@example.test', { company: 'Acme', role: 'member', acceptUrl: 'http://app.test/join#secret-token' });

before(async () => {
  await db.$connect();
  const [{ q }] = await db.$queryRaw<{ q: string | null }[]>`SELECT to_regclass('pgmq.q_mail_retry')::text AS q`;
  ready = !!q;
  await new Promise<void>((done) => smtp.listen(0, '127.0.0.1', done));
  process.env.SMTP_URL = `smtp://127.0.0.1:${(smtp.address() as { port: number }).port}`;
  mail = new MailService(new MailQueue(db));
});
beforeEach(async () => {
  refusal = null;
  inbox = [];
  if (ready) await db.$executeRaw`DELETE FROM pgmq.q_mail_retry`;
});
after(async () => {
  smtp.close();
  await db.$disconnect();
});

test('an email that fails is kept encrypted, waits longer each time and is sent once', async (t) => {
  if (!ready) return t.skip('run deploy/supabase-jobs.sql on this database first');
  refusal = '451 try later';
  assert.equal(await invite(), false);
  let kept = await rows();
  assert.equal(kept.length, 1);
  assert.ok(!JSON.stringify(kept).includes('secret-token') && !Buffer.from(kept[0].message.sealed, 'base64').includes('secret-token'));

  // Not due yet.
  await mail.retryFailed();
  assert.equal((await rows())[0].read_ct, 0);

  await makeDue();
  await mail.retryFailed();
  const first = (await rows())[0];
  await makeDue();
  await mail.retryFailed();
  kept = await rows();
  assert.ok(first.wait > 40 && kept[0].wait > first.wait, `${first.wait} then ${kept[0].wait}`);

  // A new process, as after a restart.
  refusal = null;
  await makeDue();
  await new MailService(new MailQueue(db)).retryFailed();
  assert.equal(inbox.length, 1);
  assert.match(inbox[0], /secret-token/);
  assert.equal((await rows()).length, 0);
  await mail.retryFailed();
  assert.equal(inbox.length, 1);
});

test('two backends at once send a kept email once', async (t) => {
  if (!ready) return t.skip();
  refusal = '451 try later';
  await invite();
  refusal = null;
  await makeDue();
  await Promise.all([mail.retryFailed(), new MailService(new MailQueue(db)).retryFailed()]);
  assert.equal(inbox.length, 1);
});

test('an address the server refuses is not tried again, and an old email is given up', async (t) => {
  if (!ready) return t.skip();
  refusal = '550 no such person';
  assert.equal(await invite(), false);
  assert.equal((await rows()).length, 0);

  refusal = '451 try later';
  await invite();
  await db.$executeRaw`UPDATE pgmq.q_mail_retry SET vt = clock_timestamp(), enqueued_at = now() - interval '25 hours'`;
  await mail.retryFailed();
  assert.equal((await rows()).length, 0);
});

test('an email kept with another key is dropped and does not block the rest', async (t) => {
  if (!ready) return t.skip();
  refusal = '451 try later';
  await invite();
  await db.$executeRaw`UPDATE pgmq.q_mail_retry SET message = '{"sealed":"AAAA"}'`;
  await invite();
  refusal = null;
  await makeDue();
  await mail.retryFailed();
  assert.equal(inbox.length, 1);
  assert.equal((await rows()).length, 0);
});

test('without the queue a failed email is still only false', async () => {
  refusal = '451 try later';
  const broken = { $queryRaw: () => Promise.reject(new Error('schema "pgmq" does not exist')) } as unknown as SystemPrisma;
  const service = new MailService(new MailQueue(broken));
  assert.equal(await service.sendInvite('a@example.test', { company: 'A', role: 'member', acceptUrl: 'x' }), false);
  await service.retryFailed();
});

test('the clean-up removes only what has expired', async (t) => {
  if (!ready) return t.skip();
  const past = new Date(Date.now() - 60_000);
  const soon = new Date(Date.now() + 3600_000);
  const org = await db.organization.create({ data: { name: 'Clean Co' } });
  const user = await db.user.create({ data: { username: `clean-${Date.now()}`, passwordHash: 'x', role: 'member', organizationId: org.id } });
  for (const [id, expiresAt] of [['old', past], ['live', soon]] as const) {
    await db.session.create({ data: { id: `s-${id}`, userId: user.id, expiresAt } });
    await db.invite.create({ data: { id: `i-${id}`, tokenHash: `h-${id}`, role: 'member', organizationId: org.id, expiresAt } });
    await db.accountRequest.create({
      data: { id: `r-${id}`, username: `r-${id}`, email: `${id}@example.test`, passwordHash: 'x', organizationId: org.id, createdAt: new Date(Date.now() - (id === 'old' ? 31 : 29) * 86400_000) },
    });
  }
  await db.$executeRaw`SELECT jobs.clean_up()`;
  assert.deepEqual((await db.session.findMany({ where: { userId: user.id } })).map((r) => r.id), ['s-live']);
  assert.deepEqual((await db.invite.findMany({ where: { organizationId: org.id } })).map((r) => r.id), ['i-live']);
  assert.deepEqual((await db.accountRequest.findMany({ where: { organizationId: org.id } })).map((r) => r.id), ['r-live']);
});
