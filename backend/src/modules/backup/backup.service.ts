import { createReadStream, createWriteStream, existsSync, promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as crypto from 'node:crypto';
import * as zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { spawn } from 'node:child_process';
import { Injectable } from '@nestjs/common';
import { DATA_DIR } from '../../common/paths';
import { deriveKey, MAGIC, VERSION } from './backup-archive';

// Name of the Postgres container started by Backend/docker-compose.yml.
const DB_CONTAINER = process.env.SECURITY_REPORT_DB_CONTAINER ?? 'security-report-db';

/**
 * Backup: produce a gzipped tar of a PostgreSQL dump + evidence + issued PDFs, encrypt
 * it with AES-256-GCM, write to `data/backups/`, return the filename and
 * SHA-256 of the ciphertext. The key is derived from a passphrase the caller
 * supplies in the request body (never stored). Decrypting without the same
 * passphrase is infeasible.
 *
 * CLAUDE.md §14: "Backups are an encrypted archive of SQLite + evidence +
 * issued PDFs." The passphrase model keeps the key out of the DB and off
 * the disk - the tester remembers it or writes it in a password manager.
 */
@Injectable()
export class BackupService {
  /** Default folder for archives: the user's Downloads folder on a PC, the data volume in the container. */
  defaultDir(): string {
    const downloads = path.join(os.homedir(), 'Downloads');
    return !process.env.SECURITY_REPORT_DATA_DIR && existsSync(downloads) ? downloads : path.join(DATA_DIR, 'backups');
  }

  async create(passphrase: string, outDir?: string) {
    if (!passphrase || passphrase.length < 12) {
      throw new Error('BACKUP_WEAK_PASSPHRASE');
    }

    const dataDir = DATA_DIR;
    const backupsDir = outDir ?? path.join(dataDir, 'backups');
    await fs.mkdir(backupsDir, { recursive: true, mode: 0o700 });

    const now = new Date().toISOString().replace(/[:.]/g, '-');
    const basename = `security-report-backup-${now}`;
    const tarPath = path.join(backupsDir, `${basename}.tar`);
    const outPath = path.join(backupsDir, `${basename}.tar.gz.enc`);

    // Build a tar deterministically from a manifest so we don't shell out to
    // the host's tar (not everywhere on Windows) and so empty subdirs don't
    // fail the archive.
    const files: { abs: string; rel: string }[] = [];
    // The database lives in Postgres, so take a logical dump from inside the
    // container. The dump is a temp file that is removed after archiving.
    const dumpPath = path.join(backupsDir, `${basename}.sql`);
    try {
      await dumpDatabase(dumpPath);
      files.push({ abs: dumpPath, rel: 'db/security-report.sql' });
      await collectDir(path.join(dataDir, 'evidence'), 'evidence', files);
      await collectDir(path.join(dataDir, 'pdfs'), 'pdfs', files);
      await collectDir(path.join(dataDir, 'avatars'), 'avatars', files);

      await writeUstarArchive(tarPath, files);
      try {
        return await this.encryptAndFinalize(tarPath, outPath, passphrase, files.length);
      } finally {
        // Always clean the plaintext tar, even if encryption threw.
        await fs.unlink(tarPath).catch(() => {});
      }
    } finally {
      await fs.unlink(dumpPath).catch(() => {});
    }
  }

  private async encryptAndFinalize(
    tarPath: string,
    outPath: string,
    passphrase: string,
    fileCount: number,
  ) {
    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const key = deriveKey(passphrase, salt);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const out = createWriteStream(outPath, { mode: 0o600 });
    // Header: magic(4) | version(1) | salt(16) | iv(12) = 33 bytes, then
    // ciphertext stream, then 16-byte GCM tag. The tag goes at the END so
    // decryption can stream too.
    out.write(Buffer.concat([
      MAGIC,
      Buffer.from([VERSION]),
      salt,
      iv,
    ]));
    const gzip = zlib.createGzip();
    await pipeline(createReadStream(tarPath), gzip, cipher, async function* (src) {
      for await (const chunk of src) yield chunk;
    }, out);
    const tag = cipher.getAuthTag();
    await fs.appendFile(outPath, tag);

    const sha = crypto.createHash('sha256');
    for await (const c of createReadStream(outPath)) sha.update(c);
    const sha256 = sha.digest('hex');
    const stat = await fs.stat(outPath);

    return {
      filename: path.basename(outPath),
      path: outPath,
      bytes: stat.size,
      sha256,
      files: fileCount,
    };
  }

}

/**
 * Runs pg_dump and writes the SQL to outPath. In the container the client is
 * installed next to the API (PG_DUMP names it) and connects over the network;
 * on a developer's PC it runs inside the database container. Either way the
 * password never appears on a command line or in a log.
 */
function dumpDatabase(outPath: string): Promise<void> {
  const options = '--no-owner --no-privileges --clean --if-exists';
  return new Promise<void>((resolve, reject) => {
    const out = createWriteStream(outPath, { mode: 0o600 });
    const direct = process.env.PG_DUMP;
    const child = direct
      ? spawn(direct, options.split(' '), { env: { ...process.env, ...connectionEnv() } })
      : spawn('docker', ['exec', DB_CONTAINER, 'sh', '-c', `pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" ${options}`], {
          windowsHide: true,
        });
    let stderr = '';
    child.stdout.pipe(out);
    child.stderr.on('data', (d) => (stderr += d.toString()));
    child.on('error', (err) => {
      out.destroy();
      reject(new Error(`BACKUP_DB_DUMP_FAILED: ${err.message}`));
    });
    child.on('close', (code) => {
      out.end(() => {
        if (code === 0) resolve();
        else reject(new Error(`BACKUP_DB_DUMP_FAILED: pg_dump exited ${code}: ${stderr.trim().slice(0, 300)}`));
      });
    });
  });
}

/** DATABASE_URL as the environment variables the Postgres tools read. */
function connectionEnv() {
  const url = new URL(process.env.DATABASE_URL!);
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: url.pathname.slice(1),
  };
}

async function collectDir(absDir: string, relPrefix: string, out: { abs: string; rel: string }[]) {
  try {
    const entries = await fs.readdir(absDir, { withFileTypes: true });
    for (const e of entries) {
      const abs = path.join(absDir, e.name);
      const rel = `${relPrefix}/${e.name}`;
      if (e.isFile()) out.push({ abs, rel });
      else if (e.isDirectory()) await collectDir(abs, rel, out);
    }
  } catch {
    // missing dir: skip
  }
}

/**
 * Minimal POSIX ustar writer. One pass per file: 512-byte header, file bytes,
 * zero-padding to 512, then two zero blocks at the end. Good enough for the
 * backup use case; we never need to read these back with the browser's tar
 * reader.
 */
async function writeUstarArchive(outPath: string, files: { abs: string; rel: string }[]) {
  const sink = createWriteStream(outPath);
  const write = (buf: Buffer) =>
    new Promise<void>((res, rej) => {
      if (sink.write(buf)) res();
      else sink.once('drain', res);
      sink.once('error', rej);
    });

  for (const f of files) {
    const st = await fs.stat(f.abs);
    const header = Buffer.alloc(512);
    writeString(header, 0, f.rel.slice(-100), 100);
    writeOctal(header, 100, 0o600, 8);
    writeOctal(header, 108, 0, 8);
    writeOctal(header, 116, 0, 8);
    writeOctal(header, 124, st.size, 12);
    writeOctal(header, 136, Math.floor(st.mtimeMs / 1000), 12);
    header.write('        ', 148, 8, 'ascii');
    header[156] = 0x30; // '0' = regular file
    writeString(header, 257, 'ustar', 6);
    writeString(header, 263, '00', 2);
    const sum = header.reduce((s, b) => s + b, 0);
    writeOctal(header, 148, sum, 7);
    header[155] = 0x20;
    await write(header);

    let written = 0;
    for await (const chunk of createReadStream(f.abs)) {
      await write(chunk as Buffer);
      written += (chunk as Buffer).length;
    }
    const pad = (512 - (written % 512)) % 512;
    if (pad) await write(Buffer.alloc(pad));
  }
  await write(Buffer.alloc(1024));
  await new Promise<void>((res, rej) => {
    sink.end((err?: Error | null) => (err ? rej(err) : res()));
  });
}

function writeString(buf: Buffer, offset: number, s: string, len: number) {
  buf.write(s.padEnd(len, '\0'), offset, len, 'ascii');
}

function writeOctal(buf: Buffer, offset: number, n: number, len: number) {
  const s = n.toString(8).padStart(len - 1, '0') + '\0';
  buf.write(s, offset, len, 'ascii');
}
