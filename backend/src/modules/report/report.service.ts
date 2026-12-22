import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { renderReportHtml } from '@vapt/report';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportRenderer } from './report.renderer';
import { ViewModelLoader } from './view-model.loader';
import { ReportTemplateService } from './report-template.service';
import type { ReportTemplateId } from '@vapt/report';

const PDF_DIR = path.resolve(
  __dirname,
  '..', '..', '..', '..', '..', 'data', 'pdfs',
);

export interface RenderedPdf {
  buffer: Buffer;
  sha256?: string; // set when served from disk (issued round)
  fromDisk: boolean;
  // true when the round is issued but the stored PDF is missing on
  // disk and we fell back to a live render.
  issuedButMissing?: boolean;
}

@Injectable()
export class ReportService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ViewModelLoader) private readonly loader: ViewModelLoader,
    @Inject(ReportRenderer) private readonly renderer: ReportRenderer,
    @Inject(ReportTemplateService) private readonly templates: ReportTemplateService,
  ) {}

  async renderHtml(roundId: string): Promise<string | null> {
    const vm = await this.loader.load(roundId);
    if (!vm) return null;
    return renderReportHtml(vm, { template: await this.templates.current() });
  }

  /**
   * A template shown on real data for Settings → Report templates: the latest
   * draft round (else the latest round). Null when there is no round yet.
   */
  async renderTemplatePreview(template: ReportTemplateId): Promise<string | null> {
    const round =
      (await this.prisma.round.findFirst({ where: { status: 'draft' }, orderBy: { reportDate: 'desc' }, select: { id: true } })) ??
      (await this.prisma.round.findFirst({ orderBy: { reportDate: 'desc' }, select: { id: true } }));
    if (!round) return null;
    const vm = await this.loader.load(round.id);
    return vm ? renderReportHtml(vm, { template }) : null;
  }

  async renderPdf(roundId: string): Promise<Buffer | null> {
    const result = await this.servePdf(roundId);
    return result?.buffer ?? null;
  }

  /**
   * Returns the PDF alongside provenance. An issued round is served
   * directly from `data/pdfs/<round-id>.pdf` so the bytes — and the
   * stored SHA-256 — are frozen. A draft is rendered live from the DB
   * so the preview tracks what the tester is still editing.
   */
  async servePdf(roundId: string): Promise<RenderedPdf | null> {

    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      select: { id: true, status: true, pdfPath: true, pdfSha256: true },
    });
    if (!round) throw new NotFoundException('ROUND_NOT_FOUND');

    if (round.status === 'issued' && round.pdfPath && round.pdfSha256) {
      const absPath = path.join(PDF_DIR, round.pdfPath);
      try {
        const buffer = await fs.readFile(absPath);
        return { buffer, sha256: round.pdfSha256, fromDisk: true };
      } catch {
        // The row says we have a PDF but the file is gone. Fall through
        // to a live render so the tester can see the current state; the
        // audit log keeps the record of the original issue. The
        // controller advertises this via X-Report-Source so the UI can
        // badge the preview as "stored file unavailable".
        const vm = await this.loader.load(roundId);
        if (!vm) throw new NotFoundException('ROUND_NOT_FOUND');
        return {
          buffer: await this.renderer.renderTwoPass(vm, await this.templates.current()),
          fromDisk: false,
          issuedButMissing: true,
        } as RenderedPdf;
      }
    }

    const vm = await this.loader.load(roundId);
    if (!vm) throw new NotFoundException('ROUND_NOT_FOUND');
    return { buffer: await this.renderer.renderTwoPass(vm, await this.templates.current()), fromDisk: false };
  }
}
