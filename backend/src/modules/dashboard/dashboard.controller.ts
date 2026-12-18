import { Controller, Get, Query } from '@nestjs/common';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly svc: DashboardService) {}

  @Get('getSeverityTrend')
  severityTrend(@Query('months') months?: string) {
    const n = Math.min(Math.max(Number.parseInt(months ?? '6', 10) || 6, 1), 24);
    return this.svc.severityTrend(n);
  }
}
