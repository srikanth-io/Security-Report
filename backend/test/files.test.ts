/**
 * Proves that stored files are encrypted before they leave the API, stay inside
 * their company, and come back from a backup. Uses a stand-in for Supabase
 * Storage, so it needs only an empty throwaway database with the migrations:
 *   DATABASE_URL=postgresql://… pnpm --filter @security-report/api test:files
 * It refuses to run on a database that already has accounts.
 */
import './no-supabase';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import { createApp } from '../src/create-app';
import { runAsCompany } from '../src/prisma/company-context';
import { SystemPrisma } from '../src/prisma/prisma.service';
import { BackupService } from '../src/modules/backup/backup.service';
import { extractBackup } from '../src/modules/backup/backup-archive';
import { restoreFiles } from '../src/modules/backup/restore-files';
import { FileBlobService, sha256Of } from '../src/modules/files/file-blob.service';
import { decryptFile, encryptFile, FileStorage } from '../src/modules/files/file-storage';

const SECRET = Buffer.from('UNPATCHED-CLIENT-SECRET '.repeat(40));
const PASSPHRASE = randomBytes(18).toString('base64url');
const newKey = () => randomBytes(32).toString('hex');

/** The part of the Storage API the app uses, kept in memory. */
class FakeStorage {
  objects = new Map<string, Buffer>();
  bucket: { public: boolean } | null = null;
  down = false;
  server: Server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = Buffer.concat(chunks);
    const answer = (status: number, data: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
    if (this.down) return answer(503, { message: 'down' });
    if (req.headers.authorization !== 'Bearer service') return answer(403, { error: 'Unauthorized' });
    const url = req.url!.replace('/storage/v1/', '');
    const missing = () => answer(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    if (url === 'bucket/files') return this.bucket ? answer(200, this.bucket) : answer(400, { statusCode: '404', error: 'Bucket not found' });
    if (url === 'bucket') return (this.bucket = JSON.parse(body.toString())), answer(200, {});
    if (req.method === 'DELETE') return JSON.parse(body.toString()).prefixes.forEach((p: string) => this.objects.delete(p)), answer(200, []);
    const key = url.replace(/^object\/(authenticated\/)?files\//, '');
    if (req.method === 'POST') return this.objects.set(key, body), answer(200, {});
    const found = this.objects.get(key);
    return found ? res.writeHead(200).end(found) : missing();
  });
  async start() {
    await new Promise<void>((r) => this.server.listen(0, '127.0.0.1', r));
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }
}

const fake = new FakeStorage();
let app: INestApplication;
let system: SystemPrisma;
let blobs: FileBlobService;
let alpha: string;
let beta: string;
const as = <T>(organizationId: string, fn: () => Promise<T>) => runAsCompany({ organizationId, isHost: false }, fn);

before(async () => {
  process.env.SUPABASE_URL = await fake.start();
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
  process.env.FILE_ENCRYPTION_KEY = newKey();
  app = await createApp();
  await app.init();
  system = app.get(SystemPrisma);
  blobs = app.get(FileBlobService);
  assert.equal(await system.user.count(), 0, 'Use an empty throwaway database.');
  [alpha, beta] = await Promise.all(['Alpha', 'Beta'].map(async (name) => (await system.organization.create({ data: { name } })).id)) as [string, string];
});

after(async () => {
  await app?.close();
  fake.server.close();
});

test('a stored file is encrypted, in a private bucket, and not in the database', async () => {
  const { id } = await as(alpha, () => blobs.put('evidence', 'image/png', SECRET));
  const row = await system.fileBlob.findUniqueOrThrow({ where: { id } });
  assert.equal(row.data, null);
  assert.equal(row.storagePath, `${alpha}/${id}`);
  assert.equal(fake.bucket?.public, false);
  const sealed = fake.objects.get(row.storagePath!)!;
  assert.ok(!sealed.includes('UNPATCHED'));
  assert.deepEqual((await as(alpha, () => blobs.get(id)))!.buffer, SECRET);
  assert.equal(await as(beta, () => blobs.get(id)), null, 'another company cannot read it');
  await as(beta, () => blobs.remove([id]));
  assert.ok(fake.objects.has(row.storagePath!), 'another company cannot delete it');
});

test('a changed, swapped or wrongly keyed object is not accepted', () => {
  const key = randomBytes(32);
  const sealed = encryptFile(key, 'a/1', SECRET);
  assert.deepEqual(decryptFile(key, 'a/1', sealed), SECRET);
  const changed = Buffer.from(sealed);
  changed[40]! ^= 1;
  assert.throws(() => decryptFile(key, 'a/1', changed));
  assert.throws(() => decryptFile(key, 'a/2', sealed));
  assert.throws(() => decryptFile(randomBytes(32), 'a/1', sealed));
});

test('an outage is reported as an outage, a lost object as broken', async () => {
  const { id } = await as(alpha, () => blobs.put('logo', 'image/png', SECRET));
  fake.down = true;
  await assert.rejects(as(alpha, () => blobs.get(id)), /FILES_UNAVAILABLE/);
  await assert.rejects(as(alpha, () => blobs.put('logo', 'image/png', SECRET)), /FILES_UNAVAILABLE/);
  fake.down = false;
  assert.equal((await as(alpha, () => blobs.broken([id]))).size, 0);
  fake.objects.delete(`${alpha}/${id}`);
  assert.deepEqual([...(await as(alpha, () => blobs.broken([id])))], [id]);
  await as(alpha, () => blobs.remove([id]));
});

test('files kept in the database move to Storage once, unchanged', async () => {
  const row = await system.fileBlob.create({
    data: { kind: 'evidence', mime: 'image/png', size: SECRET.length, sha256: sha256Of(SECRET), data: SECRET.toString('base64'), organizationId: beta },
  });
  const damaged = await system.fileBlob.create({
    data: { kind: 'evidence', mime: 'image/png', size: 1, sha256: 'x', data: 'AAAA', organizationId: beta },
  });
  assert.equal(await blobs.moveToStorage(), 1);
  assert.equal(await blobs.moveToStorage(), 0);
  assert.deepEqual((await as(beta, () => blobs.get(row.id)))!.buffer, SECRET);
  assert.equal((await system.fileBlob.findUniqueOrThrow({ where: { id: damaged.id } })).data, 'AAAA');
  await system.fileBlob.delete({ where: { id: damaged.id } });
});

test('deleting a file deletes its object', async () => {
  const { id } = await as(alpha, () => blobs.put('document', 'application/pdf', SECRET));
  await as(alpha, () => blobs.remove([id, null]));
  assert.ok(!fake.objects.has(`${alpha}/${id}`));
});

test('a backup holds every file and restores under a new key', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'backup-test-'));
  const other = new FakeStorage();
  try {
    const { path: archive } = await app.get(BackupService).create(PASSPHRASE, dir);
    const out = path.join(dir, 'out');
    mkdirSync(out);
    const names = (await extractBackup(archive, out, PASSPHRASE)).map((f) => path.basename(f));
    assert.ok(names.includes('security-report.sql') && names.includes('files.key'));

    const storage = new FileStorage(await other.start(), 'service', randomBytes(32));
    assert.equal(await restoreFiles(out, storage), fake.objects.size);
    for (const p of fake.objects.keys()) assert.deepEqual(await storage.get(p), SECRET);
  } finally {
    other.server.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
