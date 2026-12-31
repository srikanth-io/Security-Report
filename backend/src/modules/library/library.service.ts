import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateLibraryFinding,
  UpdateLibraryFinding,
} from '@security-report/shared';
import { scoreVector, severityFromScore } from '@security-report/shared';
import { PrismaService } from '../../prisma/prisma.service';

// Baseline when a library template has no defaultVector. AV:N/AC:L/PR:L/UI:N/
// S:U/C:N/I:N/A:N scores 0.0 (Informational) — safe starting point that the
// tester refines before promoting out of Potential.
const BASELINE_VECTOR = 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:N/A:N';

/**
 * Reusable library of finding templates. Paragraph-style description, impact
 * and remediation are stored as JSON strings in SQLite and parsed on the way
 * out so the frontend sees real arrays.
 */
@Injectable()
export class LibraryService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list() {
    const rows = await this.prisma.libraryFinding.findMany({
      orderBy: { title: 'asc' },
    });
    return rows.map(rehydrate);
  }

  async get(id: string) {
    const row = await this.prisma.libraryFinding.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('LIBRARY_FINDING_NOT_FOUND');
    return rehydrate(row);
  }

  async create(input: CreateLibraryFinding) {
    const row = await this.prisma.libraryFinding.create({
      data: {
        title: input.title,
        description: JSON.stringify(input.description),
        impact: JSON.stringify(input.impact),
        remediation: JSON.stringify(input.remediation),
        owaspTop10: input.owaspTop10,
        owaspApi: input.owaspApi,
        cweIds: input.cweIds ? JSON.stringify(input.cweIds) : null,
        defaultVector: input.defaultVector,
      },
    });
    return rehydrate(row);
  }

  async update(id: string, input: UpdateLibraryFinding) {
    try {
      const row = await this.prisma.libraryFinding.update({
        where: { id },
        data: {
          title: input.title,
          description: input.description ? JSON.stringify(input.description) : undefined,
          impact: input.impact ? JSON.stringify(input.impact) : undefined,
          remediation: input.remediation ? JSON.stringify(input.remediation) : undefined,
          owaspTop10: input.owaspTop10,
          owaspApi: input.owaspApi,
          cweIds: input.cweIds ? JSON.stringify(input.cweIds) : undefined,
          defaultVector: input.defaultVector,
        },
      });
      return rehydrate(row);
    } catch (err: any) {
      if (err?.code === 'P2025') throw new NotFoundException('LIBRARY_FINDING_NOT_FOUND');
      throw err;
    }
  }

  async remove(id: string) {
    try {
      await this.prisma.libraryFinding.delete({ where: { id } });
      return { ok: true };
    } catch (err: any) {
      if (err?.code === 'P2025') throw new NotFoundException('LIBRARY_FINDING_NOT_FOUND');
      throw err;
    }
  }

  /**
   * Instantiate a library template into an engagement's current draft round.
   * Creates a Finding with the next engagement code and a snapshot in the
   * current draft, pre-filled from the library template. Status starts at
   * Potential — the tester confirms it later with evidence per CLAUDE.md §5.
   */
  async instantiate(engagementId: string, libraryId: string) {
    const [eng, lib] = await Promise.all([
      this.prisma.engagement.findUnique({
        where: { id: engagementId },
        select: { id: true },
      }),
      this.prisma.libraryFinding.findUnique({ where: { id: libraryId } }),
    ]);
    if (!eng) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
    if (!lib) throw new NotFoundException('LIBRARY_FINDING_NOT_FOUND');

    // §7: CVSS score always computed from the vector. severity derived from
    // the score. Both land in the snapshot here, not later on first PUT,
    // so every reader (validator, matrix, preview) sees coherent data.
    const vector = lib.defaultVector ?? BASELINE_VECTOR;
    const score = Number(scoreVector(vector).toFixed(1));
    const severity = severityFromScore(score);

    const remediation = safeParseArray<{ priority: string; text: string }>(lib.remediation);

    return this.prisma.$transaction(async (tx) => {
      // Draft lookup INSIDE the transaction — the ROUND_LOCKED interceptor
      // does not run on this route (LibraryModule is outside ReportModule),
      // so without re-reading status here a race between round.issue and
      // from-library could write a new Finding into a now-issued round.
      const draft = await tx.round.findFirst({
        where: { engagementId, status: 'draft' },
        select: { id: true, status: true },
      });
      if (!draft) throw new ConflictException('ROUND_NOT_FOUND');
      if (draft.status !== 'draft') throw new ConflictException('ROUND_LOCKED');

      // Reserve the next code atomically.
      const engUpd = await tx.engagement.update({
        where: { id: engagementId },
        data: { nextFindingSeq: { increment: 1 } },
        select: { nextFindingSeq: true },
      });
      const code = `F-${String(engUpd.nextFindingSeq - 1).padStart(3, '0')}`;

      const finding = await tx.finding.create({
        data: {
          engagementId,
          code,
          title: lib.title,
          shortTitle: lib.title,
          owaspTop10: lib.owaspTop10,
          owaspApi: lib.owaspApi,
          cweIds: lib.cweIds,
          firstSeenRoundId: draft.id,
          snapshots: {
            create: {
              roundId: draft.id,
              status: 'Potential',
              severity,
              cvssVector: vector,
              cvssScore: score,
              description: lib.description,
              impact: lib.impact,
              remediation: {
                create: remediation.map((r, i) => ({
                  order: i,
                  priority: r.priority,
                  text: r.text,
                })),
              },
            },
          },
        },
        include: { snapshots: { include: { remediation: true } } },
      });
      return finding;
    });
  }
}

function rehydrate(row: {
  id: string;
  title: string;
  description: string;
  impact: string;
  remediation: string;
  owaspTop10: string | null;
  owaspApi: string | null;
  cweIds: string | null;
  defaultVector: string | null;
}) {
  return {
    id: row.id,
    title: row.title,
    description: safeParseArray<string>(row.description),
    impact: safeParseArray<string>(row.impact),
    remediation: safeParseArray<{ priority: string; text: string }>(row.remediation),
    owaspTop10: row.owaspTop10 ?? undefined,
    owaspApi: row.owaspApi ?? undefined,
    cweIds: row.cweIds ? safeParseArray<string>(row.cweIds) : undefined,
    defaultVector: row.defaultVector ?? undefined,
  };
}

function safeParseArray<T>(s: string | null | undefined): T[] {
  if (!s) return [];
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}
