import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { severityFromScore, type CreateFinding, type UpdateFinding } from '@vapt/shared';

const UNSCORED_VECTOR = 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:N/A:N';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class FindingsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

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
        children: { select: { id: true, code: true, title: true } },
      },
    });
    if (!f) throw new NotFoundException('FINDING_NOT_FOUND');
    return rehydrate(f);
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
        select: { id: true, nextFindingSeq: true },
      });
      if (!eng) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');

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
          select: { code: true, engagementId: true },
        });
        if (!parent || parent.engagementId !== engagementId) {
          throw new ConflictException('FINDING_PARENT_INVALID');
        }
        const siblings = await tx.finding.count({
          where: { parentId: input.parentId },
        });
        code = `${parent.code}-${String.fromCharCode(65 + siblings)}`;
      } else {
        code = `F-${String(eng.nextFindingSeq).padStart(3, '0')}`;
        await tx.engagement.update({
          where: { id: engagementId },
          data: { nextFindingSeq: eng.nextFindingSeq + 1 },
        });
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

  async update(id: string, input: UpdateFinding) {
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
    await this.prisma.finding.delete({ where: { id } });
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
