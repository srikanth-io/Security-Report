import { Injectable } from '@nestjs/common';
import { renderReportHtml } from '@vapt/report';
import { ReportRenderer } from './report.renderer';
import { sampleDmvicMotorR2 } from './sample-data';

@Injectable()
export class ReportService {
  constructor(private readonly renderer: ReportRenderer) {}

  /** Phase 0: only "sample" resolves; later this loads a real round from the DB. */
  private loadViewModel(roundId: string) {
    if (roundId === 'sample') return sampleDmvicMotorR2;
    return null;
  }

  async renderHtml(roundId: string): Promise<string | null> {
    const vm = this.loadViewModel(roundId);
    if (!vm) return null;
    // First-pass HTML with empty TOC page numbers for the live preview.
    return renderReportHtml(vm);
  }

  async renderPdf(roundId: string): Promise<Buffer | null> {
    const vm = this.loadViewModel(roundId);
    if (!vm) return null;
    return this.renderer.renderTwoPass(vm);
  }
}
