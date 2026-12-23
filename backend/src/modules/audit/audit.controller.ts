import { Controller, Get, Inject, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { Access } from '../auth/access';
import { AuditService, type AuditFilters } from './audit.service';

/**
 * Audit log routes. The global SessionGuard protects both (no @Public()).
 *   GET /api/audit/listAuditLog     one page of rows, newest first
 *   GET /api/audit/exportAuditLog   Excel (.xlsx) of every row matching the filters
 * Both take the same filters, so "export filtered" is the list's filters
 * passed through. No filters = all rows.
 */
@Controller('audit')
@Access('owner')
export class AuditController {
  constructor(@Inject(AuditService) private readonly svc: AuditService) {}

  @Get('listAuditLog')
  async list(
    @Query() query: Record<string, string | undefined>,
  ) {
    return this.svc.list({
      ...filtersFrom(query),
      page: query.page ? Number(query.page) : undefined,
      pageSize: query.pageSize ? Number(query.pageSize) : undefined,
    });
  }

  @Get('exportAuditLog')
  async exportLog(@Query() query: Record<string, string | undefined>, @Res({ passthrough: true }) res: Response) {
    const buffer = await this.svc.exportWorkbook(filtersFrom(query));
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const filtered = Object.values(filtersFrom(query)).some(Boolean);
    const filename = `audit-log-${filtered ? 'filtered' : 'all'}-${stamp}.xlsx`;
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return new StreamableFile(buffer, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="${filename}"`,
    });
  }
}

function filtersFrom(q: Record<string, string | undefined>): AuditFilters {
  const clean = (v?: string) => (v && v.trim() ? v.trim().slice(0, 200) : undefined);
  const period = clean(q.period);
  return {
    q: clean(q.q),
    period: period && ['1m', '3m', '1y'].includes(period) ? period : undefined,
  };
}
