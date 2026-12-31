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
} from '@security-report/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { FileBlobService } from '../files/file-blob.service';

@Injectable()
export class RoundsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(FileBlobService) private readonly blobs: FileBlobService,
  ) {}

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
    // snapshots, evidence rows, roadmap buckets and narrative go with it by
    // cascade. A finding first logged in this draft exists nowhere else, so it
    // is deleted too. The stored evidence bytes are removed after the rows.
    const blobIds = await this.prisma.$transaction(async (tx) => {
      const r = await tx.round.findUnique({
        where: { id: roundId },
        select: { status: true },
      });
      if (!r) throw new NotFoundException('ROUND_NOT_FOUND');
      if (r.status === 'issued') throw new ConflictException('ROUND_LOCKED');
      const evidence = await tx.evidence.findMany({
        where: { snapshot: { roundId } },
        select: { blobId: true },
      });
      await tx.finding.deleteMany({
        where: { firstSeenRoundId: roundId, snapshots: { none: { roundId: { not: roundId } } } },
      });
      await tx.round.delete({ where: { id: roundId } });
      return evidence.map((e) => e.blobId);
    });
    await this.blobs.remove(blobIds);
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
          // The column is required; a round started without a build version
          // stores an empty string until the tester fills it in.
          testedAppVersion: input.testedAppVersion ?? '',
          // Required column: a round started without a report date gets
          // today (UTC midnight); the tester changes it before issue.
          reportDate: input.reportDate
            ? new Date(`${input.reportDate}T00:00:00.000Z`)
            : new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`),
          notes: input.notes,
          // The round a correction fixes; change notes are diffed against it.
          correctsRoundId:
            input.kind === 'correction' ? existingRounds.find((r) => r.kind !== 'correction')?.id ?? null : null,
        },
      });

      if (input.kind === 'retest') {
        await this.carryForwardSnapshots(tx, engagementId, newRound.id, 'retest', existingRounds);
        await tx.engagement.update({ where: { id: engagementId }, data: { stage: 'retest' } });
      } else if (input.kind === 'correction') {
        await this.carryForwardSnapshots(tx, engagementId, newRound.id, 'correction', existingRounds);
        // Narrative + roadmap are the two text surfaces a correction most
        // often fixes (typos in the executive summary, wrong finding IDs in
        // roadmap items). Copy them from the round being corrected so the
        // tester opens the correction and sees the exact text to edit,
        // never a blank editor.
        const sourceRoundId = existingRounds.find((r) => r.kind !== 'correction')?.id;
        if (sourceRoundId) {
          await this.copyNarrativeAndRoadmap(tx, sourceRoundId, newRound.id);
        }
      }

      return newRound;
    });
  }

  /**
   * On correction, duplicate the source round's narrative row and every
   * roadmap bucket + item into the new round. Both tables keep the source
   * round's rows intact — the correction gets its own freshly-linked copies
   * that it can edit independently. Nothing happens if the source round has
   * no narrative or roadmap yet.
   */
  private async copyNarrativeAndRoadmap(
    tx: Prisma.TransactionClient,
    sourceRoundId: string,
    targetRoundId: string,
  ) {
    const sourceNarrative = await tx.roundNarrative.findUnique({
      where: { roundId: sourceRoundId },
    });
    if (sourceNarrative) {
      const { id: _id, roundId: _rid, ...rest } = sourceNarrative;
      await tx.roundNarrative.create({
        data: { roundId: targetRoundId, ...rest },
      });
    }

    const sourceBuckets = await tx.roadmapBucket.findMany({
      where: { roundId: sourceRoundId },
      include: { items: { orderBy: { order: 'asc' } } },
    });
    for (const b of sourceBuckets) {
      await tx.roadmapBucket.create({
        data: {
          roundId: targetRoundId,
          priority: b.priority,
          label: b.label,
          timeline: b.timeline,
          items: {
            create: b.items.map((i) => ({
              findingIds: i.findingIds,
              title: i.title,
              actionText: i.actionText,
              order: i.order,
            })),
          },
        },
      });
    }
  }

  /**
   * Snapshot carry-forward, used by both retest and correction rounds:
   *
   *   retest     — copy the LATEST snapshot of every non-terminal finding
   *                (Closed / False Positive / Risk Accepted are skipped),
   *                flipping its status to "Retest Required" and clearing the
   *                round note so the tester starts clean.
   *
   *   correction — copy every snapshot that existed in the round being
   *                corrected (the most recent non-correction round) verbatim:
   *                status, severity, vector, text, steps, remediation all
   *                preserved. A correction only fixes writing errors
   *                (§6, §13) so nothing about the finding itself changes.
   *
   * Evidence rows are never copied — they stay owned by their source
   * (locked) round, and the renderer stitches them into the current round's
   * view model as "before" context at render time. This means a correction
   * reuses the source round's evidence by reference; nothing is duplicated.
   */
  private async carryForwardSnapshots(
    tx: Prisma.TransactionClient,
    engagementId: string,
    newRoundId: string,
    mode: 'retest' | 'correction',
    existingRounds: { id: string; seq: number; kind: string }[],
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
    // For correction, the source round is the round being corrected — the
    // most recent non-correction round, which also drives the label suffix
    // in deriveLabel (v1.0 → v1.0.1, R2 → R2.1). For retest it's the latest
    // snapshot of each finding.
    const sourceRoundId =
      mode === 'correction'
        ? existingRounds.find((r) => r.kind !== 'correction')?.id ?? null
        : null;

    for (const f of findings) {
      if (!f.snapshots.length) continue;

      const source =
        mode === 'retest'
          ? [...f.snapshots].sort((a, b) => (b.round?.seq ?? 0) - (a.round?.seq ?? 0))[0]
          : f.snapshots.find((s) => s.roundId === sourceRoundId) ?? null;

      if (!source || source.roundId === newRoundId) continue;
      if (mode === 'retest' && TERMINAL.has(source.status)) continue;

      await tx.findingSnapshot.create({
        data: {
          findingId: f.id,
          roundId: newRoundId,
          status: mode === 'retest' ? 'Retest Required' : source.status,
          severity: source.severity,
          cvssVector: source.cvssVector,
          cvssScore: source.cvssScore,
          description: source.description,
          impact: source.impact,
          evidenceIntro: source.evidenceIntro,
          expectedResult: source.expectedResult,
          actualResult: source.actualResult,
          // Round note is per-round commentary — never carry it, even on a
          // correction, so the corrected version starts without the old
          // round note that may itself be the thing being fixed.
          roundNote: null,
          steps: {
            create: source.steps.map((s) => ({
              order: s.order,
              text: s.text,
              command: s.command,
            })),
          },
          remediation: {
            create: source.remediation.map((r) => ({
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
    await this.prisma.$transaction(async (tx) => {
      await tx.roadmapBucket.deleteMany({ where: { roundId } });
      for (const b of input.buckets) {
        await tx.roadmapBucket.create({
          data: {
            roundId,
            priority: b.priority,
            label: b.label?.trim() || null,
            timeline: b.timeline,
            items: {
              create: b.items.map((it, i) => ({
                findingIds: JSON.stringify(it.findingIds),
                title: it.title?.trim() || null,
                actionText: it.actionText,
                order: it.order ?? i,
              })),
            },
          },
        });
      }
    });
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
