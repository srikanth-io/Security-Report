import { Inject, Injectable } from '@nestjs/common';
import type {
  AppendixDVM,
  EvidenceRegisterRow,
  FindingVM,
  OwaspCoverageRow,
  ReportViewModel,
  RoadmapBucketVM,
  RoadmapVM,
  RoundHistoryRow,
  Severity,
  Status,
  StatusHistoryNode,
} from '@vapt/shared';
import { severityFromScore } from '@vapt/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { CorrectionService } from '../correction/correction.service';
import { FileBlobService } from '../files/file-blob.service';

/**
 * Builds a ReportViewModel for one round from the database.
 *
 * This is the step that proves the API is no longer a scaffold: the same
 * ReportViewModel shape that packages/report consumes now comes from SQLite,
 * not a TypeScript literal.
 */
@Injectable()
export class ViewModelLoader {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(CorrectionService) private readonly corrections: CorrectionService,
    @Inject(FileBlobService) private readonly blobs: FileBlobService,
  ) {}

  /** Correction change list for the report; left out when there is nothing to list. */
  private async correctionVm(roundId: string) {
    const c = await this.corrections.changes(roundId);
    if (!c || (!c.findings.length && !c.narrative.length && !c.roadmapChanged)) return undefined;
    return {
      sourceLabel: c.sourceLabel,
      findings: c.findings.map((f) => ({ code: f.code, title: f.title, fields: [...f.fields], note: f.changeNote ?? undefined })),
      narrative: [...c.narrative],
      roadmapChanged: c.roadmapChanged,
    };
  }

  async load(roundId: string): Promise<ReportViewModel | null> {
    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      include: {
        engagement: {
          include: {
            client: true,
            phases: { orderBy: { order: 'asc' } },
            tools: { orderBy: { order: 'asc' } },
            rounds: { orderBy: { seq: 'asc' } },
            scopeAssets: { orderBy: { order: 'asc' } },
            scopeNotes: true,
            testAccounts: true,
            incidents: { orderBy: { date: 'asc' } },
          },
        },
        narrative: true,
        roadmapBuckets: { include: { items: { orderBy: { order: 'asc' } } } },
      },
    });
    if (!round) return null;

    const [glossary, references] = await Promise.all([
      this.prisma.glossaryTerm.findMany({ orderBy: { term: 'asc' } }),
      this.prisma.reference.findMany({ orderBy: { label: 'asc' } }),
    ]);

    const eng = round.engagement;

    // Every round of this engagement, oldest first — needed for the version
    // history table, the status matrix and firstSeen / lastTested lookups.
    const roundsInOrder = eng.rounds;
    const roundsById = new Map(roundsInOrder.map((r) => [r.id, r]));

    // Snapshots for the current round, in report order.
    const currentSnapshots = await this.prisma.findingSnapshot.findMany({
      where: { roundId: round.id },
      include: {
        finding: true,
        steps: { orderBy: { order: 'asc' } },
        remediation: { orderBy: { order: 'asc' } },
        evidence: { orderBy: { order: 'asc' } },
      },
      orderBy: [{ cvssScore: 'desc' }],
    });

    const liveStatuses: Status[] = [
      'Potential',
      'Confirmed',
      'Retest Required',
      'Retest Failed',
    ];
    const live = currentSnapshots.filter((s) =>
      liveStatuses.includes(s.status as Status),
    );

    const severityTotals = {
      Critical: 0,
      High: 0,
      Medium: 0,
      Low: 0,
      Informational: 0,
    };
    for (const s of live) {
      severityTotals[s.severity as Severity] += 1;
    }

    // closedSinceInitial = findings Closed as of the current round. Counting
    // across every round would count a finding once per round it was closed in.
    const closedCount = await this.prisma.findingSnapshot.count({
      where: { roundId: round.id, status: 'Closed' },
    });

    // -------------------------------------------------- version history table
    const versionHistory: RoundHistoryRow[] = [];
    for (let i = 0; i < roundsInOrder.length; i++) {
      const r = roundsInOrder[i];
      versionHistory.push({
        label: r.label,
        date: r.reportDate.toISOString(),
        build: r.testedAppVersion,
        summary: r.notes ?? '',
        isCurrent: r.id === round.id,
      });
    }

    // ------------------------------------------------------ roadmap buckets vm
    const emptyBucket: RoadmapBucketVM = { timeline: '', items: [] };
    const roadmap: RoadmapVM = { P0: emptyBucket, P1: emptyBucket, P2: emptyBucket, extra: [] };
    const sortedBuckets = [...round.roadmapBuckets].sort((a, b) => a.priority.localeCompare(b.priority, undefined, { numeric: true }));
    for (const b of sortedBuckets) {
      const bvm: RoadmapBucketVM = {
        timeline: b.timeline,
        items: b.items.map((it) => {
          const ids: string[] = JSON.parse(it.findingIds || '[]');
          return { findingCode: ids[0] ?? '', actionText: it.actionText };
        }),
      };
      if (b.priority === 'P0' || b.priority === 'P1' || b.priority === 'P2') roadmap[b.priority] = bvm;
      else roadmap.extra!.push({ ...bvm, priority: b.priority, label: b.label?.trim() || b.priority });
    }

    // ---------------------------------------------- findings vm (ordered)
    const severityOrder: Record<Severity, number> = {
      Critical: 0,
      High: 1,
      Medium: 2,
      Low: 3,
      Informational: 4,
    };
    const orderedSnapshots = [...currentSnapshots].sort((a, b) => {
      const sa = severityOrder[a.severity as Severity] ?? 99;
      const sb = severityOrder[b.severity as Severity] ?? 99;
      if (sa !== sb) return sa - sb;
      return b.cvssScore - a.cvssScore;
    });

    // Pre-fetch each finding's full history so we can build firstSeen /
    // lastTested labels, the status-history strip, and - for retest rounds -
    // stitch previous rounds' evidence onto the current snapshot as "before"
    // context (CLAUDE.md §6 "carry previous evidence as before evidence").
    // The previous evidence rows stay owned by the earlier (locked) round
    // and keep their original roundLabel; they are rendered alongside the
    // current round's new "after" evidence instead of being duplicated in
    // the database.
    const findingIds = orderedSnapshots.map((s) => s.findingId);
    const allSnapshots = await this.prisma.findingSnapshot.findMany({
      where: { findingId: { in: findingIds } },
      orderBy: { round: { seq: 'asc' } },
      include: {
        round: true,
        finding: true,
        evidence: { orderBy: { order: 'asc' } },
      },
    });
    const historyByFinding = new Map<string, typeof allSnapshots>();
    for (const s of allSnapshots) {
      if (!historyByFinding.has(s.findingId)) historyByFinding.set(s.findingId, []);
      historyByFinding.get(s.findingId)!.push(s);
    }

    const findings: FindingVM[] = orderedSnapshots.map((snap) => {
      const f = snap.finding;
      const history = historyByFinding.get(f.id) ?? [];
      const firstSeen = roundsById.get(f.firstSeenRoundId);
      const statusHistory: StatusHistoryNode[] = history.map((h) => ({
        roundLabel: h.round.label,
        date: h.round.reportDate.toISOString(),
        status: h.status as Status,
        reason: historyReason(h, history),
        isCurrent: h.roundId === round.id,
      }));

      return {
        code: f.code,
        title: f.title,
        shortTitle: f.shortTitle ?? undefined,
        severity: snap.severity as Severity,
        cvssScore: snap.cvssScore,
        cvssVector: snap.cvssVector,
        status: snap.status as Status,
        owaspTop10: f.owaspTop10 ?? undefined,
        owaspApi: f.owaspApi ?? undefined,
        cweIds: f.cweIds ? JSON.parse(f.cweIds) : undefined,
        affectedAsset: f.affectedAsset ?? undefined,
        firstSeenRoundLabel: firstSeen?.label ?? '',
        lastTestedRoundLabel: `${round.label} · build ${round.testedAppVersion}`,
        description: safeJsonArray(snap.description),
        businessImpact: snap.impact ? safeJsonArray(snap.impact) : undefined,
        statusHistory: statusHistory.length > 1 ? statusHistory : undefined,
        steps: snap.steps.map((s) => ({
          n: s.order,
          text: s.text,
          command: s.command ?? undefined,
        })),
        expectedResult: snap.expectedResult ?? undefined,
        actualResult: snap.actualResult ?? undefined,
        // Render-time stitching: earlier rounds' evidence is shown as
        // "before" context on a retest round, in chronological order,
        // then this round's own evidence follows. Each row keeps its
        // originating roundLabel so the figure caption and the status
        // pill show which round it came from. Nothing is copied in the
        // DB — the locked earlier rounds still own their rows.
        evidence: buildEvidenceForFinding(snap, history, round),
        remediation: snap.remediation.map((r) => ({
          priority: r.priority as FindingVM['remediation'][number]['priority'],
          text: r.text,
        })),
        roundNote: snap.roundNote ?? undefined,
      };
    });

    // ------------------------------------------------ Appendix D matrix
    const allFindings = await this.prisma.finding.findMany({
      where: { engagementId: eng.id },
      include: { snapshots: { include: { round: true } } },
      orderBy: { code: 'asc' },
    });

    const appendixD: AppendixDVM = {
      rounds: [...roundsInOrder]
        .reverse()
        .filter((r) => r.kind !== 'initial' || roundsInOrder.length === 1)
        .map((r) => {
          // Compare this round's statuses with the previous round (by seq-1)
          // to derive closed / failed / reopened / new / notRetested counts.
          const prev = roundsInOrder.find((p) => p.seq === r.seq - 1);
          let closed = 0,
            failed = 0,
            reopened = 0,
            newCount = 0,
            retested = 0;
          for (const f of allFindings) {
            const hereSnap = f.snapshots.find((s) => s.roundId === r.id);
            if (!hereSnap) continue;
            retested += 1;
            if (hereSnap.status === 'Closed') closed += 1;
            else if (hereSnap.status === 'Retest Failed') failed += 1;
            else if (prev) {
              const prevSnap = f.snapshots.find((s) => s.roundId === prev.id);
              if (prevSnap?.status === 'Closed' && hereSnap.status === 'Confirmed') {
                reopened += 1;
              }
              if (!prevSnap) newCount += 1;
            }
          }
          const notRetested = allFindings.length - retested;
          return {
            label: r.label,
            isCurrent: r.id === round.id,
            testedBuild: r.testedAppVersion,
            closed,
            failed,
            reopened,
            newCount,
            notRetested,
            retested,
          };
        }),
      statusByRound: allFindings.map((f) => ({
        code: f.code,
        title: f.shortTitle ?? f.title,
        statuses: roundsInOrder.map((r) => {
          const snap = f.snapshots.find((s) => s.roundId === r.id);
          if (!snap) {
            // If the finding was first seen after this round, mark as not yet
            // found; otherwise it was simply not retested here.
            const firstSeenSeq = roundsById.get(f.firstSeenRoundId)?.seq ?? 1;
            return {
              roundLabel: r.label,
              status: r.seq < firstSeenSeq ? 'Not yet found' : 'Not retested',
            } as AppendixDVM['statusByRound'][number]['statuses'][number];
          }
          return { roundLabel: r.label, status: snap.status as Status };
        }),
      })),
      roundNote: round.notes
        ? { roundLabel: round.label, text: round.notes }
        : undefined,
    };

    // ----------------------------------------- OWASP Top 10 coverage (A.3)
    const owaspCoverage: OwaspCoverageRow[] = owaspCategories.map((cat) => {
      const matching = currentSnapshots.filter((s) =>
        (s.finding.owaspTop10 ?? '').startsWith(cat.prefix),
      );
      return {
        code: cat.code,
        state: matching.length
          ? 'tested-with-findings'
          : 'tested-no-findings',
        findingCount: matching.length,
      };
    });

    // Evidence images go into the HTML as data: URLs read from blob storage
    // (the renderer has no file or network access).
    for (const f of findings) {
      for (const e of f.evidence as { src?: string; blobId?: string | null }[]) {
        if (e.blobId) e.src = (await this.blobs.dataUrl(e.blobId)) ?? undefined;
        delete e.blobId;
      }
    }

    // ----------------------------------- evidence register (Appendix C)
    // Only this round's own evidence enters the register. Rows stitched in
    // from earlier rounds are context on the finding pages and are already
    // listed in the earlier rounds' registers.
    const evidenceRegister: EvidenceRegisterRow[] = [];
    let figureN = 1;
    for (const snap of orderedSnapshots) {
      for (const e of snap.evidence) {
        evidenceRegister.push({
          figureNumber: figureN++,
          findingCode: snap.finding.code,
          caption: e.caption,
          phase: e.phase as 'before' | 'after',
          roundLabel: round.label,
        });
      }
    }

    return {
      classification: eng.classification,
      engagement: {
        clientName: eng.client.name,
        clientReference: eng.clientReference,
        title: eng.title,
        targetName: eng.targetName,
        environment: eng.environment,
        approach: eng.approach,
        frameworks: safeJsonArray(eng.frameworks) as string[],
        preparedBy: eng.preparedBy,
        windowStart: eng.windowStart.toISOString(),
        windowEnd: eng.windowEnd.toISOString(),
        testCasesExecuted: eng.testCasesExecuted,
        phaseCount: eng.phases.length,
      },
      round: {
        label: round.label,
        kind: round.kind as ReportViewModel['round']['kind'],
        seq: round.seq,
        reportDate: round.reportDate.toISOString(),
        testedAppVersion: round.testedAppVersion,
        note: round.notes ?? undefined,
      },
      versionHistory,
      correctionChanges: await this.correctionVm(round.id),
      severityTotals: {
        ...severityTotals,
        closedSinceInitial: closedCount,
      },
      findings,
      narrative: {
        executiveSummary: round.narrative?.executiveSummary ?? '',
        riskPostureText: round.narrative?.riskPostureText ?? '',
        conclusion: round.narrative?.conclusion ?? '',
      },
      scope: {
        assets: eng.scopeAssets.map((a) => ({
          name: a.name,
          url: a.url ?? undefined,
          stackNotes: a.stackNotes ?? undefined,
        })),
        exclusions: eng.scopeNotes
          .filter((n) => n.kind === 'exclusion')
          .map((n) => n.text),
        constraints: eng.scopeNotes
          .filter((n) => n.kind === 'constraint')
          .map((n) => n.text),
      },
      methodology: {
        phases: eng.phases.map((p) => ({ name: p.name, status: p.status })),
        tools: eng.tools.map((t) => ({ name: t.name, use: t.use })),
      },
      roadmap,
      testAccounts: eng.testAccounts.map((a) => ({
        role: a.role,
        tenant: a.tenant ?? undefined,
        maskedIdentifier: a.maskedIdentifier,
        notes: a.notes ?? undefined,
      })),
      incidents: eng.incidents.map((i) => ({
        date: i.date.toISOString(),
        description: i.description,
        cleanupStatus: i.cleanupStatus,
      })),
      glossary: glossary.map((g) => ({ term: g.term, definition: g.definition })),
      references: references.map((r) => ({ label: r.label, url: r.url })),
      owaspCoverage,
      evidenceRegister,
      appendixD,
    };
  }
}

const owaspCategories: { code: string; prefix: string }[] = [
  { code: 'A01:2025 Broken Access Control', prefix: 'A01' },
  { code: 'A02:2025 Cryptographic Failures', prefix: 'A02' },
  { code: 'A03:2025 Injection', prefix: 'A03' },
  { code: 'A04:2025 Insecure Design', prefix: 'A04' },
  { code: 'A05:2025 Security Misconfiguration', prefix: 'A05' },
  { code: 'A06:2025 Vulnerable and Outdated Components', prefix: 'A06' },
  { code: 'A07:2025 Identification and Authentication Failures', prefix: 'A07' },
  { code: 'A08:2025 Software and Data Integrity Failures', prefix: 'A08' },
  { code: 'A09:2025 Security Logging and Monitoring Failures', prefix: 'A09' },
  { code: 'A10:2025 Server-Side Request Forgery (SSRF)', prefix: 'A10' },
];

function safeJsonArray(s: string): any[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/**
 * Build the renderer-visible evidence list for a snapshot. On a retest round,
 * prepend the earlier rounds' evidence (in chronological order) so the finding
 * page shows the before-context the earlier rounds left on record, then the
 * current round's own evidence. Each row keeps its true roundLabel so the
 * figure caption shows which round it came from.
 *
 * Earlier rounds whose only evidence is "before" from v1.0 are still useful —
 * they document the vulnerability; the renderer displays them tagged with the
 * originating round so the reader can tell them apart from this round's work.
 */
function buildEvidenceForFinding(
  current: {
    evidence: { caption: string; phase: string; blobId: string | null; order: number }[];
    roundId: string;
  },
  history: { roundId: string; round: { label: string; seq: number }; evidence: { caption: string; phase: string; blobId: string | null; order: number }[] }[],
  round: { id: string; label: string; kind: string },
) {
  const out: {
    caption: string;
    phase: 'before' | 'after';
    roundLabel: string;
    src?: string;
    blobId: string | null;
  }[] = [];

  // Earlier rounds, oldest first; skip the current one.
  for (const past of history) {
    if (past.roundId === current.roundId) continue;
    if (!past.evidence.length) continue;
    for (const e of past.evidence) {
      out.push({
        caption: e.caption,
        phase: e.phase as 'before' | 'after',
        roundLabel: past.round.label,
        blobId: e.blobId,
      });
    }
  }
  for (const e of current.evidence) {
    out.push({
      caption: e.caption,
      phase: e.phase as 'before' | 'after',
      roundLabel: round.label,
      blobId: e.blobId,
    });
  }
  return out;
}

function historyReason(
  h: { status: string; roundId: string },
  all: { status: string }[],
): string | undefined {
  // Compact one-liner reasons so the strip reads at a glance. The real
  // product lets the tester write these; derivation is a stand-in.
  if (all[0].status === h.status && all.length === 1) return 'First seen';
  if (h.status === 'Closed') return 'Original PoC no longer reproduces';
  if (h.status === 'Retest Failed') return 'Original behaviour still reproduces';
  if (h.status === 'Confirmed' && all.some((x) => x.status === 'Closed'))
    return 'Reopened after previous closure';
  return undefined;
}

// Prevent unused-import warnings while severityFromScore is reserved for later
// validation work (CLAUDE.md §13); keep it imported from @vapt/shared.
void severityFromScore;
