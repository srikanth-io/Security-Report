import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { renderReportHtml } from '@vapt/report';
import { PrismaService } from '../../prisma/prisma.service';
import { ReportRenderer } from './report.renderer';
import { ViewModelLoader } from './view-model.loader';

@Injectable()
export class ReportService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ViewModelLoader) private readonly loader: ViewModelLoader,
    @Inject(ReportRenderer) private readonly renderer: ReportRenderer,
  ) {}

  /**
   * Resolve a round by its DB id. For backwards-compat with the Phase 0
   * spike, `sample` resolves to the DMVIC Motor R2 round (current draft) so
   * the existing /report.html and /report.pdf URLs keep working.
   */
  private async resolveRoundId(idOrAlias: string): Promise<string | null> {
    if (idOrAlias !== 'sample') return idOrAlias;
    const dmvic = await this.prisma.client.findUnique({
      where: { shortCode: 'DMVIC' },
      include: { engagements: { include: { rounds: true } } },
    });
    const round = dmvic?.engagements[0]?.rounds.find((r) => r.status === 'draft');
    return round?.id ?? null;
  }

  async renderHtml(roundIdOrAlias: string): Promise<string | null> {
    const roundId = await this.resolveRoundId(roundIdOrAlias);
    if (!roundId) return null;
    const vm = await this.loader.load(roundId);
    if (!vm) return null;
    return renderReportHtml(vm);
  }

  async renderPdf(roundIdOrAlias: string): Promise<Buffer | null> {
    const roundId = await this.resolveRoundId(roundIdOrAlias);
    if (!roundId) throw new NotFoundException('ROUND_NOT_FOUND');
    const vm = await this.loader.load(roundId);
    if (!vm) throw new NotFoundException('ROUND_NOT_FOUND');
    return this.renderer.renderTwoPass(vm);
  }
}
