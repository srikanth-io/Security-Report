import { createReadStream, createWriteStream, promises as fs } from 'node:fs';
import * as crypto from 'node:crypto';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { isInside } from '../../common/paths';

// Archive layout: magic(4) | version(1) | salt(16) | iv(12), then the encrypted
// gzipped tar, then the 16-byte GCM tag.
export const MAGIC = Buffer.from('VPTB', 'ascii');
export const VERSION = 1;
/** Where the files of Supabase Storage are in the archive, and the key they are encrypted with. */
export const STORED_DIR = 'files';
export const STORED_KEY = 'files.key';
const HEADER = 33;
const TAG = 16;

export function deriveKey(passphrase: string, salt: Buffer) {
  return crypto.scryptSync(passphrase, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
}

/** Decrypts an archive into `outDir`; returns the files written. Fails on a wrong passphrase or any change. */
export async function extractBackup(archive: string, outDir: string, passphrase: string): Promise<string[]> {
  const { size } = await fs.stat(archive);
  const fh = await fs.open(archive, 'r');
  const header = Buffer.alloc(HEADER);
  const tag = Buffer.alloc(TAG);
  try {
    await fh.read(header, 0, HEADER, 0);
    if (size < HEADER + TAG || !header.subarray(0, 4).equals(MAGIC) || header[4] !== VERSION) {
      throw new Error('This is not a backup archive.');
    }
    await fh.read(tag, 0, TAG, size - TAG);
  } finally {
    await fh.close();
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', deriveKey(passphrase, header.subarray(5, 21)), header.subarray(21, 33));
  decipher.setAuthTag(tag);

  const tar = path.join(outDir, 'archive.tar');
  try {
    await pipeline(createReadStream(archive, { start: HEADER, end: size - TAG - 1 }), decipher, zlib.createGunzip(), createWriteStream(tar, { mode: 0o600 }));
    return await untar(tar, outDir);
  } catch (err: any) {
    if (/authenticate|bad decrypt|header check|incorrect|invalid/i.test(String(err?.message))) {
      throw new Error('Wrong passphrase, or the archive is damaged.');
    }
    throw err;
  } finally {
    await fs.unlink(tar).catch(() => undefined);
  }
}

/** Reads the plain ustar files BackupService writes. */
async function untar(tar: string, outDir: string): Promise<string[]> {
  const files: string[] = [];
  const fh = await fs.open(tar, 'r');
  try {
    const block = Buffer.alloc(512);
    for (let pos = 0; ; ) {
      const { bytesRead } = await fh.read(block, 0, 512, pos);
      if (bytesRead < 512 || block[0] === 0) return files;
      const text = (from: number, len: number) => block.toString('ascii', from, from + len).replace(/\0.*$/s, '').trim();
      const target = path.resolve(outDir, text(0, 100));
      if (!isInside(outDir, target)) throw new Error('The archive names a file outside the folder.');
      const size = Number.parseInt(text(124, 12), 8);
      pos += 512;
      await fs.mkdir(path.dirname(target), { recursive: true });
      if (size > 0) {
        await pipeline(createReadStream(tar, { start: pos, end: pos + size - 1 }), createWriteStream(target, { mode: 0o600 }));
      } else {
        await fs.writeFile(target, '');
      }
      files.push(target);
      pos += Math.ceil(size / 512) * 512;
    }
  } finally {
    await fh.close();
  }
}
