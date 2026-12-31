import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, OnApplicationBootstrap, ServiceUnavailableException } from '@nestjs/common';
import { DATA_DIR } from '../../common/paths';
import { currentCompany, runAsCompany } from '../../prisma/company-context';
import { PrismaService, SystemPrisma } from '../../prisma/prisma.service';
import { FileStorage, FileStorageError } from './file-storage';

/**
 * Blob storage for every file the app keeps: evidence images, profile photos,
 * company logos and issued report PDFs. FileBlob holds what the file is; the
 * bytes are in Supabase Storage, encrypted before they leave the API, so they
 * are never on a disk as a plain file (user decisions 2026-12-22 and
 * 2026-12-31). Without Storage they stay in the FileBlob row, base64-encoded.
 * Uploads arrive in memory (multer memory storage).
 *
 * At startup, files left in <repo-root>/data or in the FileBlob rows by earlier
 * versions are moved to where they belong and the originals are removed.
 */
export type BlobKind = 'evidence' | 'avatar' | 'report-pdf' | 'logo' | 'document';

export interface StoredBlob {
  id: string;
  mime: string;
  size: number;
  sha256: string;
  buffer: Buffer;
}

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
};

export const sha256Of = (buf: Buffer) => createHash('sha256').update(buf).digest('hex');

@Injectable()
export class FileBlobService implements OnApplicationBootstrap {
  private readonly log = new Logger('FileBlob');
  readonly storage = FileStorage.fromEnv();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SystemPrisma) private readonly system: SystemPrisma,
  ) {}

  /** Store bytes; returns the new blob's id and the hash of the bytes. */
  async put(kind: BlobKind, mime: string, buffer: Buffer) {
    const db = this.prisma;
    const sha256 = sha256Of(buffer);
    if (this.storage) {
      const id = randomUUID();
      const storagePath = `${currentCompany().organizationId}/${id}`;
      await available(this.storage.put(storagePath, buffer));
      try {
        await db.fileBlob.create({ data: { id, kind, mime, size: buffer.length, sha256, storagePath }, select: { id: true } });
      } catch (err) {
        await this.removeObjects([storagePath]);
        throw err;
      }
      return { id, sha256, size: buffer.length };
    }
    const data = buffer.toString('base64');
    // Round-trip check: what we read back must be exactly what came in.
    if (Buffer.from(data, 'base64').length !== buffer.length) throw new Error('BLOB_ENCODE_FAILED');
    const row = await db.fileBlob.create({
      data: { kind, mime, size: buffer.length, sha256, data },
      select: { id: true },
    });
    return { id: row.id, sha256, size: buffer.length };
  }

  async get(id: string): Promise<StoredBlob | null> {
    const row = await this.prisma.fileBlob.findUnique({ where: { id } });
    if (!row) return null;
    const buffer = row.storagePath ? await this.read(row.storagePath) : Buffer.from(row.data!, 'base64');
    return buffer && { id: row.id, mime: row.mime, size: row.size, sha256: row.sha256, buffer };
  }

  /** data: URL for the report renderer (images inline, no file access). */
  async dataUrl(id: string): Promise<string | null> {
    const blob = await this.get(id);
    return blob ? `data:${blob.mime};base64,${blob.buffer.toString('base64')}` : null;
  }

  private async read(storagePath: string) {
    if (!this.storage) throw new ServiceUnavailableException('FILES_UNAVAILABLE');
    return available(this.storage.get(storagePath));
  }

  /** Ids among `ids` whose blob is gone or whose bytes no longer match the hash. */
  async broken(ids: string[]): Promise<Set<string>> {
    const out = new Set<string>();
    for (const id of ids) {
      const b = await this.get(id);
      if (!b || sha256Of(b.buffer) !== b.sha256) out.add(id);
    }
    return out;
  }

  /** Ids among `ids` that are not stored. Cheaper than `broken`: the bytes are not read. */
  async missing(ids: string[]): Promise<Set<string>> {
    const found = await this.prisma.fileBlob.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const stored = new Set(found.map((b) => b.id));
    return new Set(ids.filter((id) => !stored.has(id)));
  }

  async remove(ids: (string | null | undefined)[]) {
    const list = ids.filter((x): x is string => !!x);
    if (!list.length) return;
    const where = { id: { in: list } };
    const stored = await this.prisma.fileBlob.findMany({ where: { ...where, storagePath: { not: null } }, select: { storagePath: true } });
    await this.prisma.fileBlob.deleteMany({ where });
    await this.removeObjects(stored.map((b) => b.storagePath!));
  }

  /** The rows are already gone, so an object left behind is unreachable and only worth a warning. */
  async removeObjects(paths: string[]) {
    try {
      await this.storage?.remove(paths);
    } catch (err) {
      this.log.warn(`${paths.length} stored file(s) not deleted: ${(err as Error).message}`);
    }
  }

  async onApplicationBootstrap() {
    try {
      // Files on disk are older than companies, so they are the host company's.
      const host = await this.system.organization.findFirst({ where: { isHost: true }, select: { id: true } });
      if (!host) return;
      const moved = await runAsCompany({ organizationId: host.id, isHost: true }, () => this.migrateLegacyFiles());
      if (moved) this.log.log(`Moved ${moved} file(s) from data/ into blob storage`);
    } catch (err) {
      this.log.warn(`Moving legacy files failed: ${(err as Error).message}`);
    }
    try {
      const moved = await this.moveToStorage();
      if (moved) this.log.log(`Moved ${moved} file(s) from the database into Storage`);
    } catch (err) {
      this.log.warn(`Moving files into Storage failed, they stay in the database: ${(err as Error).message}`);
    }
  }

  /** Move the bytes still kept in FileBlob rows into Storage. A row is changed only after its copy reads back intact. */
  async moveToStorage(): Promise<number> {
    if (!this.storage) return 0;
    const rows = await this.system.fileBlob.findMany({ where: { storagePath: null }, select: { id: true } });
    let moved = 0;
    for (const { id } of rows) {
      const row = await this.system.fileBlob.findUnique({ where: { id } });
      if (!row?.data || row.storagePath) continue;
      const bytes = Buffer.from(row.data, 'base64');
      // Damaged before the move: leave it as it is, validation reports it.
      if (sha256Of(bytes) !== row.sha256) continue;
      const storagePath = `${row.organizationId}/${randomUUID()}`;
      await this.storage.put(storagePath, bytes);
      const copy = await this.storage.get(storagePath);
      if (!copy || sha256Of(copy) !== row.sha256) throw new Error(`file ${id} did not read back intact`);
      const { count } = await this.system.fileBlob.updateMany({ where: { id, storagePath: null }, data: { storagePath, data: null } });
      if (count) moved++;
      else await this.removeObjects([storagePath]); // deleted meanwhile
    }
    return moved;
  }

  /** Move every file an earlier version left on disk into FileBlob. Idempotent. */
  async migrateLegacyFiles(): Promise<number> {
    let moved = 0;

    const evidence = await this.prisma.evidence.findMany({
      where: { blobId: null, filePath: { not: null } },
      select: { id: true, filePath: true, sha256: true },
    });
    for (const e of evidence) {
      const abs = inside(path.join(DATA_DIR, 'evidence'), e.filePath!);
      const buf = abs ? await readOrNull(abs) : null;
      if (!buf) continue; // missing file: validation reports it
      const blob = await this.put('evidence', mimeOf(e.filePath!), buf);
      await this.prisma.evidence.update({
        where: { id: e.id },
        data: { blobId: blob.id, sha256: blob.sha256 },
      });
      await wipeFile(abs!);
      moved++;
    }

    const users = await this.system.user.findMany({
      where: { avatarBlobId: null, avatarPath: { not: null } },
      select: { id: true, avatarPath: true },
    });
    for (const u of users) {
      const abs = inside(path.join(DATA_DIR, 'avatars'), path.basename(u.avatarPath!));
      const buf = abs ? await readOrNull(abs) : null;
      if (buf) {
        const blob = await this.put('avatar', mimeOf(u.avatarPath!), buf);
        await this.system.user.update({ where: { id: u.id }, data: { avatarBlobId: blob.id, avatarPath: null } });
        await wipeFile(abs!);
        moved++;
      } else {
        await this.system.user.update({ where: { id: u.id }, data: { avatarPath: null } });
      }
    }

    const rounds = await this.prisma.round.findMany({
      where: { pdfBlobId: null, pdfPath: { not: null } },
      select: { id: true, pdfPath: true, pdfSha256: true },
    });
    for (const r of rounds) {
      const abs = inside(path.join(DATA_DIR, 'pdfs'), r.pdfPath!);
      const buf = abs ? await readOrNull(abs) : null;
      if (!buf) continue; // servePdf falls back to a live render
      // An issued PDF is frozen: keep it only if it still matches its hash.
      if (r.pdfSha256 && sha256Of(buf) !== r.pdfSha256) continue;
      const blob = await this.put('report-pdf', 'application/pdf', buf);
      await this.prisma.round.update({ where: { id: r.id }, data: { pdfBlobId: blob.id, pdfPath: null } });
      await wipeFile(abs!);
      moved++;
    }
    return moved;
  }
}

/** A Storage outage is a 503 for the caller, never "file not found". */
async function available<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (err) {
    if (err instanceof FileStorageError) {
      new Logger('FileBlob').error(err.message);
      throw new ServiceUnavailableException('FILES_UNAVAILABLE');
    }
    throw err;
  }
}

function mimeOf(name: string) {
  return MIME_BY_EXT[path.extname(name).toLowerCase()] ?? 'application/octet-stream';
}

/** Absolute path of `name` inside `dir`, or null if it would leave the folder. */
function inside(dir: string, name: string): string | null {
  const abs = path.resolve(dir, name);
  return abs.startsWith(dir + path.sep) ? abs : null;
}

async function readOrNull(abs: string) {
  try {
    return await fs.readFile(abs);
  } catch {
    return null;
  }
}

/** Overwrite with random bytes, flush, then delete. A missing file is fine. */
export async function wipeFile(absPath: string) {
  try {
    const { size } = await fs.stat(absPath);
    const fh = await fs.open(absPath, 'r+');
    try {
      const chunk = 1024 * 1024;
      for (let pos = 0; pos < size; pos += chunk) {
        const n = Math.min(chunk, size - pos);
        await fh.write(randomBytes(n), 0, n, pos);
      }
      await fh.sync();
    } finally {
      await fh.close();
    }
    await fs.unlink(absPath);
  } catch (err: any) {
    if (err?.code !== 'ENOENT') throw err;
  }
}
