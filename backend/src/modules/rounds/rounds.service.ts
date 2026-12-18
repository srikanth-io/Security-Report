import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CreateRound,
  PutNarrative,
  PutRoadmap,
  UpdateRound,
} from '@vapt/shared';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class RoundsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(engagementId: string) {
    const exists = await this.prisma.engagement.findUnique({
      where: { id: engagementId },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
    return this.prisma.round.findMany({
      where: { engagementId },
      orderBy: { seq: 'asc' },
      select: {
        id: true,
        seq: true,
        label: true,
        kind: true,
        status: true,
        testedAppVersion: true,
        reportDate: true,
        issuedAt: true,
      },
    });
  }

  async remove(roundId: string) {
    // §13: an issued round is immutable. A draft round can be deleted; its
    // snapshots, evidence rows, roadmap buckets and narrative are all owned
    // by the round via Prisma onDelete: Cascade. Evidence FILES on disk are
    // tied to the round's own snapshots and become orphans; the backup
    // tool skips missing files, and a GC pass would clean them, so we do
    // not attempt disk cleanup here to keep the delete atomic.
    const r = await this.prisma.round.findUnique({
      where: { id: roundId },
      select: { id: true, status: true },
    });
    if (!r) throw new NotFoundException('ROUND_NOT_FOUND');
    if (r.status === 'issued') throw new ConflictException('ROUND_LOCKED');
    await this.prisma.round.delete({ where: { id: roundId } });
    return { ok: true };
  }

  async get(roundId: string) {
    const r = await this.prisma.round.findUnique({
      where: { id: roundId },
      include: {
        narrative: true,
        roadmapBuckets: {
          orderBy: { priority: 'asc' },
          include: { items: { orderBy: { order: 'asc' } } },
        },
        engagement: { select: { id: true, title: true } },
      },
    });
    if (!r) throw new NotFoundException('ROUND_NOT_FOUND');
    return r;
  }

  async create(engagementId: string, input: CreateRound) {
    // One transaction so the "no other draft exists" check and the insert
    // can't be split by another concurrent request. Prisma's default
    // transaction serializes the reads and the create against the same
    // snapshot, which is what CLAUDE.md §6's "only one draft at a time"
    // relies on.
    //
    // When kind=retest, we ALSO carry forward the latest snapshot of every
    // non-closed / non-FP / non-RA finding as status Retest Required, copying
    // description / impact / steps / remediation / vector so the tester does
    // not re-type. Previous evidence is not copied: it stays owned by the
    // previous (locked) round, and the renderer stitches it into the retest
    // view model as "before" context at render time.
    return this.prisma.$transaction(async (tx) => {
      const engagement = await tx.engagement.findUnique({
        where: { id: engagementId },
        select: { id: true },
      });
      if (!engagement) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');

      const existingRounds = await tx.round.findMany({
        where: { engagementId },
        orderBy: { seq: 'desc' },
        select: { id: true, seq: true, label: true, kind: true, status: true },
      });

      if (existingRounds.some((r) => r.status === 'draft')) {
        throw new ConflictException('ROUND_ACTIVE_DRAFT_EXISTS');
      }

      const hasInitial = existingRounds.some((r) => r.kind === 'initial');
      if (input.kind === 'initial' && hasInitial) {
        throw new ConflictException('ROUND_KIND_NOT_ALLOWED');
      }
      if ((input.kind === 'retest' || input.kind === 'correction') && !hasInitial) {
        throw new ConflictException('ROUND_KIND_NOT_ALLOWED');
      }

      const nextSeq = (existingRounds[0]?.seq ?? 0) + 1;
      const label = deriveLabel(input.kind, existingRounds);

      const newRound = await tx.round.create({
        data: {
          engagementId,
          seq: nextSeq,
          label,
          kind: input.kind,
          status: 'draft',
          testedAppVersion: input.testedAppVersion,
          reportDate: input.reportDate
            ? new Date(`${input.reportDate}T00:00:00.000Z`)
            : null,
          notes: input.notes,
        },
      });

      if (input.kind === 'retest') {
        await this.carryForwardSnapshots(tx, engagementId, newRound.id);
      }

      return newRound;
    });
  }

  /**
   * Starting a retest: for every finding whose latest snapshot is not in a
   * terminal state (Closed / False Positive / Risk Accepted), write a new
   * snapshot in `newRoundId` with status = "Retest Required" and the
   * previous snapshot's text, CVSS and remediation copied. Evidence rows
   * are NOT copied — the previous round keeps them, and the retest view
   * model stitches them back in as "before" context at render time.
   */
  private async carryForwardSnapshots(
    tx: Prisma.TransactionClient,
    engagementId: string,
    newRoundId: string,
  ) {
    const findings = await tx.finding.findMany({
      where: { engagementId },
      include: {
        snapshots: {
          include: { steps: true, remediation: true, round: true },
        },
      },
    });

    const TERMINAL = new Set(['Closed', 'False Positive', 'Risk Accepted']);

    for (const f of findings) {
      if (!f.snapshots.length) continue;
      const latest = [...f.snapshots].sort(
        (a, b) => (b.round?.seq ?? 0) - (a.round?.seq ?? 0),
      )[0];
      if (!latest || latest.roundId === newRoundId) continue;
      if (TERMINAL.has(latest.status)) continue;

      await tx.findingSnapshot.create({
        data: {
          findingId: f.id,
          roundId: newRoundId,
          status: 'Retest Required',
          severity: latest.severity,
          cvssVector: latest.cvssVector,
          cvssScore: latest.cvssScore,
          description: latest.description,
          impact: latest.impact,
          evidenceIntro: latest.evidenceIntro,
          expectedResult: latest.expectedResult,
          actualResult: latest.actualResult,
          roundNote: null,
          steps: {
            create: latest.steps.map((s) => ({
              order: s.order,
              text: s.text,
              command: s.command,
            })),
          },
          remediation: {
            create: latest.remediation.map((r) => ({
              order: r.order,
              priority: r.priority,
              text: r.text,
            })),
          },
        },
      });
    }
  }

  async update(roundId: string, input: UpdateRound) {
    await this.assertDraft(roundId);
    return this.prisma.round.update({
      where: { id: roundId },
      data: {
        testedAppVersion: input.testedAppVersion,
        reportDate: input.reportDate
          ? new Date(`${input.reportDate}T00:00:00.000Z`)
          : undefined,
        notes: input.notes,
      },
    });
  }

  // ----------------------------------------------------------- narrative

  async putNarrative(roundId: string, input: PutNarrative) {
    await this.assertDraft(roundId);
    return this.prisma.roundNarrative.upsert({
      where: { roundId },
      create: { roundId, ...input },
      update: input,
    });
  }

  // ------------------------------------------------------------- roadmap

  /**
   * Replace the roadmap for this round. We delete every existing bucket
   * (items cascade via FK) and re-create from the input in one transaction
   * so a half-written roadmap can never land. Order on items is explicit.
   */
  async putRoadmap(roundId: string, input: PutRoadmap) {
    await this.assertDraft(roundId);
    await this.prisma.$transaction([
      this.prisma.roadmapBucket.deleteMany({ where: { roundId } }),
      ...input.buckets.map((b) =>
        this.prisma.roadmapBucket.create({
          data: {
            roundId,
            priority: b.priority,
            timeline: b.timeline,
            items: {
              create: b.items.map((it, i) => ({
                findingIds: JSON.stringify(it.findingIds),
                actionText: it.actionText,
                order: it.order ?? i,
              })),
            },
          },
        }),
      ),
    ]);
    return this.prisma.roadmapBucket.findMany({
      where: { roundId },
      orderBy: { priority: 'asc' },
      include: { items: { orderBy: { order: 'asc' } } },
    });
  }

  // ----------------------------------------------------------- internals

  /** Throws ROUND_LOCKED if the round is issued, or NotFound if missing. */
  async assertDraft(roundId: string): Promise<void> {
    const r = await this.prisma.round.findUnique({
      where: { id: roundId },
      select: { status: true },
    });
    if (!r) throw new NotFoundException('ROUND_NOT_FOUND');
    if (r.status !== 'draft') throw new ConflictException('ROUND_LOCKED');
  }
}

function deriveLabel(
  kind: 'initial' | 'retest' | 'correction',
  existing: { label: string; kind: string }[],
): string {
  if (kind === 'initial') return 'v1.0';
  if (kind === 'retest') {
    const retestCount = existing.filter((r) => r.kind === 'retest').length;
    return `R${retestCount + 1}`;
  }
  // Correction — appends .N to the latest non-correction label.
  const lastNonCorrection = existing.find((r) => r.kind !== 'correction');
  if (!lastNonCorrection) return 'v1.1';
  const base = lastNonCorrection.label;
  const existingCorrections = existing.filter(
    (r) => r.kind === 'correction' && r.label.startsWith(`${base}.`),
  );
  return `${base}.${existingCorrections.length + 1}`;
}
