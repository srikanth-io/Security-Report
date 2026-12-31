import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { severityFromScore, type CreateFinding, type UpdateFinding } from '@security-report/shared';

const UNSCORED_VECTOR = 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:N/A:N';
import { PrismaService } from '../../prisma/prisma.service';
import { FileBlobService } from '../files/file-blob.service';

const RELATED = { id: true, code: true, title: true } as const;

@Injectable()
export class FindingsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(FileBlobService) private readonly blobs: FileBlobService,
  ) {}

  async list(engagementId: string) {
    const eng = await this.prisma.engagement.findUnique({
      where: { id: engagementId },
      select: { id: true },
    });
    if (!eng) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
    return this.prisma.finding.findMany({
      where: { engagementId },
      orderBy: { code: 'asc' },
      select: {
        id: true,
        code: true,
        title: true,
        shortTitle: true,
        parentId: true,
        owaspTop10: true,
        owaspApi: true,
        cweIds: true,
        closureCriterion: true,
        firstSeenRoundId: true,
      },
    });
  }

  async get(id: string) {
    const f = await this.prisma.finding.findUnique({
      where: { id },
      include: {
        snapshots: {
          orderBy: { round: { seq: 'asc' } },
          include: { round: { select: { id: true, label: true, seq: true } } },
        },
        parent: { select: { id: true, code: true, title: true } },
        children: { select: RELATED, orderBy: { code: 'asc' } },
        linksFrom: { select: { toFinding: { select: RELATED } } },
        linksTo: { select: { fromFinding: { select: RELATED } } },
      },
    });
    if (!f) throw new NotFoundException('FINDING_NOT_FOUND');
    const { linksFrom, linksTo, ...rest } = f;
    // A link reads the same from both sides.
    const related = [...linksFrom.map((l) => l.toFinding), ...linksTo.map((l) => l.fromFinding)].sort((a, b) => a.code.localeCompare(b.code));
    return { ...rehydrate(rest), related };
  }

  async history(id: string) {
    const f = await this.prisma.finding.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!f) throw new NotFoundException('FINDING_NOT_FOUND');
    return this.prisma.findingSnapshot.findMany({
      where: { findingId: id },
      orderBy: { round: { seq: 'asc' } },
      select: {
        id: true,
        status: true,
        severity: true,
        cvssVector: true,
        cvssScore: true,
        roundNote: true,
        round: {
          select: { id: true, seq: true, label: true, kind: true, status: true },
        },
      },
    });
  }

  /**
   * Create a finding. The code is assigned from the engagement's running
   * sequence (F-001, F-002, …). A sub-finding (parentId given) uses a
   * letter suffix on its parent's code (F-031-A, -B, …) so the UI can
   * render children right after the parent.
   */
  async create(engagementId: string, input: CreateFinding) {
    return this.prisma.$transaction(async (tx) => {
      const eng = await tx.engagement.findUnique({
        where: { id: engagementId },
        select: { id: true },
      });
      if (!eng) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
      // Codes are handed out one request at a time: this row lock makes a
      // second create for the same engagement wait until this one is saved.
      await tx.$queryRaw`SELECT id FROM "Engagement" WHERE id = ${engagementId} FOR UPDATE`;

      // A finding's identity includes the round in which it was first
      // discovered. Only a draft round can receive a new finding; without
      // one the UI should offer the "Start new round" dialog.
      const draft = await tx.round.findFirst({
        where: { engagementId, status: 'draft' },
        select: { id: true },
      });
      if (!draft) throw new ConflictException('ROUND_NOT_FOUND');

      let code: string;
      if (input.parentId) {
        const parent = await tx.finding.findUnique({
          where: { id: input.parentId },
          select: { code: true, engagementId: true, parentId: true },
        });
        // Codes have one letter (F-031-A), so a sub-finding cannot have its own.
        if (!parent || parent.engagementId !== engagementId || parent.parentId) {
          throw new ConflictException('FINDING_PARENT_INVALID');
        }
        // After the highest letter in use, so deleting -A does not make the
        // next sub-finding collide with -B.
        const siblings = await tx.finding.findMany({
          where: { parentId: input.parentId },
          select: { code: true },
        });
        const last = Math.max(64, ...siblings.map((s) => s.code.charCodeAt(s.code.length - 1)));
        if (last >= 90) throw new ConflictException('FINDING_CODE_TAKEN');
        code = `${parent.code}-${String.fromCharCode(last + 1)}`;
      } else {
        const { nextFindingSeq } = await tx.engagement.update({
          where: { id: engagementId },
          data: { nextFindingSeq: { increment: 1 } },
          select: { nextFindingSeq: true },
        });
        code = `F-${String(nextFindingSeq - 1).padStart(3, '0')}`;
      }

      try {
        return await tx.finding.create({
          data: {
            engagementId,
            code,
            title: input.title,
            shortTitle: input.shortTitle,
            parentId: input.parentId,
            owaspTop10: input.owaspTop10,
            owaspApi: input.owaspApi,
            cweIds: JSON.stringify(input.cweIds ?? []),
            affectedAsset: input.affectedAsset,
            closureCriterion: input.closureCriterion,
            firstSeenRoundId: draft.id,
            // Its first snapshot in the draft round, so the editor can open it
            // straight away (same starting state as an imported finding:
            // Potential, unscored vector = 0.0 until the tester sets one).
            snapshots: {
              create: {
                roundId: draft.id,
                status: 'Potential',
                severity: severityFromScore(0),
                cvssVector: UNSCORED_VECTOR,
                cvssScore: 0,
                description: '[]',
              },
            },
          },
        });
      } catch (err: any) {
        if (err.code === 'P2002') throw new ConflictException('FINDING_CODE_TAKEN');
        throw err;
      }
    });
  }

  /**
   * Edits the finding's own fields. They print in the report, so once the
   * finding is in an issued round they can change only while it is also in a
   * draft round (a retest or correction being written).
   */
  async update(id: string, input: UpdateFinding) {
    await this.assertEditable(id);
    try {
      const data: Record<string, unknown> = {
        title: input.title,
        shortTitle: input.shortTitle,
        owaspTop10: input.owaspTop10,
        owaspApi: input.owaspApi,
        affectedAsset: input.affectedAsset,
        closureCriterion: input.closureCriterion,
      };
      if (input.cweIds) data.cweIds = JSON.stringify(input.cweIds);
      return await this.prisma.finding.update({ where: { id }, data });
    } catch (err: any) {
      if (err.code === 'P2025') throw new NotFoundException('FINDING_NOT_FOUND');
      throw err;
    }
  }

  /** Replaces the findings related to this one. They print in the report, so the same lock applies. */
  async setRelated(id: string, findingIds: string[]) {
    const finding = await this.prisma.finding.findUnique({ where: { id }, select: { engagementId: true } });
    if (!finding) throw new NotFoundException('FINDING_NOT_FOUND');
    await this.assertEditable(id);
    const ids = [...new Set(findingIds)];
    const known = await this.prisma.finding.count({ where: { id: { in: ids }, engagementId: finding.engagementId } });
    if (ids.includes(id) || known !== ids.length) throw new ConflictException('FINDING_RELATED_INVALID');
    await this.prisma.$transaction(async (tx) => {
      await tx.findingLink.deleteMany({ where: { OR: [{ fromFindingId: id }, { toFindingId: id }] } });
      await tx.findingLink.createMany({ data: ids.map((toFindingId) => ({ fromFindingId: id, toFindingId })) });
    });
    return { ok: true };
  }

  private async assertEditable(id: string) {
    const rounds = await this.prisma.round.findMany({
      where: { snapshots: { some: { findingId: id } } },
      select: { status: true },
    });
    if (rounds.length > 0 && rounds.every((r) => r.status === 'issued')) {
      throw new ConflictException('ROUND_LOCKED');
    }
  }

  async remove(id: string) {
    // §13: a draft-only finding can be deleted. A finding that appears in
    // ANY issued round cannot — its evidence is part of that locked round's
    // immutable record. The check walks every snapshot and inspects its
    // round's status.
    const f = await this.prisma.finding.findUnique({
      where: { id },
      select: {
        id: true,
        snapshots: { select: { round: { select: { status: true } } } },
      },
    });
    if (!f) throw new NotFoundException('FINDING_NOT_FOUND');
    if (f.snapshots.some((s) => s.round.status === 'issued')) {
      throw new ConflictException('FINDING_IN_ISSUED_ROUND');
    }
    // The rows cascade; the stored evidence bytes do not, so remove them too.
    const evidence = await this.prisma.evidence.findMany({
      where: { snapshot: { findingId: id } },
      select: { blobId: true },
    });
    await this.prisma.finding.delete({ where: { id } });
    await this.blobs.remove(evidence.map((e) => e.blobId));
    return { ok: true };
  }
}

function rehydrate(row: any) {
  return { ...row, cweIds: safeArray(row.cweIds) };
}
function safeArray(s: string): string[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
