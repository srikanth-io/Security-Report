import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  isValidVector,
  scoreVector,
  severityFromScore,
  type ImportScanFindings,
  type ScanCandidate,
  type ScanFormat,
} from '@security-report/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { parseScanFindings } from './scan-import.parsers';

const MAX_BYTES = 50 * 1024 * 1024;
// No vector in the scan: score 0.0 until the tester sets one (§7 — the
// severity is never typed, it follows the vector).
const UNSCORED_VECTOR = 'CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:N/A:N';

/**
 * Scanner findings import (v3): Burp issues, nuclei matches and nmap NSE
 * vulnerability output become Potential findings in the draft round. The
 * scanner's word is never final: every import lands as Potential, and the
 * tester confirms (with evidence) or rejects it like any other finding.
 */
@Injectable()
export class ScanImportService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private async draftRound(roundId: string) {
    const r = await this.prisma.round.findUnique({ where: { id: roundId }, select: { id: true, status: true, engagementId: true } });
    if (!r) throw new NotFoundException('ROUND_NOT_FOUND');
    if (r.status !== 'draft') throw new ConflictException('ROUND_LOCKED');
    return r;
  }

  async preview(roundId: string, file: { buffer: Buffer; size: number } | undefined, format: ScanFormat) {
    if (!file) throw new BadRequestException('SCAN_IMPORT_NO_FILE');
    if (file.size > MAX_BYTES) throw new BadRequestException('SCAN_IMPORT_TOO_LARGE');
    if (file.buffer.subarray(0, 4096).includes(0)) throw new BadRequestException('SCAN_IMPORT_NOT_TEXT');
    const round = await this.draftRound(roundId);
    const candidates = parseScanFindings(format, file.buffer.toString('utf8'));
    if (!candidates.length) throw new BadRequestException('SCAN_IMPORT_EMPTY');

    // Flag candidates whose title already exists in this engagement.
    const existing = await this.prisma.finding.findMany({
      where: { engagementId: round.engagementId },
      select: { code: true, title: true },
    });
    const byTitle = new Map(existing.map((f) => [f.title.trim().toLowerCase(), f.code]));
    return {
      candidates: candidates.map((c) => ({
        ...c,
        existingCode: byTitle.get(c.title.trim().toLowerCase()) ?? null,
        scored: !!c.cvssVector,
      })),
    };
  }

  async import(roundId: string, input: ImportScanFindings) {
    return this.prisma.$transaction(
      async (tx) => {
        // Re-read inside the transaction so an issue racing this import
        // cannot end with new findings in an issued round.
        const round = await tx.round.findUnique({ where: { id: roundId }, select: { status: true, engagementId: true } });
        if (!round) throw new NotFoundException('ROUND_NOT_FOUND');
        if (round.status !== 'draft') throw new ConflictException('ROUND_LOCKED');

        const created: Array<{ id: string; code: string; title: string }> = [];
        for (const c of input.candidates) {
          const eng = await tx.engagement.update({
            where: { id: round.engagementId },
            data: { nextFindingSeq: { increment: 1 } },
            select: { nextFindingSeq: true },
          });
          const code = `F-${String(eng.nextFindingSeq - 1).padStart(3, '0')}`;
          const vector = c.cvssVector && isValidVector(c.cvssVector) ? c.cvssVector : UNSCORED_VECTOR;
          const score = Number(scoreVector(vector).toFixed(1));
          const f = await tx.finding.create({
            data: {
              engagementId: round.engagementId,
              code,
              title: c.title,
              shortTitle: c.title.slice(0, 80),
              cweIds: JSON.stringify(c.cweIds),
              affectedAsset: c.affectedAsset,
              importSource: JSON.stringify(provenance(c)),
              firstSeenRoundId: roundId,
              snapshots: {
                create: {
                  roundId,
                  status: 'Potential',
                  severity: severityFromScore(score),
                  cvssVector: vector,
                  cvssScore: score,
                  description: JSON.stringify(describe(c)),
                  impact: c.impact.length ? JSON.stringify(c.impact) : null,

                  steps: {
                    create: [
                      {
                        order: 0,
                        text: c.instances.length > 1 ? `Reproduce at each affected location (${c.instances.length}).` : 'Reproduce the scanner result.',
                        command: c.stepCommand,
                      },
                    ],
                  },
                  remediation: {
                    create: c.remediation.slice(0, 20).map((text, i) => ({ order: i, priority: 'short-term', text: text.slice(0, 2000) })),
                  },
                },
              },
            },
            select: { id: true, code: true, title: true },
          });
          created.push(f);
        }
        return { created };
      },
      { timeout: 60_000 },
    );
  }
}

/** Description paragraphs plus the affected locations and references. */
function describe(c: ScanCandidate): string[] {
  const out = [...c.description];
  if (c.instances.length > 1) out.push(`Affected locations:\n${c.instances.slice(0, 50).join('\n')}`);
  if (c.references.length) out.push(`References:\n${c.references.slice(0, 15).join('\n')}`);
  return out.length ? out.map((p) => p.slice(0, 8000)) : [c.title];
}

/** Scanner provenance, kept on the finding and never printed in the report. */
function provenance(c: ScanCandidate) {
  return { source: c.source, scannerSeverity: c.scannerSeverity, confidence: c.confidence ?? null, cvssSet: !!c.cvssVector };
}
