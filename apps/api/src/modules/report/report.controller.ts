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

  // GET /api/rounds/:id/report.pdf — live render for a draft, stored
  // immutable file for an issued round.
  @Get('rounds/:id/report.pdf')
  async pdf(@Param('id') id: string, @Res() res: Response) {
    const result = await this.svc.servePdf(id);
    if (!result) throw new NotFoundException('ROUND_NOT_FOUND');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="round-${id}.pdf"`);
    res.setHeader('Content-Length', result.buffer.length);
    // Issued bytes are frozen; stored hash is echoed so a viewer can
    // verify the file against the audit trail. "issued-missing" means
    // the row is issued but the stored PDF is gone on disk — the UI
    // should show a "stored file unavailable, live preview" badge.
    if (result.fromDisk && result.sha256) {
      res.setHeader('X-SHA256', result.sha256);
      res.setHeader('X-Report-Source', 'issued');
    } else if (result.issuedButMissing) {
      res.setHeader('X-Report-Source', 'issued-missing');
    } else {
      res.setHeader('X-Report-Source', 'draft');
    }
    res.setHeader('Cache-Control', 'no-store');
    res.send(result.buffer);
  }
}
