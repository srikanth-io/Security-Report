import { Controller, Get, Inject, Param, Res, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import { ReportService } from './report.service';

// Reports are sensitive; the global SessionGuard protects these routes.
// The Phase 0 report:spike CLI bypasses HTTP and talks to ViewModelLoader
// directly, so it is unaffected.
@Controller()
export class ReportController {
  constructor(@Inject(ReportService) private readonly svc: ReportService) {}

  // GET /api/rounds/:id/report.html — live preview (Phase 0: only `sample` resolves)
  @Get('rounds/:id/report.html')
  async html(@Param('id') id: string, @Res() res: Response) {
    const html = await this.svc.renderHtml(id);
    if (!html) throw new NotFoundException('ROUND_NOT_FOUND');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(html);
  }

  // GET /api/rounds/:id/report.pdf — draft render or issued file (Phase 0: always a draft render)
  @Get('rounds/:id/report.pdf')
  async pdf(@Param('id') id: string, @Res() res: Response) {
    const pdf = await this.svc.renderPdf(id);
    if (!pdf) throw new NotFoundException('ROUND_NOT_FOUND');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="round-${id}.pdf"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(pdf);
  }
}
