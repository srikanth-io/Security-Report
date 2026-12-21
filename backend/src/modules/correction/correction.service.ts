import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/** Snapshot fields compared between a correction and the round it corrects. */
export const SNAPSHOT_FIELDS = [
  'description',
  'impact',
  'steps',
  'remediation',
  'cvss',
  'evidenceIntro',
  'expectedResult',
  'actualResult',
  'status',
] as const;
export type SnapshotField = (typeof SNAPSHOT_FIELDS)[number];

export const NARRATIVE_FIELDS = [
  'executiveSummary',
  'riskRating',
  'riskPostureText',
  'rootCauses',
  'businessConsequences',
  'strategicRecommendations',
  'conclusion',
] as const;
export type NarrativeField = (typeof NARRATIVE_FIELDS)[number];

export type CorrectionChanges = {
  sourceRoundId: string;
  sourceLabel: string;
  findings: Array<{ findingId: string; code: string; title: string; fields: SnapshotField[]; changeNote: string | null }>;
  narrative: NarrativeField[];
  roadmapChanged: boolean;
};

const SNAP_INCLUDE = {
  steps: { orderBy: { order: 'asc' as const } },
  remediation: { orderBy: { order: 'asc' as const } },
  finding: { select: { code: true, title: true } },
};

const norm = (v: unknown) => (v ?? '').toString().trim();

/**
 * Correction change notes (v2). What changed between a correction round and
 * the round it corrects is DERIVED here on every read, never stored (§7, §19);
 * only the tester's own one-line note per finding is stored.
 */
@Injectable()
export class CorrectionService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private async sourceOf(round: { id: string; engagementId: string; seq: number; correctsRoundId: string | null }) {
    if (round.correctsRoundId) {
      return this.prisma.round.findUnique({ where: { id: round.correctsRoundId }, select: { id: true, label: true } });
    }
    // Correction rounds made before this field existed: the latest earlier non-correction round.
    return this.prisma.round.findFirst({
      where: { engagementId: round.engagementId, seq: { lt: round.seq }, kind: { not: 'correction' } },
      orderBy: { seq: 'desc' },
      select: { id: true, label: true },
    });
  }

  /** Null when the round is not a correction or has no source. */
  async changes(roundId: string): Promise<CorrectionChanges | null> {
    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      select: { id: true, engagementId: true, seq: true, kind: true, correctsRoundId: true },
    });
    if (!round) throw new NotFoundException('ROUND_NOT_FOUND');
    if (round.kind !== 'correction') return null;
    const src = await this.sourceOf(round);
    if (!src) return null;

    const [now, before, nNow, nBefore, rNow, rBefore] = await Promise.all([
      this.prisma.findingSnapshot.findMany({ where: { roundId }, include: SNAP_INCLUDE, orderBy: { finding: { code: 'asc' } } }),
      this.prisma.findingSnapshot.findMany({ where: { roundId: src.id }, include: SNAP_INCLUDE }),
      this.prisma.roundNarrative.findUnique({ where: { roundId } }),
      this.prisma.roundNarrative.findUnique({ where: { roundId: src.id } }),
      this.roadmapKey(roundId),
      this.roadmapKey(src.id),
    ]);
    const prevBy = new Map(before.map((s) => [s.findingId, s]));

    const findings: CorrectionChanges['findings'] = [];
    for (const s of now) {
      const p = prevBy.get(s.findingId);
      const fields: SnapshotField[] = [];
      if (p) {
        if (norm(s.description) !== norm(p.description)) fields.push('description');
        if (norm(s.impact) !== norm(p.impact)) fields.push('impact');
        const steps = (x: typeof s) => JSON.stringify(x.steps.map((t) => [t.text.trim(), norm(t.command)]));
        if (steps(s) !== steps(p)) fields.push('steps');
        const rem = (x: typeof s) => JSON.stringify(x.remediation.map((r) => [r.priority, r.text.trim()]));
        if (rem(s) !== rem(p)) fields.push('remediation');
        if (s.cvssVector !== p.cvssVector) fields.push('cvss');
        if (norm(s.evidenceIntro) !== norm(p.evidenceIntro)) fields.push('evidenceIntro');
        if (norm(s.expectedResult) !== norm(p.expectedResult)) fields.push('expectedResult');
        if (norm(s.actualResult) !== norm(p.actualResult)) fields.push('actualResult');
        if (s.status !== p.status) fields.push('status');
      }
      if (fields.length || norm(s.changeNote)) {
        findings.push({ findingId: s.findingId, code: s.finding.code, title: s.finding.title, fields, changeNote: s.changeNote });
      }
    }

    const narrative = NARRATIVE_FIELDS.filter((k) => norm(nNow?.[k]) !== norm(nBefore?.[k]));
    return { sourceRoundId: src.id, sourceLabel: src.label, findings, narrative, roadmapChanged: rNow !== rBefore };
  }

  private async roadmapKey(roundId: string) {
    const buckets = await this.prisma.roadmapBucket.findMany({
      where: { roundId },
      orderBy: { priority: 'asc' },
      include: { items: { orderBy: { order: 'asc' } } },
    });
    return JSON.stringify(buckets.map((b) => [b.priority, b.label ?? '', b.timeline, b.items.map((i) => [i.findingIds, i.actionText.trim()])]));
  }

  async setNote(roundId: string, findingId: string, note: string) {
    const round = await this.prisma.round.findUnique({ where: { id: roundId }, select: { status: true, kind: true } });
    if (!round) throw new NotFoundException('ROUND_NOT_FOUND');
    if (round.status !== 'draft') throw new ConflictException('ROUND_LOCKED');
    if (round.kind !== 'correction') throw new BadRequestException('ROUND_NOT_CORRECTION');
    const snap = await this.prisma.findingSnapshot.findUnique({
      where: { findingId_roundId: { findingId, roundId } },
      select: { id: true },
    });
    if (!snap) throw new NotFoundException('SNAPSHOT_NOT_FOUND');
    await this.prisma.findingSnapshot.update({ where: { id: snap.id }, data: { changeNote: note.trim() || null } });
    return this.changes(roundId);
  }
}
