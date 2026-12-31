import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { PutFindingSnapshot, Status } from '@security-report/shared';
import { scoreAndSeverity } from '@security-report/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { RoundsService } from '../rounds/rounds.service';
import {
  FromStatus,
  isAllowedTransition,
  isReopen,
} from './status-rules';

@Injectable()
export class SnapshotsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(RoundsService) private readonly rounds: RoundsService,
  ) {}

  async listForRound(roundId: string) {
    const r = await this.prisma.round.findUnique({
      where: { id: roundId },
      select: { id: true },
    });
    if (!r) throw new NotFoundException('ROUND_NOT_FOUND');
    const rows = await this.prisma.findingSnapshot.findMany({
      where: { roundId },
      orderBy: [{ cvssScore: 'desc' }, { finding: { code: 'asc' } }],
      include: {
        finding: {
          select: {
            id: true,
            code: true,
            title: true,
            shortTitle: true,
            owaspTop10: true,
            owaspApi: true,
          },
        },
      },
    });
    return rows.map(rehydrate);
  }

  async getOne(roundId: string, findingId: string) {
    await this.ensureFindingInEngagement(roundId, findingId);
    const snap = await this.prisma.findingSnapshot.findUnique({
      where: { findingId_roundId: { findingId, roundId } },
      include: {
        steps: { orderBy: { order: 'asc' } },
        remediation: { orderBy: { order: 'asc' } },
        evidence: { orderBy: { order: 'asc' } },
      },
    });
    if (!snap) throw new NotFoundException('SNAPSHOT_NOT_FOUND');
    return rehydrate(snap);
  }

  /**
   * PUT /rounds/:roundId/findings/:findingId
   *
   * Writes or replaces the finding's state in this round. All in one
   * transaction: snapshot row, steps, remediation. Evidence stays
   * untouched — it is managed through its own upload endpoint.
   *
   * CVSS score + severity are derived from the vector, not accepted from
   * the client (CLAUDE.md §19 — "CVSS score is always computed from the
   * vector").
   */
  async putOne(roundId: string, findingId: string, input: PutFindingSnapshot) {
    await this.rounds.assertDraft(roundId);
    const finding = await this.ensureFindingInEngagement(roundId, findingId);

    const { score, severity } = scoreAndSeverity(input.cvssVector);

    const descriptionJson = JSON.stringify(input.description);
    const impactJson = JSON.stringify(input.impact ?? []);
    const stepsCreate = input.steps.map((s) => ({
      order: s.order,
      text: s.text,
      command: s.command,
    }));
    const remediationCreate = input.remediation.map((r) => ({
      order: r.order,
      priority: r.priority,
      text: r.text,
    }));

    let previous: FromStatus = 'New';

    // The state-machine check runs INSIDE the transaction so a concurrent
    // writer in another request can't race past it: the previousStatus read
    // and the upsert share one Prisma transaction snapshot.
    const snapshot = await this.prisma.$transaction(async (tx) => {
      previous = await this.previousStatus(tx, finding.id, roundId);
      if (!isAllowedTransition(previous, input.status)) {
        throw new ConflictException('FINDING_STATUS_TRANSITION_NOT_ALLOWED');
      }

      const snap = await tx.findingSnapshot.upsert({
        where: { findingId_roundId: { findingId, roundId } },
        update: {
          status: input.status,
          severity,
          cvssVector: input.cvssVector,
          cvssScore: score,
          description: descriptionJson,
          impact: impactJson,
          expectedResult: input.expectedResult,
          actualResult: input.actualResult,
          evidenceIntro: input.evidenceIntro,
          roundNote: input.roundNote,
        },
        create: {
          findingId,
          roundId,
          status: input.status,
          severity,
          cvssVector: input.cvssVector,
          cvssScore: score,
          description: descriptionJson,
          impact: impactJson,
          expectedResult: input.expectedResult,
          actualResult: input.actualResult,
          evidenceIntro: input.evidenceIntro,
          roundNote: input.roundNote,
        },
      });

      // Replace steps and remediation atomically — small lists, simpler
      // than diffing by id.
      await tx.step.deleteMany({ where: { snapshotId: snap.id } });
      await tx.remediationItem.deleteMany({ where: { snapshotId: snap.id } });
      if (stepsCreate.length) {
        await tx.step.createMany({
          data: stepsCreate.map((s) => ({ ...s, snapshotId: snap.id })),
        });
      }
      if (remediationCreate.length) {
        await tx.remediationItem.createMany({
          data: remediationCreate.map((r) => ({ ...r, snapshotId: snap.id })),
        });
      }

      return snap;
    });

    return {
      ...rehydrate({
        ...snapshot,
        steps: stepsCreate,
        remediation: remediationCreate,
        evidence: [],
      }),
      reopened: isReopen(previous, input.status),
    };
  }

  // ----------------------------------------------------------- internals

  /**
   * Load the finding and verify it belongs to the same engagement as the
   * round. Keeps a stray id-swap from writing a snapshot across
   * engagement boundaries.
   */
  private async ensureFindingInEngagement(roundId: string, findingId: string) {
    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      select: { id: true, engagementId: true },
    });
    if (!round) throw new NotFoundException('ROUND_NOT_FOUND');
    const finding = await this.prisma.finding.findUnique({
      where: { id: findingId },
      select: { id: true, engagementId: true, firstSeenRoundId: true },
    });
    if (!finding || finding.engagementId !== round.engagementId) {
      throw new NotFoundException('FINDING_NOT_FOUND');
    }
    return finding;
  }

  /**
   * The status this finding ended on in its last prior round. "New" means
   * no snapshot has ever been written for this finding. A snapshot that
   * already exists in the target round is treated as a self-transition
   * (handled by isAllowedTransition returning true on from===to).
   *
   * Takes a Prisma tx client so the caller runs it inside a transaction:
   * state-machine race-free.
   */
  private async previousStatus(
    tx: Prisma.TransactionClient,
    findingId: string,
    roundId: string,
  ): Promise<FromStatus> {
    const target = await tx.round.findUnique({
      where: { id: roundId },
      select: { seq: true, engagementId: true },
    });
    if (!target) return 'New';

    const existing = await tx.findingSnapshot.findUnique({
      where: { findingId_roundId: { findingId, roundId } },
      select: { status: true },
    });
    if (existing) return existing.status as Status;

    const previous = await tx.findingSnapshot.findFirst({
      where: {
        findingId,
        round: { engagementId: target.engagementId, seq: { lt: target.seq } },
      },
      orderBy: { round: { seq: 'desc' } },
      select: { status: true },
    });
    return (previous?.status as Status) ?? 'New';
  }
}

function rehydrate(row: any) {
  return {
    ...row,
    description: safeArray(row.description),
    impact: safeArray(row.impact),
  };
}
function safeArray(s: string): string[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
