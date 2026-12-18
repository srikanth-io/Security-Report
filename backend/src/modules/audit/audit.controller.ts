import { Controller, Get, Inject, Query } from '@nestjs/common';
import { AuditService } from './audit.service';

/**
 * GET /api/audit — the one read of the audit trail the API exposes. Listed in
 * CLAUDE.md section 9 Utility routes. The global SessionGuard protects it:
 * no @Public() here.
 */
@Controller('audit')
export class AuditController {
  constructor(@Inject(AuditService) private readonly svc: AuditService) {}

  @Get()
  async list(
    @Query('limit') limit?: string,
    @Query('cursor') cursor?: string,
    @Query('entity') entity?: string,
    @Query('entityId') entityId?: string,
  ) {
    return this.svc.list({
      limit: limit ? Number(limit) : undefined,
      cursor,
      entity,
      entityId,
    });
  }
}
