import { Controller, Get, Inject, Query } from '@nestjs/common';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  // Explicit @Inject: the dev runner (tsx) does not emit constructor parameter types.
  constructor(@Inject(DashboardService) private readonly svc: DashboardService) {}

  @Get('getPortfolio')
  portfolio() {
    return this.svc.portfolio();
  }

  @Get('getDraftAlerts')
  draftAlerts() {
    return this.svc.draftAlerts();
  }

  @Get('searchFindings')
  searchFindings(@Query('q') q?: string, @Query('words') words?: string) {
    return this.svc.searchFindings(String(q ?? '').trim().slice(0, 200), words === '1');
  }

  @Get('getSeverityTrend')
  severityTrend(@Query('months') months?: string) {
    const n = Math.min(Math.max(Number.parseInt(months ?? '6', 10) || 6, 1), 24);
    return this.svc.severityTrend(n);
  }
}
