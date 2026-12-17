import * as fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import * as path from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  EVIDENCE_ALLOWED_MIME,
  EVIDENCE_MAX_BYTES,
  type UpdateEvidence,
  type UploadEvidence,
} from '@vapt/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { RoundsService } from '../rounds/rounds.service';

/**
 * Evidence files live OUTSIDE any Nest static folder, in
 *   <repo-root>/data/evidence/<random>.<ext>
 * and are served only through the authenticated /evidence/:id/file
 * endpoint (CLAUDE.md §14). The random base name is a 32-char hex
 * string from crypto.randomBytes, the extension comes from the
 * accepted MIME type, and SHA-256 is computed on write and stored on
 * the row so the issue-time validator can detect a disk mismatch.
 */
const EVIDENCE_DIR = path.resolve(
  __dirname,
  '..', '..', '..', '..', '..', 'data', 'evidence',
);

const EXT_BY_MIME: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
};

@Injectable()
export class EvidenceService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(RoundsService) private readonly rounds: RoundsService,
  ) {}

  async upload(
    snapshotId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    meta: UploadEvidence,
  ) {
    if (!file) throw new BadRequestException('EVIDENCE_NO_FILE');
    if (!EVIDENCE_ALLOWED_MIME.has(file.mimetype)) {
      throw new BadRequestException('EVIDENCE_TYPE_NOT_ALLOWED');
    }
    if (file.size > EVIDENCE_MAX_BYTES) {
      throw new BadRequestException('EVIDENCE_TOO_LARGE');
    }

    const snap = await this.prisma.findingSnapshot.findUnique({
      where: { id: snapshotId },
      select: { id: true, roundId: true },
    });
    if (!snap) throw new NotFoundException('SNAPSHOT_NOT_FOUND');
    await this.rounds.assertDraft(snap.roundId);

    await fs.mkdir(EVIDENCE_DIR, { recursive: true });
    const base = randomBytes(16).toString('hex');
    const filename = base + (EXT_BY_MIME[file.mimetype] ?? '.bin');
    const absPath = path.join(EVIDENCE_DIR, filename);

    // Write first, then hash the FILE (not the buffer) so the stored SHA-256
    // matches what a later serve or validate step will see on disk. A
    // short write or a disk failure here throws instead of leaving a row
    // with a hash the file can't match.
    await fs.writeFile(absPath, file.buffer, { mode: 0o600 });
    const sha256 = await sha256OfFile(absPath);
    const written = await fs.stat(absPath);
    if (written.size !== file.size) {
      await fs.unlink(absPath).catch(() => undefined);
      throw new BadRequestException('EVIDENCE_WRITE_TRUNCATED');
    }

    // Next order number — append to the end of the snapshot.
    const max = await this.prisma.evidence.aggregate({
      where: { snapshotId },
      _max: { order: true },
    });

    return this.prisma.evidence.create({
      data: {
        snapshot: { connect: { id: snapshotId } },
        order: (max._max.order ?? -1) + 1,
        filePath: filename, // relative to EVIDENCE_DIR — never a user-supplied path
        caption: meta.caption,
        phase: meta.phase,
        sha256,
        capturedAt: meta.capturedAt ? new Date(meta.capturedAt) : new Date(),
      },
    });
  }

  async patch(id: string, input: UpdateEvidence) {
    const row = await this.loadAndAssertDraft(id);
    return this.prisma.evidence.update({
      where: { id: row.id },
      data: input,
    });
  }

  async remove(id: string) {
    const row = await this.loadAndAssertDraft(id);
    const absPath = path.join(EVIDENCE_DIR, row.filePath);
    try {
      await fs.unlink(absPath);
    } catch (err: any) {
      // A missing file on delete is not a hard failure — the row goes anyway.
      if (err?.code !== 'ENOENT') throw err;
    }
    await this.prisma.evidence.delete({ where: { id } });
  }

  /**
   * Resolve a stored evidence row and stream the on-disk file. Used by
   * the GET /evidence/:id/file controller, always behind the session
   * guard. Path join is done against EVIDENCE_DIR and the row's own
   * filename — never a request-supplied segment.
   */
  async openFile(id: string) {
    const row = await this.prisma.evidence.findUnique({
      where: { id },
      select: { id: true, filePath: true, sha256: true },
    });
    if (!row) throw new NotFoundException('NOT_FOUND');
    const absPath = path.join(EVIDENCE_DIR, row.filePath);
    try {
      const stat = await fs.stat(absPath);
      return {
        stream: createReadStream(absPath),
        size: stat.size,
        mime: mimeFromExt(row.filePath),
        sha256: row.sha256,
        filename: row.filePath,
      };
    } catch (err: any) {
      if (err?.code === 'ENOENT') {
        throw new ConflictException('EVIDENCE_FILE_MISSING');
      }
      throw err;
    }
  }

  private async loadAndAssertDraft(id: string) {
    const row = await this.prisma.evidence.findUnique({
      where: { id },
      select: { id: true, filePath: true, snapshot: { select: { roundId: true } } },
    });
    if (!row) throw new NotFoundException('NOT_FOUND');
    await this.rounds.assertDraft(row.snapshot.roundId);
    return row;
  }
}

function mimeFromExt(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  for (const [mime, e] of Object.entries(EXT_BY_MIME)) {
    if (e === ext) return mime;
  }
  return 'application/octet-stream';
}

async function sha256OfFile(absPath: string): Promise<string> {
  const hash = createHash('sha256');
  const stream = createReadStream(absPath);
  for await (const chunk of stream) hash.update(chunk as Buffer);
  return hash.digest('hex');
}
