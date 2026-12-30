import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportService } from '../report/report.service';
import { ValidationService } from './validation.service';
import { FileBlobService } from '../files/file-blob.service';

/**
 * The issue flow (CLAUDE.md §6, §13 "Locking"):
 *
 *   validate -> render PDF -> store it as a blob (base64, never a file
 *   on disk) -> transaction: store pdfBlobId + pdfSha256, flip
 *   status to "issued", set issuedAt.
 *
 * ROUND_LOCKED is enforced by checking the status before anything runs,
 * ROUND_HAS_BLOCKING_ISSUES is returned with the full validator payload
 * so the "Preview and issue" screen can list every missing field without
 * calling validate() again.
 */
@Injectable()
export class IssueService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ValidationService) private readonly validator: ValidationService,
    @Inject(ReportService) private readonly report: ReportService,
    @Inject(FileBlobService) private readonly blobs: FileBlobService,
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

    const blob = await this.blobs.put('report-pdf', 'application/pdf', pdf);
    const sha256 = blob.sha256;

    // From here on, any failure must drop the blob we just stored so the
    // row and the stored PDF never disagree.
    try {

      return await this.prisma.$transaction(async (tx) => {
        // Re-check inside the transaction so two concurrent "issue" calls
        // can't both write. The second one sees status != "draft" and
        // ROUND_LOCKED bubbles up (and the orphan unlink runs in catch).
        const fresh = await tx.round.findUnique({
          where: { id: roundId },
          select: { status: true },
        });
        if (fresh?.status !== 'draft') {
          throw new ConflictException('ROUND_LOCKED');
        }
        return tx.round.update({
          where: { id: roundId },
          data: {
            engagement: { update: { stage: 'issued' } },
            status: 'issued',
            issuedAt: new Date(),
            pdfBlobId: blob.id,
            pdfPath: null,
            pdfSha256: sha256,
          },
        });
      });
    } catch (err) {
      await this.blobs.remove([blob.id]);
      throw err;
    }
  }
}
