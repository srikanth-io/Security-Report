import {
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateEngagement, UpdateEngagement } from '@vapt/shared';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { PrismaService } from '../../prisma/prisma.service';

// Same folders the evidence and issue services write to.
const DATA_DIR = path.resolve(__dirname, '..', '..', '..', '..', '..', 'data');
const EVIDENCE_DIR = path.join(DATA_DIR, 'evidence');
const PDF_DIR = path.join(DATA_DIR, 'pdfs');

@Injectable()
export class EngagementsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list() {
    const rows = await this.prisma.engagement.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        targetName: true,
        environment: true,
        classification: true,
        windowStart: true,
        windowEnd: true,
        client: { select: { id: true, name: true, shortCode: true } },
        _count: { select: { rounds: true, findings: true } },
      },
    });
    return rows.map(hydrateListEntry);
  }

  async get(id: string) {
    const row = await this.prisma.engagement.findUnique({
      where: { id },
      include: {
        client: true,
        rounds: {
          orderBy: { seq: 'asc' },
          select: {
            id: true,
            seq: true,
            label: true,
            kind: true,
            status: true,
            reportDate: true,
            issuedAt: true,
          },
        },
      },
    });
    if (!row) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
    return hydrateDetail(row);
  }

  async create(input: CreateEngagement) {
    const client = await this.prisma.client.findUnique({
      where: { id: input.clientId },
      select: { id: true },
    });
    if (!client) throw new NotFoundException('CLIENT_NOT_FOUND');

    const { clientId, windowStart, windowEnd, frameworks, ...rest } = input;
    const row = await this.prisma.engagement.create({
      data: {
        ...rest,
        clientId,
        windowStart: isoToDate(windowStart),
        windowEnd: isoToDate(windowEnd),
        frameworks: JSON.stringify(frameworks ?? []),
      },
      include: { client: true },
    });
    return hydrateDetail({ ...row, rounds: [] });
  }

  async remove(id: string) {
    // User decision 2026-12-21: every engagement can be deleted, issued
    // rounds included (this replaces the §13 rule that refused one with an
    // issued round). Cascades remove the rows (rounds, findings, snapshots,
    // evidence rows, roadmap, narrative, coverage, enumeration); the files on
    // disk (evidence images, issued PDFs) are unlinked after the rows go.
    const eng = await this.prisma.engagement.findUnique({
      where: { id },
      select: { id: true, rounds: { select: { pdfPath: true } } },
    });
    if (!eng) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
    const evidence = await this.prisma.evidence.findMany({
      where: { snapshot: { finding: { engagementId: id } } },
      select: { filePath: true },
    });
    await this.prisma.engagement.delete({ where: { id } });

    const files = [
      ...new Set(evidence.map((e) => path.join(EVIDENCE_DIR, e.filePath))),
      ...eng.rounds.flatMap((r) => (r.pdfPath ? [path.join(PDF_DIR, r.pdfPath)] : [])),
    ];
    // A missing file is fine; the rows are already gone.
    await Promise.all(files.map((p) => fs.unlink(p).catch(() => undefined)));
    return { ok: true };
  }

  async update(id: string, input: UpdateEngagement) {
    const { windowStart, windowEnd, frameworks, ...rest } = input;
    const data: Record<string, unknown> = { ...rest };
    if (windowStart) data.windowStart = isoToDate(windowStart);
    if (windowEnd) data.windowEnd = isoToDate(windowEnd);
    if (frameworks) data.frameworks = JSON.stringify(frameworks);

    try {
      const row = await this.prisma.engagement.update({
        where: { id },
        data,
        include: {
          client: true,
          rounds: { orderBy: { seq: 'asc' } },
        },
      });
      return hydrateDetail(row);
    } catch (err: any) {
      if (err.code === 'P2025') throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
      throw err;
    }
  }
}

function isoToDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

// Parsing the JSON string back out so API consumers see an array of strings,
// not the stored JSON blob. Database layout stays as-is (CLAUDE.md §8).
function hydrateListEntry(row: any) {
  return row;
}
function hydrateDetail(row: any) {
  return {
    ...row,
    frameworks: safeJsonArray(row.frameworks),
  };
}
function safeJsonArray(s: string): string[] {
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
