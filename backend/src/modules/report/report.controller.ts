import { Body, Controller, Get, Inject, Param, Put, Res, NotFoundException, BadRequestException } from '@nestjs/common';
import { isReportTemplate } from '@vapt/report';
import { SetReportText } from '@vapt/shared';
import type { Response } from 'express';
import { zBody } from '../../common/zod-validation.pipe';
import { ReportService } from './report.service';
import { ReportTemplateService } from './report-template.service';
import { ReportTextService } from './report-text.service';

/** Headers for report HTML framed by the SPA: same-origin framing only, no script, no network. */
function setPreviewHeaders(res: Response) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'self'",
      "img-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'none'",
      "connect-src 'none'",
      "font-src 'self' data:",
    ].join('; '),
  );
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
}

// Reports are sensitive; the global SessionGuard protects these routes.
// The report CLI bypasses HTTP and talks to ViewModelLoader
// directly, so it is unaffected.
@Controller()
export class ReportController {
  constructor(
    @Inject(ReportService) private readonly svc: ReportService,
    @Inject(ReportTemplateService) private readonly templates: ReportTemplateService,
    @Inject(ReportTextService) private readonly texts: ReportTextService,
  ) {}

  // ------------------------------------------------ report templates

  @Get('reportTemplates/getReportTemplate')
  getTemplate() {
    return this.templates.describe();
  }

  @Put('reportTemplates/setReportTemplate')
  async setTemplate(@Body() body: { template?: unknown }) {
    return { template: await this.templates.set(body?.template) };
  }

  // The template drawn on the latest round, for the Settings gallery.
  @Get('reportTemplates/getTemplatePreview/:template')
  async templatePreview(@Param('template') template: string, @Res() res: Response) {
    if (!isReportTemplate(template)) throw new BadRequestException('REPORT_TEMPLATE_UNKNOWN');
    const html = await this.svc.renderTemplatePreview();
    if (!html) throw new NotFoundException('ROUND_NOT_FOUND');
    setPreviewHeaders(res);
    // The gallery shows pages on a pale backdrop instead of the print preview grey.
    res.send(html.replace('</head>', '<style>body{background:#F6F6F4}</style></head>'));
  }

  // The same preview printed as a PDF, downloaded from the gallery.
  @Get('reportTemplates/downloadTemplatePdf/:template')
  async templatePdf(@Param('template') template: string, @Res() res: Response) {
    if (!isReportTemplate(template)) throw new BadRequestException('REPORT_TEMPLATE_UNKNOWN');
    const pdf = await this.svc.renderTemplatePreviewPdf();
    if (!pdf) throw new NotFoundException('ROUND_NOT_FOUND');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${template}-template.pdf"`);
    res.setHeader('Content-Length', pdf.length);
    res.setHeader('Cache-Control', 'no-store');
    res.send(pdf);
  }

  // ------------------------------------------------ report text

  @Get('reportText/getReportText')
  getText() {
    return this.texts.describe();
  }

  @Put('reportText/updateReportText')
  updateText(@Body(zBody(SetReportText)) input: SetReportText) {
    return this.texts.update(input);
  }

  // The current value of every narrative count token.
  @Get('rounds/:id/getNarrativeCounts')
  async counts(@Param('id') id: string) {
    const counts = await this.svc.narrativeCounts(id);
    if (!counts) throw new NotFoundException('ROUND_NOT_FOUND');
    return counts;
  }

  // GET /api/rounds/:id/report.html — live preview
  //
  // The preview is designed to be framed by the SPA on the same host
  // (the Preview & issue screen). The global helmet CSP sets
  // frame-ancestors 'none' and X-Frame-Options: DENY, so we have to
  // override both on this route to 'self' / SAMEORIGIN. Everything
  // else about the CSP stays locked down: script-src 'none' so even
  // malicious finding text cannot execute, connect-src 'none' so
  // nothing leaks over the network at render time.
  @Get('rounds/:id/getReportHtml')
  async html(@Param('id') id: string, @Res() res: Response) {
    const html = await this.svc.renderHtml(id);
    if (!html) throw new NotFoundException('ROUND_NOT_FOUND');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
        "frame-ancestors 'self'",
        "img-src 'self' data:",
        "style-src 'self' 'unsafe-inline'",
        "script-src 'none'",
        "connect-src 'none'",
        "font-src 'self' data:",
      ].join('; '),
    );
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.send(html);
  }

  // GET /api/rounds/:id/report.pdf — live render for a draft, stored
  // immutable file for an issued round. The PDF is shown inline from
  // the SPA's Preview & issue screen (anchor target=_blank, or
  // downloaded), so the same frame-ancestors override applies.
  @Get('rounds/:id/getReportPdf')
  async pdf(@Param('id') id: string, @Res() res: Response) {
    const result = await this.svc.servePdf(id);
    if (!result) throw new NotFoundException('ROUND_NOT_FOUND');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="round-${id}.pdf"`);
    res.setHeader('Content-Length', result.buffer.length);
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; frame-ancestors 'self'",
    );
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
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
