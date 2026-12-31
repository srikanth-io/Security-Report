import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  FINDINGS_BUNDLE_FORMAT,
  isValidVector,
  scoreVector,
  severityFromScore,
  type BundleFinding,
  type ImportFindings,
  type ImportTestCases,
} from '@security-report/shared';
import { PrismaService } from '../../prisma/prisma.service';

const UNSCORED_VECTOR = 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:N/A:N';

function arr(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}
const opt = (v: string | null | undefined) => (v && v.trim() ? v : undefined);

/**
 * Finding + coverage import/export (v2). Export takes each finding's latest
 * snapshot as text (no evidence, no status history). Import writes findings
 * as Potential into the draft round with new codes, and test cases into the
 * engagement's coverage checklist.
 */
@Injectable()
export class TransferService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async exportFindings(engagementId: string) {
    const eng = await this.prisma.engagement.findUnique({ where: { id: engagementId }, select: { id: true, title: true } });
    if (!eng) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
    const findings = await this.prisma.finding.findMany({
      where: { engagementId },
      orderBy: { code: 'asc' },
      include: {
        snapshots: {
          orderBy: { round: { seq: 'desc' } },
          take: 1,
          include: { steps: { orderBy: { order: 'asc' } }, remediation: { orderBy: { order: 'asc' } } },
        },
      },
    });
    const out: BundleFinding[] = findings.map((f) => {
      const s = f.snapshots[0];
      return {
        code: f.code,
        title: f.title,
        shortTitle: opt(f.shortTitle),
        owaspTop10: opt(f.owaspTop10),
        owaspApi: opt(f.owaspApi),
        cweIds: arr(f.cweIds).slice(0, 10),
        affectedAsset: opt(f.affectedAsset),
        closureCriterion: opt(f.closureCriterion),
        cvssVector: s?.cvssVector,
        description: arr(s?.description),
        impact: arr(s?.impact),
        expectedResult: opt(s?.expectedResult),
        actualResult: opt(s?.actualResult),
        steps: (s?.steps ?? []).map((x) => ({ text: x.text, command: opt(x.command) })),
        remediation: (s?.remediation ?? []).map((x) => ({ priority: x.priority as BundleFinding['remediation'][number]['priority'], text: x.text })),
      };
    });
    return { format: FINDINGS_BUNDLE_FORMAT, version: 1, exportedAt: new Date().toISOString(), source: eng.title, findings: out };
  }

  async importFindings(roundId: string, input: ImportFindings) {
    return this.prisma.$transaction(
      async (tx) => {
        const round = await tx.round.findUnique({ where: { id: roundId }, select: { status: true, engagementId: true } });
        if (!round) throw new NotFoundException('ROUND_NOT_FOUND');
        if (round.status !== 'draft') throw new ConflictException('ROUND_LOCKED');

        const existing = await tx.finding.findMany({ where: { engagementId: round.engagementId }, select: { title: true } });
        const titles = new Set(existing.map((f) => f.title.trim().toLowerCase()));
        const created: Array<{ id: string; code: string; title: string }> = [];
        let skipped = 0;

        for (const b of input.findings) {
          const key = b.title.trim().toLowerCase();
          if (input.skipExisting && titles.has(key)) {
            skipped++;
            continue;
          }
          titles.add(key);
          const eng = await tx.engagement.update({
            where: { id: round.engagementId },
            data: { nextFindingSeq: { increment: 1 } },
            select: { nextFindingSeq: true },
          });
          const code = `F-${String(eng.nextFindingSeq - 1).padStart(3, '0')}`;
          const vector = b.cvssVector && isValidVector(b.cvssVector) ? b.cvssVector : UNSCORED_VECTOR;
          const score = Number(scoreVector(vector).toFixed(1));
          const f = await tx.finding.create({
            data: {
              engagementId: round.engagementId,
              code,
              title: b.title,
              shortTitle: b.shortTitle,
              owaspTop10: b.owaspTop10,
              owaspApi: b.owaspApi,
              cweIds: JSON.stringify(b.cweIds),
              affectedAsset: b.affectedAsset,
              closureCriterion: b.closureCriterion,
              importSource: JSON.stringify({ source: 'bundle', originalCode: b.code ?? null }),
              firstSeenRoundId: roundId,
              snapshots: {
                create: {
                  roundId,
                  status: 'Potential',
                  severity: severityFromScore(score),
                  cvssVector: vector,
                  cvssScore: score,
                  description: JSON.stringify(b.description.length ? b.description : [b.title]),
                  impact: b.impact.length ? JSON.stringify(b.impact) : null,
                  expectedResult: b.expectedResult,
                  actualResult: b.actualResult,
                  steps: { create: b.steps.map((s, i) => ({ order: i, text: s.text, command: s.command })) },
                  remediation: { create: b.remediation.map((r, i) => ({ order: i, priority: r.priority, text: r.text })) },
                },
              },
            },
            select: { id: true, code: true, title: true },
          });
          created.push(f);
        }
        return { created, skipped };
      },
      { timeout: 60_000 },
    );
  }

  async importTestCases(engagementId: string, input: ImportTestCases) {
    const eng = await this.prisma.engagement.findUnique({ where: { id: engagementId }, select: { id: true } });
    if (!eng) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
    const [phases, existing] = await Promise.all([
      this.prisma.methodPhase.findMany({ where: { engagementId }, select: { id: true, name: true, order: true } }),
      this.prisma.testCase.findMany({ where: { engagementId }, select: { id: true, code: true } }),
    ]);
    // "Authentication" or "3 Authentication" (the CSV export's form) both match.
    const phaseId = (name?: string) => {
      if (!name) return undefined;
      const n = name.toLowerCase().trim();
      return phases.find((p) => p.name.toLowerCase() === n || `${p.order} ${p.name}`.toLowerCase() === n)?.id;
    };
    const byCode = new Map(existing.map((e) => [e.code.toLowerCase(), e.id]));
    const seen = new Set<string>();
    let created = 0;
    let updated = 0;
    let skipped = 0;
    let unmatchedPhase = 0;

    await this.prisma.$transaction(
      async (tx) => {
        for (const r of input.rows) {
          const key = r.code.toLowerCase();
          if (seen.has(key)) {
            skipped++;
            continue;
          }
          seen.add(key);
          const pid = phaseId(r.phase);
          if (r.phase && !pid) unmatchedPhase++;
          const id = byCode.get(key);
          if (id) {
            if (input.mode === 'update') {
              await tx.testCase.update({
                where: { id },
                data: { title: r.title, phaseId: pid ?? null, owaspRef: r.owaspRef ?? null, ...(r.result ? { result: r.result } : {}) },
              });
              updated++;
            } else skipped++;
            continue;
          }
          await tx.testCase.create({
            data: { engagementId, code: r.code, title: r.title, phaseId: pid, owaspRef: r.owaspRef, result: r.result ?? 'not-tested' },
          });
          created++;
        }
      },
      { timeout: 60_000 },
    );
    return { created, updated, skipped, unmatchedPhase };
  }
}
