import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { renderReportHtml, type ReportTemplateId } from '@security-report/report';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportRenderer } from './report.renderer';
import { ReportTemplateService } from './report-template.service';
import { ViewModelLoader } from './view-model.loader';
import { reportFontCss } from './report-fonts';
import { FileBlobService, sha256Of } from '../files/file-blob.service';
import type { NarrativeCounts } from '@security-report/shared';
import { narrativeCounts } from './narrative-counts';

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
    @Inject(FileBlobService) private readonly blobs: FileBlobService,
    @Inject(ReportTemplateService) private readonly templates: ReportTemplateService,
  ) {}

  async renderHtml(roundId: string): Promise<string | null> {
    const vm = await this.loader.load(roundId);
    if (!vm) return null;
    return renderReportHtml(vm, { template: await this.templates.current(), fontCss: reportFontCss() });
  }

  /**
   * A template shown on real data for Settings → Report templates: the latest
   * draft round (else the latest round), or a made-up report while there is no
   * round yet, so a template can always be previewed.
   */
  async renderTemplatePreview(template: ReportTemplateId): Promise<string> {
    return renderReportHtml(await this.templatePreviewModel(), { template, fontCss: reportFontCss() });
  }

  /** The same template preview printed as a PDF, for Settings → Report templates → Download. */
  async renderTemplatePreviewPdf(template: ReportTemplateId): Promise<Buffer> {
    return this.renderer.renderTwoPass(await this.templatePreviewModel(), template);
  }

  /** False while the templates are drawn on the made-up report. */
  async hasRound(): Promise<boolean> {
    return (await this.prisma.round.count({ take: 1 })) > 0;
  }

  private async templatePreviewModel() {
    const round =
      (await this.prisma.round.findFirst({ where: { status: 'draft' }, orderBy: { reportDate: 'desc' }, select: { id: true } })) ??
      (await this.prisma.round.findFirst({ orderBy: { reportDate: 'desc' }, select: { id: true } }));
    return (round && (await this.loader.load(round.id))) ?? this.loader.sample();
  }

  /** Current value of every narrative count token, for the narrative editor. */
  async narrativeCounts(roundId: string): Promise<NarrativeCounts | null> {
    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      select: {
        engagement: { select: { testCasesExecuted: true, _count: { select: { testCases: { where: { result: { not: 'not-tested' } } } } } } },
        snapshots: { select: { status: true, severity: true, finding: { select: { firstSeenRoundId: true } } } },
      },
    });
    if (!round) return null;
    return narrativeCounts(roundId, round.snapshots, round.engagement._count.testCases || round.engagement.testCasesExecuted);
  }

  async renderPdf(roundId: string): Promise<Buffer | null> {
    const result = await this.servePdf(roundId);
    return result?.buffer ?? null;
  }

  /**
   * Returns the PDF alongside provenance. An issued round is served
   * directly from its stored blob so the bytes — and the
   * stored SHA-256 — are frozen. A draft is rendered live from the DB
   * so the preview tracks what the tester is still editing.
   */
  async servePdf(roundId: string): Promise<RenderedPdf | null> {

    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      select: { id: true, status: true, pdfBlobId: true, pdfSha256: true },
    });
    if (!round) throw new NotFoundException('ROUND_NOT_FOUND');

    if (round.status === 'issued' && round.pdfSha256) {
      const blob = round.pdfBlobId ? await this.blobs.get(round.pdfBlobId) : null;
      if (blob && sha256Of(blob.buffer) === round.pdfSha256) {
        return { buffer: blob.buffer, sha256: round.pdfSha256, fromDisk: true };
      } else {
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
