import * as fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportService } from '../report/report.service';
import { ValidationService } from './validation.service';

/**
 * The issue flow (CLAUDE.md §6, §13 "Locking"):
 *
 *   validate -> render PDF -> write to data/pdfs/<round-id>.pdf ->
 *   SHA-256 the file -> transaction: store pdfPath + pdfSha256, flip
 *   status to "issued", set issuedAt.
 *
 * ROUND_LOCKED is enforced by checking the status before anything runs,
 * ROUND_HAS_BLOCKING_ISSUES is returned with the full validator payload
 * so the "Preview and issue" screen can list every missing field without
 * calling validate() again.
 */
const PDF_DIR = path.resolve(
  __dirname,
  '..', '..', '..', '..', '..', 'data', 'pdfs',
);

@Injectable()
export class IssueService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ValidationService) private readonly validator: ValidationService,
    @Inject(ReportService) private readonly report: ReportService,
  ) {}

  async issue(roundId: string) {
    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      select: { id: true, status: true },
    });
    if (!round) throw new NotFoundException('ROUND_NOT_FOUND');
    if (round.status !== 'draft') {
      throw new ConflictException('ROUND_LOCKED');
    }

    const result = await this.validator.validate(roundId);
    if (result.blocking.length > 0) {
      throw new ConflictException({
        message: 'ROUND_HAS_BLOCKING_ISSUES',
        blocking: result.blocking,
        warnings: result.warnings,
      });
    }

    const pdf = await this.report.renderPdf(roundId);
    if (!pdf) throw new NotFoundException('ROUND_NOT_FOUND');

    await fs.mkdir(PDF_DIR, { recursive: true });
    const filename = `${roundId}.pdf`;
    const absPath = path.join(PDF_DIR, filename);
    await fs.writeFile(absPath, pdf, { mode: 0o600 });

    const written = await fs.stat(absPath);
    if (written.size !== pdf.length) {
      await fs.unlink(absPath).catch(() => undefined);
      throw new ConflictException('PDF_WRITE_TRUNCATED');
    }
    const sha256 = await sha256OfFile(absPath);

    return this.prisma.$transaction(async (tx) => {
      // Re-check inside the transaction so two concurrent "issue" calls
      // can't both write. The second one sees status != "draft" and
      // ROUND_LOCKED bubbles up.
      const fresh = await tx.round.findUnique({
        where: { id: roundId },
        select: { status: true },
      });
      if (fresh?.status !== 'draft') {
        // Someone else beat us to it — unlink our render.
        await fs.unlink(absPath).catch(() => undefined);
        throw new ConflictException('ROUND_LOCKED');
      }
      return tx.round.update({
        where: { id: roundId },
        data: {
          status: 'issued',
          issuedAt: new Date(),
          pdfPath: filename,
          pdfSha256: sha256,
        },
      });
    });
  }
}

async function sha256OfFile(absPath: string): Promise<string> {
  const hash = createHash('sha256');
  const stream = createReadStream(absPath);
  for await (const chunk of stream) hash.update(chunk as Buffer);
  return hash.digest('hex');
}
