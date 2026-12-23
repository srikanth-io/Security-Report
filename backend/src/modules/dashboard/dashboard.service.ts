import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EngagementsService } from '../engagements/engagements.service';
import { ValidationService } from '../rounds/validation.service';

export const TREND_SEVERITIES = ['Critical', 'High', 'Medium', 'Low'] as const;
export type TrendSeverity = (typeof TREND_SEVERITIES)[number];

export type SeverityTrendMonth = { month: string } & Record<TrendSeverity, number>;

/** YYYY-MM for a date, in UTC so the buckets do not shift with the server time zone. */
function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

const LIVE_STATUSES = ['Potential', 'Confirmed', 'Retest Required', 'Retest Failed'];
const VALIDATE_BATCH = 50;
const ALERT_CHECKS = 3;
const SEARCH_LIMIT = 200;

/** The draft, or else the latest round. `rounds` is oldest first. */
function currentRound<T extends { status: string }>(rounds: T[]): T | null {
  return rounds.find((r) => r.status === 'draft') ?? rounds.at(-1) ?? null;
}

function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const list = out.get(key(row));
    if (list) list.push(row);
    else out.set(key(row), [row]);
  }
  return out;
}

@Injectable()
export class DashboardService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(EngagementsService) private readonly engagements: EngagementsService,
    @Inject(ValidationService) private readonly validation: ValidationService,
  ) {}

  /**
   * Everything the overview screens count from, in a fixed number of queries
   * however many engagements there are: each engagement with its rounds, the
   * findings of its current round, the open findings of its last issued report,
   * and test-case totals while a draft is open.
   */
  async portfolio() {
    const engagements = await this.engagements.list();
    const rounds = await this.prisma.round.findMany({
      orderBy: { seq: 'asc' },
      select: { id: true, engagementId: true, seq: true, label: true, kind: true, status: true, reportDate: true, issuedAt: true, updatedAt: true },
    });
    const roundsOf = groupBy(rounds, (r) => r.engagementId);

    const plan = engagements.map((engagement) => {
      const own = roundsOf.get(engagement.id) ?? [];
      const current = currentRound(own);
      const issued = own.filter((r) => r.status === 'issued').at(-1) ?? null;
      return { engagement, rounds: own, current, issued: issued && issued.id !== current?.id ? issued : null };
    });

    const select = {
      roundId: true,
      findingId: true,
      status: true,
      severity: true,
      cvssScore: true,
      finding: { select: { code: true, title: true, owaspTop10: true } },
    } as const;
    const ids = (list: ({ id: string } | null)[]) => list.flatMap((r) => (r ? [r.id] : []));
    const [current, issued, cases] = await Promise.all([
      this.prisma.findingSnapshot.findMany({ where: { roundId: { in: ids(plan.map((p) => p.current)) } }, select }),
      this.prisma.findingSnapshot.findMany({
        where: { roundId: { in: ids(plan.map((p) => p.issued)) }, status: { in: LIVE_STATUSES } },
        select,
      }),
      this.prisma.testCase.groupBy({
        by: ['engagementId', 'result'],
        where: { engagementId: { in: plan.flatMap((p) => (p.current?.status === 'draft' ? [p.engagement.id] : [])) } },
        _count: { _all: true },
      }),
    ]);
    const currentOf = groupBy(current, (s) => s.roundId);
    const issuedOf = groupBy(issued, (s) => s.roundId);
    const casesOf = groupBy(cases, (c) => c.engagementId);

    return plan.map((p) => ({
      engagement: p.engagement,
      rounds: p.rounds,
      currentRoundId: p.current?.id ?? null,
      snapshots: currentOf.get(p.current?.id ?? '') ?? [],
      // Only when the last issued report is not the current round.
      issuedOpen: p.issued ? { roundId: p.issued.id, snapshots: issuedOf.get(p.issued.id) ?? [] } : null,
      testCases: Object.fromEntries((casesOf.get(p.engagement.id) ?? []).map((c) => [c.result, c._count._all])),
    }));
  }

  /** Draft reports that cannot be issued yet, with the first few reasons. */
  async draftAlerts() {
    const drafts = await this.prisma.round.findMany({ where: { status: 'draft' }, select: { id: true } });
    const alerts = [];
    for (let i = 0; i < drafts.length; i += VALIDATE_BATCH) {
      const batch = drafts.slice(i, i + VALIDATE_BATCH).map((d) => d.id);
      const results = await this.validation.validateMany(batch, { verifyFiles: false });
      for (const [roundId, { blocking, warnings }] of results) {
        if (blocking.length === 0) continue;
        alerts.push({ roundId, blocking: blocking.length, warnings: warnings.length, checks: blocking.slice(0, ALERT_CHECKS) });
      }
    }
    return alerts;
  }

  /**
   * Findings of every engagement that match. With `words`, each word may match
   * the code, the title or the engagement; without it, the whole text must
   * appear in the code or the title.
   */
  async searchFindings(q: string, words: boolean) {
    const terms = (words ? q.split(/\s+/) : [q]).filter(Boolean).map((t) => t.replace(/[\\%_]/g, '\\$&'));
    if (terms.length === 0) return { total: 0, rows: [] };
    const has = (term: string) => ({ contains: term, mode: 'insensitive' as const });
    const where = {
      AND: terms.map((term) => ({
        OR: [{ code: has(term) }, { title: has(term) }, { snapshots: { some: { evidence: { some: { caption: has(term) } } } } }, ...(words ? [{ engagement: { title: has(term) } }] : [])],
      })),
    };
    const [total, rows] = await Promise.all([
      this.prisma.finding.count({ where }),
      this.prisma.finding.findMany({
        where,
        orderBy: [{ engagement: { createdAt: 'desc' } }, { code: 'asc' }],
        take: SEARCH_LIMIT,
        select: {
          id: true,
          code: true,
          title: true,
          engagement: { select: { id: true, title: true, rounds: { orderBy: { seq: 'asc' }, select: { id: true, status: true } } } },
          snapshots: { select: { roundId: true, status: true, evidence: { where: { OR: terms.map((term) => ({ caption: has(term) })) }, select: { caption: true }, take: 1 } } },
        },
      }),
    ]);
    return {
      total,
      rows: rows.map(({ snapshots, engagement: { rounds, ...engagement }, ...finding }) => {
        const round = currentRound(rounds);
        const status = snapshots.find((s) => s.roundId === round?.id)?.status ?? null;
        // The evidence caption that matched, so the result can show why it is here.
        const caption = snapshots.flatMap((s) => s.evidence)[0]?.caption ?? null;
        return { ...finding, engagement, roundId: round?.id ?? null, status, caption };
      }),
    };
  }

  /**
   * Findings per month, by severity. Each finding snapshot is counted in the
   * month of its round's report date, so a round with 13 findings adds 13 to
   * that month. Returns `months` buckets ending with the current month, oldest first.
   */
  async severityTrend(months: number): Promise<{ months: SeverityTrendMonth[] }> {
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));

    const buckets = new Map<string, SeverityTrendMonth>();
    for (let i = 0; i < months; i++) {
      const key = monthKey(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1)));
      buckets.set(key, { month: key, Critical: 0, High: 0, Medium: 0, Low: 0 });
    }

    const snapshots = await this.prisma.findingSnapshot.findMany({
      where: { round: { reportDate: { gte: start } } },
      select: { severity: true, round: { select: { reportDate: true } } },
    });
    for (const s of snapshots) {
      const bucket = buckets.get(monthKey(s.round.reportDate));
      if (bucket && (TREND_SEVERITIES as readonly string[]).includes(s.severity)) {
        bucket[s.severity as TrendSeverity] += 1;
      }
    }
    return { months: [...buckets.values()] };
  }
}
