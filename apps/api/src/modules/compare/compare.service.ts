import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Engagement-wide views that span rounds:
 *   - matrix:  one row per finding, one column per round; drives the UI's
 *              Status matrix screen and feeds Appendix D at render time
 *              without each component re-deriving it.
 *   - compare: a typed diff between any two rounds; drives the Compare
 *              screen and the §17 roadmap-decision UX.
 */

type Terminal = 'Closed' | 'False Positive' | 'Risk Accepted';
const TERMINAL: ReadonlySet<Terminal> = new Set(['Closed', 'False Positive', 'Risk Accepted'] as Terminal[]);

export interface MatrixCell {
  roundLabel: string;
  roundId: string;
  /** null when the finding was not yet found in that round. */
  status: string | null;
}

export interface MatrixRow {
  code: string;
  title: string;
  severity: string;
  firstSeenRoundLabel: string;
  cells: MatrixCell[];
}

export interface MatrixVM {
  engagementId: string;
  rounds: { id: string; label: string; seq: number; status: string }[];
  rows: MatrixRow[];
}

export interface CompareItem {
  code: string;
  title: string;
  severity: string;
  fromStatus: string | null;
  toStatus: string | null;
  fromScore?: number;
  toScore?: number;
}

export interface CompareVM {
  engagementId: string;
  from: { id: string; label: string };
  to: { id: string; label: string };
  summary: {
    newFindings: number;
    closed: number;
    reopened: number;
    stillOpen: number;
    unchanged: number;
    scoreChanged: number;
  };
  newFindings: CompareItem[];
  closed: CompareItem[];
  reopened: CompareItem[];
  stillOpen: CompareItem[];
  scoreChanged: CompareItem[];
}

@Injectable()
export class CompareService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async matrix(engagementId: string): Promise<MatrixVM> {
    const engagement = await this.prisma.engagement.findUnique({
      where: { id: engagementId },
      select: { id: true },
    });
    if (!engagement) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');

    const rounds = await this.prisma.round.findMany({
      where: { engagementId },
      orderBy: { seq: 'asc' },
      select: { id: true, label: true, seq: true, status: true },
    });

    const findings = await this.prisma.finding.findMany({
      where: { engagementId },
      include: {
        snapshots: { include: { round: { select: { id: true } } } },
        firstSeenRound: { select: { label: true } },
      },
      orderBy: { code: 'asc' },
    });

    const rows: MatrixRow[] = findings.map((f) => {
      const byRound = new Map(f.snapshots.map((s) => [s.roundId, s]));
      const cells: MatrixCell[] = rounds.map((r) => {
        const s = byRound.get(r.id);
        return {
          roundLabel: r.label,
          roundId: r.id,
          status: s?.status ?? null,
        };
      });
      // Severity: latest non-null snapshot's severity (identity is permanent,
      // but severity can drift across rounds under partial fixes).
      const sortedSnaps = [...f.snapshots].sort((a, b) => {
        const ar = rounds.find((r) => r.id === a.roundId)?.seq ?? 0;
        const br = rounds.find((r) => r.id === b.roundId)?.seq ?? 0;
        return br - ar;
      });
      const severity = sortedSnaps[0]?.severity ?? 'Informational';

      return {
        code: f.code,
        title: f.title,
        severity,
        firstSeenRoundLabel: f.firstSeenRound?.label ?? '',
        cells,
      };
    });

    return { engagementId, rounds, rows };
  }

  async compare(engagementId: string, fromId: string, toId: string): Promise<CompareVM> {
    const engagement = await this.prisma.engagement.findUnique({
      where: { id: engagementId },
      select: { id: true },
    });
    if (!engagement) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');

    const [from, to] = await Promise.all([
      this.prisma.round.findUnique({
        where: { id: fromId },
        select: { id: true, label: true, engagementId: true },
      }),
      this.prisma.round.findUnique({
        where: { id: toId },
        select: { id: true, label: true, engagementId: true },
      }),
    ]);
    if (!from || from.engagementId !== engagementId) throw new NotFoundException('ROUND_NOT_FOUND');
    if (!to || to.engagementId !== engagementId) throw new NotFoundException('ROUND_NOT_FOUND');

    const [fromSnaps, toSnaps] = await Promise.all([
      this.prisma.findingSnapshot.findMany({
        where: { roundId: fromId },
        include: { finding: true },
      }),
      this.prisma.findingSnapshot.findMany({
        where: { roundId: toId },
        include: { finding: true },
      }),
    ]);

    const byCodeFrom = new Map(fromSnaps.map((s) => [s.finding.code, s]));
    const byCodeTo = new Map(toSnaps.map((s) => [s.finding.code, s]));
    const allCodes = new Set<string>([...byCodeFrom.keys(), ...byCodeTo.keys()]);

    const newFindings: CompareItem[] = [];
    const closed: CompareItem[] = [];
    const reopened: CompareItem[] = [];
    const stillOpen: CompareItem[] = [];
    const scoreChanged: CompareItem[] = [];
    let unchanged = 0;

    for (const code of Array.from(allCodes).sort()) {
      const f = byCodeFrom.get(code);
      const t = byCodeTo.get(code);
      const title = t?.finding.title ?? f?.finding.title ?? code;
      const severity = t?.severity ?? f?.severity ?? 'Informational';
      const base: CompareItem = {
        code,
        title,
        severity,
        fromStatus: f?.status ?? null,
        toStatus: t?.status ?? null,
        fromScore: f?.cvssScore,
        toScore: t?.cvssScore,
      };

      if (!f && t) {
        newFindings.push(base);
        continue;
      }
      if (f && !t) {
        // Finding exists in the earlier round but not the later one — this
        // happens when a round was issued before a draft retest carried only
        // live findings forward. Report it as not retested rather than a
        // new category.
        continue;
      }
      if (!f || !t) continue;

      const fTerm = TERMINAL.has(f.status as Terminal);
      const tTerm = TERMINAL.has(t.status as Terminal);
      if (!fTerm && tTerm) {
        closed.push(base);
      } else if (f.status === 'Closed' && !tTerm) {
        reopened.push(base);
      } else if (!tTerm) {
        stillOpen.push(base);
        if (f.cvssScore !== t.cvssScore) scoreChanged.push(base);
      } else {
        unchanged++;
      }
    }

    return {
      engagementId,
      from: { id: from.id, label: from.label },
      to: { id: to.id, label: to.label },
      summary: {
        newFindings: newFindings.length,
        closed: closed.length,
        reopened: reopened.length,
        stillOpen: stillOpen.length,
        unchanged,
        scoreChanged: scoreChanged.length,
      },
      newFindings,
      closed,
      reopened,
      stillOpen,
      scoreChanged,
    };
  }
}
