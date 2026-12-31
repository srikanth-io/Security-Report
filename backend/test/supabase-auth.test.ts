/**
 * Proves that Supabase Auth checks passwords, and that sign-in still works when
 * it is down, new or restored from a backup. Needs an empty throwaway database
 * and a throwaway Supabase Auth (never the real one: accounts are deleted):
 *   DATABASE_URL=… GOTRUE_TEST_URL=http://127.0.0.1:9998 GOTRUE_TEST_JWT_SECRET=… \
 *     pnpm --filter @security-report/api test:auth
 */
import './no-supabase';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import * as argon2 from 'argon2';
import { createApp } from '../src/create-app';
import { SystemPrisma } from '../src/prisma/prisma.service';
import { SupabaseAuth } from '../src/modules/identity/supabase-auth';

const target = process.env.GOTRUE_TEST_URL!;
const newPassword = () => `Aut-${randomBytes(9).toString('base64url')}-7a`;
let password = newPassword();
let email = 'first@example.com';

/** Stands in for the gateway: adds the /auth/v1 prefix, and can go down. */
let down = false;
const seen: string[] = [];
const gateway = createServer(async (req, res) => {
  if (down) return req.socket.destroy();
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const path = req.url!.replace('/auth/v1', '');
  seen.push(`${req.method} ${path.split('?')[0]}`);
  const answer = await fetch(target + path, {
    method: req.method,
    headers: { 'content-type': 'application/json', ...(req.headers.authorization ? { authorization: req.headers.authorization } : {}) },
    body: chunks.length ? Buffer.concat(chunks) : undefined,
  });
  res.writeHead(answer.status, { 'content-type': 'application/json' }).end(Buffer.from(await answer.arrayBuffer()));
});

let app: INestApplication;
let base: string;
let system: SystemPrisma;
let auth: SupabaseAuth;
let cookie = '';

async function call(method: string, url: string, body?: unknown, as = cookie) {
  const res = await fetch(base + url, { method, headers: { 'content-type': 'application/json', cookie: as }, body: body ? JSON.stringify(body) : undefined });
  const json: any = await res.json().catch(() => null);
  return { status: res.status, data: json?.rObj, code: json?.rMsg?.[0], cookie: res.headers.getSetCookie()[0]?.split(';')[0] ?? '' };
}
const login = (pw = password, identifier = 'first') => call('POST', '/auth/login', { identifier, password: pw }, '');
const user = () => system.user.findUniqueOrThrow({ where: { username: 'first' } });
/** Failed sign-ins count towards the lockout, which is not under test here. */
const unlock = () => system.user.updateMany({ data: { failedLoginAttempts: 0, lockedUntil: null } });

before(async () => {
  assert.ok(target && !/:8000/.test(target), 'Set GOTRUE_TEST_URL to a throwaway Supabase Auth.');
  await new Promise<void>((r) => gateway.listen(0, '127.0.0.1', r));
  const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ role: 'service_role', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = `${head}.${createHmac('sha256', process.env.GOTRUE_TEST_JWT_SECRET!).update(head).digest('base64url')}`;
  process.env.SUPABASE_URL = `http://127.0.0.1:${(gateway.address() as AddressInfo).port}`;
  process.env.FILE_ENCRYPTION_KEY = randomBytes(32).toString('hex');
  process.env.SUPABASE_AUTH = 'on';
  auth = SupabaseAuth.fromEnv()!;
  app = await createApp();
  await app.listen(0, '127.0.0.1');
  base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api`;
  system = app.get(SystemPrisma);
  assert.equal(await system.user.count(), 0, 'Use an empty throwaway database.');
});

after(async () => {
  await app?.close();
  gateway.close();
});

test('an account needs an email, and signing up adds it to Supabase Auth', async () => {
  assert.equal((await call('POST', '/auth/signup', { username: 'first', password })).status, 400);
  const made = await call('POST', '/auth/signup', { username: 'first', password, email });
  assert.equal(made.status, 201);
  cookie = made.cookie;
  assert.equal(await auth.findByEmail(email), (await user()).authId);
});

test('Supabase Auth decides whether a password is right', async () => {
  // Only the copy here is changed, so a sign-in that works was checked there.
  const { passwordHash } = await user();
  await system.user.updateMany({ data: { passwordHash: await argon2.hash('something else') } });
  seen.length = 0;
  assert.equal((await login()).status, 200);
  assert.ok(seen.includes('POST /token') && seen.includes('POST /logout'), 'no Supabase session is left behind');
  assert.equal((await login('something else')).code, 'AUTH_INVALID_CREDENTIALS');
  assert.equal((await login(password, email)).status, 200);
  await system.user.updateMany({ data: { passwordHash } });
  await unlock();
});

test('when Supabase Auth is down the right password still works and nothing else changes', async () => {
  down = true;
  assert.equal((await login()).status, 200);
  assert.equal((await login('wrong')).code, 'AUTH_INVALID_CREDENTIALS');
  const before = await user();
  assert.equal((await call('POST', '/auth/changePassword', { currentPassword: password, password: newPassword() })).code, 'AUTH_UNAVAILABLE');
  assert.equal((await call('PATCH', '/profile/updateProfile', { email: 'other@example.com' })).code, 'AUTH_UNAVAILABLE');
  assert.equal((await call('POST', '/auth/startPasskeyLogin', {})).code, 'AUTH_UNAVAILABLE');
  assert.equal((await call('GET', '/auth/getCurrentUser')).status, 200);
  const now = await user();
  assert.deepEqual([now.passwordHash, now.email], [before.passwordHash, before.email]);
  down = false;
  await unlock();
});

test('a new password and a new email reach Supabase Auth', async () => {
  const old = password;
  password = newPassword();
  assert.equal((await call('POST', '/auth/changePassword', { currentPassword: old, password })).status, 200);
  assert.equal((await call('PATCH', '/profile/updateProfile', { email: 'Second@example.com' })).status, 200);
  assert.equal((await call('PATCH', '/profile/updateProfile', { email: null })).status, 400);
  email = 'second@example.com';
  const { authId, passwordHash } = await user();
  assert.equal(await auth.checkPassword(email, password), authId);
  assert.equal(await auth.checkPassword(email, old), null);
  assert.ok(await argon2.verify(passwordHash, password), 'the fallback has it too');
  assert.equal((await login()).status, 200);
  assert.equal((await call('POST', '/auth/changePassword', { currentPassword: password, password: `${password}${'x'.repeat(60)}` })).status, 400);
});

test('a restored backup and a password set on the server link again', async () => {
  // Restored where Supabase Auth has never seen this person.
  const first = (await user()).authId!;
  await auth.remove(first);
  assert.equal((await login()).status, 200);
  const second = (await user()).authId!;
  assert.ok(second && second !== first);

  // What account:reset-password does: Supabase Auth still has the old password.
  const old = password;
  password = newPassword();
  await system.user.updateMany({ data: { passwordHash: await argon2.hash(password, { type: argon2.argon2id }), authId: null } });
  assert.equal((await login(old)).code, 'AUTH_INVALID_CREDENTIALS');
  assert.equal((await login()).status, 200);
  assert.equal(await auth.checkPassword(email, old), null);
  assert.equal(await auth.checkPassword(email, password), (await user()).authId);
});

test('deleting the account deletes it in Supabase Auth', async () => {
  const signedIn = await login();
  assert.equal((await call('POST', '/auth/deleteAccount', { password, confirm: 'DELETE' }, signedIn.cookie)).status, 200);
  assert.equal(await auth.findByEmail(email), null);
});
