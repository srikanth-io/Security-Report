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
} from '@security-report/shared';
import { OWASP_TOP_10_2025, owaspTop10Label, severityFromScore } from '@security-report/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { DEFAULT_ISSUER, ISSUERS, type IssuerId } from './issuers';
import { CorrectionService } from '../correction/correction.service';
import { FileBlobService } from '../files/file-blob.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { fillNarrative, narrativeCounts } from './narrative-counts';
import { inReportOrder } from './report-order';
import { ReportTextService } from './report-text.service';
import { sampleReport } from './sample-report';
import { currentCompany } from '../../prisma/company-context';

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
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
    @Inject(CorrectionService) private readonly corrections: CorrectionService,
    @Inject(FileBlobService) private readonly blobs: FileBlobService,
    @Inject(ReportTextService) private readonly texts: ReportTextService,
  ) {}

  /**
   * The issuer (fixed in code, picked in Settings → People: SwiftAnt or no
   * company), the client's logo (data: URL) and accent colour.
   */
  private async branding(organizationId: string, client: { logoBlobId: string | null; brandColor: string | null }) {
    const org = await this.organizations.issuerSettings(organizationId);
    const known = org && org.reportIssuer in ISSUERS ? ISSUERS[org.reportIssuer as IssuerId] : null;
    const pick = org?.reportIssuer === 'none' ? null : known ?? ISSUERS[DEFAULT_ISSUER];
    const [issuerLogo, clientLogo] = await Promise.all([
      pick && org?.logoBlobId ? this.blobs.dataUrl(org.logoBlobId) : null,
      client.logoBlobId ? this.blobs.dataUrl(client.logoBlobId) : null,
    ]);
    const issuer = pick
      ? { name: pick.name, logo: issuerLogo ?? (org?.issuerLogoRemoved ? undefined : 'builtin') }
      : null;
    return {
      issuer,
      clientLogo: clientLogo ?? undefined,
      accent: client.brandColor ?? undefined,
    };
  }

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

  /** The made-up report, with this company's own issuer, wording, glossary and references. */
  async sample(): Promise<ReportViewModel> {
    const [glossary, references, reportText, branding] = await Promise.all([
      this.prisma.glossaryTerm.findMany({ orderBy: { term: 'asc' }, select: { term: true, definition: true } }),
      this.prisma.reference.findMany({ orderBy: { label: 'asc' }, select: { label: true, url: true } }),
      this.texts.custom(),
      this.branding(currentCompany().organizationId, { logoBlobId: null, brandColor: null }),
    ]);
    return sampleReport({ glossary, references, reportText, branding });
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
            testCases: { select: { owaspRef: true, result: true } },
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
        finding: { include: { linksFrom: true, linksTo: true } },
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
    // Roadmap items store finding ids; the report prints their codes.
    const codeById = new Map(
      (await this.prisma.finding.findMany({ where: { engagementId: eng.id }, select: { id: true, code: true } })).map((f) => [f.id, f.code]),
    );
    const emptyBucket: RoadmapBucketVM = { timeline: '', items: [] };
    const roadmap: RoadmapVM = { P0: emptyBucket, P1: emptyBucket, P2: emptyBucket, extra: [] };
    const sortedBuckets = [...round.roadmapBuckets].sort((a, b) => a.priority.localeCompare(b.priority, undefined, { numeric: true }));
    for (const b of sortedBuckets) {
      const bvm: RoadmapBucketVM = {
        timeline: b.timeline,
        label: b.label?.trim() || undefined,
        items: b.items.map((it) => {
          const codes = (JSON.parse(it.findingIds || '[]') as string[]).map((id) => codeById.get(id) ?? id);
          return { findingCode: codes[0] ?? '', findingCodes: codes, actionText: it.actionText };
        }),
      };
      if (b.priority === 'P0' || b.priority === 'P1' || b.priority === 'P2') roadmap[b.priority] = bvm;
      else roadmap.extra!.push({ ...bvm, priority: b.priority, label: b.label?.trim() || b.priority });
    }

    // ---------------------------------------------- findings vm (ordered)
    const orderedSnapshots = inReportOrder(currentSnapshots);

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

    const roundCodes = new Map(orderedSnapshots.map((s) => [s.findingId, s.finding.code]));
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
        owaspTop10: f.owaspTop10 ? owaspTop10Label(f.owaspTop10) : undefined,
        owaspApi: f.owaspApi ?? undefined,
        cweIds: f.cweIds ? JSON.parse(f.cweIds) : undefined,
        affectedAsset: f.affectedAsset ?? undefined,
        relatedCodes: relatedCodes(f, roundCodes),
        firstSeenRoundLabel: firstSeen?.label ?? '',
        lastTestedRoundLabel: `${round.label} · build ${round.testedAppVersion}`,
        description: safeJsonArray(snap.description),
        evidenceIntro: snap.evidenceIntro ?? undefined,
        closureCriterion: f.closureCriterion ?? undefined,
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
    const cases = eng.testCases;
    const casesRun = cases.filter((c) => c.result !== 'not-tested').length;
    const untested = untestedCategories(cases);
    const owaspCoverage: OwaspCoverageRow[] = OWASP_TOP_10_2025.map((code) => {
      const matching = currentSnapshots.filter((s) =>
        owaspTop10Label(s.finding.owaspTop10 ?? '').startsWith(code.slice(0, 3)),
      );
      return {
        code,
        state: matching.length ? 'tested-with-findings' : untested(code) ? 'not-tested' : 'tested-no-findings',
        findingCount: matching.length,
      };
    });

    // Evidence images go into the HTML as data: URLs read from blob storage
    // (the renderer has no file or network access).
    for (const f of findings) {
      for (const e of f.evidence as { src?: string; text?: string; blobId?: string | null }[]) {
        const url = e.blobId ? await this.blobs.dataUrl(e.blobId) : null;
        if (url?.startsWith('data:text/plain')) e.text = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64').toString('utf8');
        else e.src = url ?? undefined;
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
        clientLegalName: eng.client.legalName ?? undefined,
        clientAddress: eng.client.address ?? undefined,
        clientWebsite: eng.client.website ?? undefined,
        clientReference: eng.clientReference,
        title: eng.title,
        targetName: eng.targetName,
        environment: eng.environment,
        approach: eng.approach,
        frameworks: safeJsonArray(eng.frameworks) as string[],
        preparedBy: eng.preparedBy,
        platformOperator: eng.platformOperator ?? undefined,
        windowStart: eng.windowStart?.toISOString() ?? '',
        windowEnd: eng.windowEnd?.toISOString() ?? '',
        testCasesExecuted: casesRun || eng.testCasesExecuted,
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
      narrative: fillNarrative({
        executiveSummary: round.narrative?.executiveSummary ?? '',
        riskPostureText: round.narrative?.riskPostureText ?? '',
        riskRating: round.narrative?.riskRating || undefined,
        rootCauses: round.narrative?.rootCauses || undefined,
        businessConsequences: round.narrative?.businessConsequences || undefined,
        strategicRecommendations: round.narrative?.strategicRecommendations || undefined,
        conclusion: round.narrative?.conclusion ?? '',
      }, narrativeCounts(round.id, currentSnapshots, casesRun || eng.testCasesExecuted)),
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
        phases: eng.phases.map((p) => ({ name: p.name, status: p.status, description: p.description ?? undefined })),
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
      owaspApiNotTested: Array.from({ length: 10 }, (_, i) => `API${i + 1}`).filter(untested),
      reportText: {
        ...(await this.texts.custom()),
        // The client's own wording replaces the Settings disclaimer.
        ...(eng.client.reportDisclaimer ? { disclaimer: eng.client.reportDisclaimer } : {}),
        ...(eng.client.reportFooter ? { footer: eng.client.reportFooter } : {}),
      },
      branding: await this.branding(eng.organizationId, eng.client),
      evidenceRegister,
      appendixD,
    };
  }
}

/** Codes of the findings related to this one that are in the same round. */
function relatedCodes(
  f: { linksFrom: { toFindingId: string }[]; linksTo: { fromFindingId: string }[] },
  roundCodes: Map<string, string>,
): string[] | undefined {
  const ids = [...f.linksFrom.map((l) => l.toFindingId), ...f.linksTo.map((l) => l.fromFindingId)];
  const codes = ids.flatMap((id) => roundCodes.get(id) ?? []).sort();
  return codes.length ? codes : undefined;
}

/**
 * Tells whether a category (A01…, API1…) was left untested. The checklist
 * decides: without any case run for that list there is nothing to judge by, so
 * the category is not called untested.
 */
function untestedCategories(cases: { owaspRef: string | null; result: string }[]) {
  const codeOf = (ref: string) => owaspTop10Label(ref).split(/[:\s]/)[0]!.toUpperCase();
  const run = new Set(cases.filter((c) => c.owaspRef && (c.result === 'pass' || c.result === 'fail')).map((c) => codeOf(c.owaspRef!)));
  const listOf = (code: string) => (code.startsWith('API') ? 'API' : 'A');
  const listsRun = new Set([...run].map(listOf));
  return (category: string) => {
    const code = codeOf(category);
    return listsRun.has(listOf(code)) && !run.has(code);
  };
}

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
// validation work (CLAUDE.md §13); keep it imported from @security-report/shared.
void severityFromScore;
