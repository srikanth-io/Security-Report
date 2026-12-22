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
import { randomBytes } from 'node:crypto';
import { FileBlobService } from '../files/file-blob.service';

/**
 * Evidence bytes live in blob storage (FileBlob, base64), never as a plain
 * file on disk (user decision 2026-12-22), and are served only through the
 * authenticated getEvidenceFile endpoint. SHA-256 of the bytes is stored on
 * the row so the issue-time validator can detect a mismatch.
 */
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
    @Inject(FileBlobService) private readonly blobs: FileBlobService,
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

    const blob = await this.blobs.put('evidence', file.mimetype, file.buffer);

    // Next order number — append to the end of the snapshot.
    const max = await this.prisma.evidence.aggregate({
      where: { snapshotId },
      _max: { order: true },
    });

    try {
      return await this.prisma.evidence.create({
      data: {
        snapshot: { connect: { id: snapshotId } },
        order: (max._max.order ?? -1) + 1,
        blobId: blob.id,
        filePath: fileName(file.mimetype),
        caption: meta.caption,
        phase: meta.phase,
        sha256: blob.sha256,
        capturedAt: meta.capturedAt ? new Date(meta.capturedAt) : new Date(),
      },
      });
    } catch (err) {
      await this.blobs.remove([blob.id]);
      throw err;
    }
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
    await this.prisma.evidence.delete({ where: { id } });
    await this.blobs.remove([row.blobId]);
  }

  /** Bytes of a stored evidence file, for the getEvidenceFile endpoint. */
  async openFile(id: string) {
    const row = await this.prisma.evidence.findUnique({
      where: { id },
      select: { id: true, blobId: true, sha256: true },
    });
    if (!row) throw new NotFoundException('NOT_FOUND');
    const blob = row.blobId ? await this.blobs.get(row.blobId) : null;
    if (!blob) throw new ConflictException('EVIDENCE_FILE_MISSING');
    return {
      buffer: blob.buffer,
      size: blob.size,
      mime: blob.mime,
      sha256: row.sha256,
      filename: row.id + (EXT_BY_MIME[blob.mime] ?? ''),
    };
  }

  /**
   * Replace an image with its redacted copy (drawn in the app). The new
   * bytes go into a new blob and the unredacted blob is deleted, so the
   * secret does not survive in the database or a later backup. Evidence rows
   * never share a blob, so deleting the old one cannot break another round.
   */
  async redact(id: string, file: { mimetype: string; size: number; buffer: Buffer } | undefined) {
    if (!file) throw new BadRequestException('EVIDENCE_NO_FILE');
    const row = await this.loadAndAssertDraft(id);
    const old = row.blobId ? await this.blobs.get(row.blobId) : null;
    if (!old || !REDACTABLE.has(old.mime)) {
      throw new BadRequestException('EVIDENCE_REDACT_NOT_IMAGE');
    }
    const kind = imageKind(file.buffer);
    if (!kind || kind !== file.mimetype) throw new BadRequestException('EVIDENCE_TYPE_NOT_ALLOWED');
    if (file.size > EVIDENCE_MAX_BYTES) throw new BadRequestException('EVIDENCE_TOO_LARGE');

    const blob = await this.blobs.put('evidence', kind, file.buffer);

    let updated;
    try {
      updated = await this.prisma.evidence.update({
        where: { id: row.id },
        data: { blobId: blob.id, filePath: fileName(kind), sha256: blob.sha256, redactedAt: new Date() },
      });
    } catch (err) {
      await this.blobs.remove([blob.id]);
      throw err;
    }
    await this.blobs.remove([row.blobId]);
    return updated;
  }

  private async loadAndAssertDraft(id: string) {
    const row = await this.prisma.evidence.findUnique({
      where: { id },
      select: { id: true, blobId: true, snapshot: { select: { roundId: true } } },
    });
    if (!row) throw new NotFoundException('NOT_FOUND');
    await this.rounds.assertDraft(row.snapshot.roundId);
    return row;
  }
}

/** Display name for a stored file: random, with the extension of its type. */
function fileName(mime: string) {
  return randomBytes(16).toString('hex') + (EXT_BY_MIME[mime] ?? '.bin');
}

const REDACTABLE = new Set(['image/png', 'image/jpeg', 'image/webp']);

/** Image type from the magic bytes, never from the client's claim. */
function imageKind(buf: Buffer): string | null {
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

