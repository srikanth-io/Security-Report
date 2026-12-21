import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export const TREND_SEVERITIES = ['Critical', 'High', 'Medium', 'Low'] as const;
export type TrendSeverity = (typeof TREND_SEVERITIES)[number];

export type SeverityTrendMonth = { month: string } & Record<TrendSeverity, number>;

/** YYYY-MM for a date, in UTC so the buckets do not shift with the server time zone. */
function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

@Injectable()
export class DashboardService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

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
