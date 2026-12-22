import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { isValidVector } from '@vapt/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { FileBlobService } from '../files/file-blob.service';

/**
 * Pre-issue validator for a round (CLAUDE.md §13).
 *
 * Returns BOTH blocking failures and warnings. The caller decides what to
 * do with them:
 *   - the frontend's "Preview and issue" screen shows them side-by-side
 *     so the tester can clear blockers and tick through warnings;
 *   - POST /rounds/:id/issue reuses this service and refuses when
 *     `blocking.length > 0`.
 *
 * Every item is a short code + short label pair with an entity pointer
 * the frontend can click to jump to the offending record. No prose.
 */

export type ValidationCode =
  // blocking
  | 'ENGAGEMENT_COVER_INCOMPLETE'
  | 'NARRATIVE_INCOMPLETE'
  | 'FINDING_MISSING_DESCRIPTION'
  | 'FINDING_MISSING_IMPACT'
  | 'FINDING_MISSING_STEPS'
  | 'FINDING_MISSING_REMEDIATION'
  | 'FINDING_MISSING_CVSS'
  | 'FINDING_MISSING_EVIDENCE'
  | 'FINDING_EVIDENCE_DISK_MISSING'
  | 'FINDING_PENDING_RETEST'
  | 'FINDING_NOT_IN_ROADMAP'
  // warnings
  | 'SECRET_LIKE_IN_FINDING'
  | 'UNKNOWN_FINDING_REFERENCE'
  | 'FAILED_TEST_CASE_NO_FINDING'
  | 'CLOSED_FINDING_NO_AFTER_EVIDENCE';

export interface ValidationItem {
  code: ValidationCode;
  entity: 'engagement' | 'round' | 'finding' | 'snapshot' | 'evidence' | 'testCase';
  entityId?: string;
  // One short label for the UI — not display text, just an anchor.
  // The frontend maps the code to localised text; the label tells the
  // user *which* record it is about.
  label?: string;
  // Optional pointer for the frontend to jump to a sub-record.
  childId?: string;
}

export interface ValidationResult {
  blocking: ValidationItem[];
  warnings: ValidationItem[];
}

const LIVE_STATUSES = new Set([
  'Potential',
  'Confirmed',
  'Retest Required',
  'Retest Failed',
]);

/** Statuses that need at least one evidence file in this round. */
const EVIDENCE_REQUIRED = new Set(['Confirmed', 'Closed', 'Retest Failed']);

/**
 * Patterns that look like credentials. Short, deliberately noisy —
 * warnings only, so the tester can glance over a false positive.
 */
const SECRET_PATTERNS: Array<{ re: RegExp; }> = [
  { re: /\b(?:password|passwd|pwd|secret|token|api[_-]?key|bearer)\s*[:=]\s*\S{4,}/i },
  { re: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/ },        // AWS access key id
  { re: /\bAIza[0-9A-Za-z_-]{35}\b/ },            // Google API key
  { re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ }, // JWT
  { re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },     // Slack
  { re: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/ },
];

@Injectable()
export class ValidationService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(FileBlobService) private readonly blobs: FileBlobService,
  ) {}

  async validate(roundId: string): Promise<ValidationResult> {
    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      include: {
        engagement: true,
        narrative: true,
        roadmapBuckets: { include: { items: true } },
      },
    });
    if (!round) throw new NotFoundException('ROUND_NOT_FOUND');

    const blocking: ValidationItem[] = [];
    const warnings: ValidationItem[] = [];

    this.checkEngagementCover(round.engagement, blocking);
    this.checkNarrative(round, blocking);

    const snapshots = await this.prisma.findingSnapshot.findMany({
      where: { roundId },
      include: {
        finding: true,
        steps: true,
        remediation: true,
        evidence: true,
      },
    });

    const findingCodeIndex = await this.loadFindingCodeIndex(round.engagementId);
    const findingIdsInRoadmap = this.collectRoadmapFindingIds(round.roadmapBuckets);

    for (const snap of snapshots) {
      this.checkSnapshotCompleteness(snap, blocking);
      this.checkEvidenceGates(snap, blocking, warnings);
      this.checkRoadmapCoverage(snap, findingIdsInRoadmap, blocking);
      this.checkPendingRetest(snap, blocking);
      this.scanSecrets(snap, warnings);
      this.scanUnknownReferences(snap, findingCodeIndex, warnings);
    }

    await this.checkEvidenceOnDisk(snapshots, blocking);

    await this.checkTestCases(round.engagementId, warnings);

    return { blocking, warnings };
  }

  // ----------------------------------------------------------- blocking

  private checkEngagementCover(engagement: any, out: ValidationItem[]) {
    const need: string[] = [];
    if (!engagement.title?.trim()) need.push('title');
    if (!engagement.preparedBy?.trim()) need.push('preparedBy');
    if (!engagement.targetName?.trim()) need.push('targetName');
    if (!engagement.environment?.trim()) need.push('environment');
    if (!engagement.approach?.trim()) need.push('approach');
    if (!engagement.windowStart) need.push('windowStart');
    if (!engagement.windowEnd) need.push('windowEnd');
    if (need.length) {
      out.push({
        code: 'ENGAGEMENT_COVER_INCOMPLETE',
        entity: 'engagement',
        entityId: engagement.id,
        label: need.join(','),
      });
    }
  }

  private checkNarrative(round: any, out: ValidationItem[]) {
    const n = round.narrative;
    const missing: string[] = [];
    if (!n?.executiveSummary?.trim()) missing.push('executiveSummary');
    if (!n?.riskPostureText?.trim()) missing.push('riskPostureText');
    if (!n?.conclusion?.trim()) missing.push('conclusion');
    if (missing.length) {
      out.push({
        code: 'NARRATIVE_INCOMPLETE',
        entity: 'round',
        entityId: round.id,
        label: missing.join(','),
      });
    }
  }

  private checkSnapshotCompleteness(snap: any, out: ValidationItem[]) {
    if (!LIVE_STATUSES.has(snap.status)) return;

    const description = safeParseArray(snap.description);
    if (description.length === 0 || description.every((p: string) => !p.trim())) {
      out.push(this.findingItem('FINDING_MISSING_DESCRIPTION', snap));
    }
    const impact = safeParseArray(snap.impact);
    if (impact.length === 0) {
      out.push(this.findingItem('FINDING_MISSING_IMPACT', snap));
    }
    if (!snap.steps?.length) {
      out.push(this.findingItem('FINDING_MISSING_STEPS', snap));
    }
    if (!snap.remediation?.length) {
      out.push(this.findingItem('FINDING_MISSING_REMEDIATION', snap));
    }
    if (!isValidVector(snap.cvssVector)) {
      out.push(this.findingItem('FINDING_MISSING_CVSS', snap));
    }
  }

  private checkEvidenceGates(
    snap: any,
    blocking: ValidationItem[],
    warnings: ValidationItem[],
  ) {
    if (!EVIDENCE_REQUIRED.has(snap.status)) return;
    if (!snap.evidence?.length) {
      blocking.push(this.findingItem('FINDING_MISSING_EVIDENCE', snap));
      return;
    }
    if (snap.status === 'Closed') {
      const hasAfter = snap.evidence.some((e: any) => e.phase === 'after');
      if (!hasAfter) {
        warnings.push(this.findingItem('CLOSED_FINDING_NO_AFTER_EVIDENCE', snap));
      }
    }
  }

  /** Every evidence row must have its stored blob, with bytes matching the hash. */
  private async checkEvidenceOnDisk(snapshots: any[], out: ValidationItem[]) {
    const ids = snapshots.flatMap((s) => (s.evidence ?? []).map((e: any) => e.blobId).filter(Boolean));
    const broken = await this.blobs.broken(ids);
    for (const snap of snapshots) {
      for (const e of snap.evidence ?? []) {
        if (!e.blobId || broken.has(e.blobId)) {
          out.push({
            code: 'FINDING_EVIDENCE_DISK_MISSING',
            entity: 'evidence',
            entityId: e.id,
            label: snap.finding.code,
            childId: snap.finding.id,
          });
        }
      }
    }
  }

  private checkRoadmapCoverage(
    snap: any,
    findingIdsInRoadmap: Set<string>,
    out: ValidationItem[],
  ) {
    if (!LIVE_STATUSES.has(snap.status)) return;
    if (!findingIdsInRoadmap.has(snap.finding.id)) {
      out.push(this.findingItem('FINDING_NOT_IN_ROADMAP', snap));
    }
  }

  private checkPendingRetest(snap: any, out: ValidationItem[]) {
    if (snap.status === 'Retest Required') {
      out.push(this.findingItem('FINDING_PENDING_RETEST', snap));
    }
  }

  // ----------------------------------------------------------- warnings

  private scanSecrets(snap: any, out: ValidationItem[]) {
    const candidates = [
      ...safeParseArray(snap.description),
      ...safeParseArray(snap.impact),
      snap.evidenceIntro ?? '',
      snap.roundNote ?? '',
      ...(snap.steps ?? []).map((s: any) => `${s.text} ${s.command ?? ''}`),
      ...(snap.remediation ?? []).map((r: any) => r.text),
      ...(snap.evidence ?? []).map((e: any) => e.caption ?? ''),
    ];
    for (const text of candidates) {
      for (const p of SECRET_PATTERNS) {
        if (p.re.test(text)) {
          out.push(this.findingItem('SECRET_LIKE_IN_FINDING', snap));
          return; // one warning per snapshot
        }
      }
    }
  }

  private scanUnknownReferences(
    snap: any,
    knownCodes: Map<string, string>,
    out: ValidationItem[],
  ) {
    const text = [
      ...safeParseArray(snap.description),
      ...safeParseArray(snap.impact),
      snap.evidenceIntro ?? '',
      snap.roundNote ?? '',
      ...(snap.steps ?? []).map((s: any) => s.text),
      ...(snap.remediation ?? []).map((r: any) => r.text),
    ].join(' ');
    // Match F-123 or F-123-A, excluding the snapshot's own code so
    // "F-017 reproduces..." doesn't warn on itself.
    const matches = text.match(/\bF-\d{3,}(?:-[A-Z])?\b/g) ?? [];
    for (const code of new Set(matches)) {
      if (code === snap.finding.code) continue;
      if (!knownCodes.has(code)) {
        out.push({
          ...this.findingItem('UNKNOWN_FINDING_REFERENCE', snap),
          label: `${snap.finding.code} -> ${code}`,
        });
      }
    }
  }

  private async checkTestCases(engagementId: string, out: ValidationItem[]) {
    const failed = await this.prisma.testCase.findMany({
      where: { engagementId, result: 'fail', findingId: null },
      select: { id: true, code: true, title: true },
    });
    for (const t of failed) {
      out.push({
        code: 'FAILED_TEST_CASE_NO_FINDING',
        entity: 'testCase',
        entityId: t.id,
        label: t.code,
      });
    }
  }

  // ----------------------------------------------------------- helpers

  private async loadFindingCodeIndex(engagementId: string) {
    const rows = await this.prisma.finding.findMany({
      where: { engagementId },
      select: { id: true, code: true },
    });
    return new Map(rows.map((r) => [r.code, r.id]));
  }

  private collectRoadmapFindingIds(buckets: any[]): Set<string> {
    const out = new Set<string>();
    for (const b of buckets ?? []) {
      for (const it of b.items ?? []) {
        let ids: unknown;
        try {
          ids = JSON.parse(it.findingIds);
        } catch {
          continue;
        }
        if (Array.isArray(ids)) for (const id of ids) out.add(String(id));
      }
    }
    return out;
  }

  private findingItem(code: ValidationCode, snap: any): ValidationItem {
    return {
      code,
      entity: 'finding',
      entityId: snap.finding.id,
      label: snap.finding.code,
      childId: snap.id,
    };
  }
}

function safeParseArray(s: unknown): string[] {
  if (typeof s !== 'string') return [];
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
