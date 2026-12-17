import { Module } from '@nestjs/common';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';
import { ReportRenderer } from './report.renderer';

@Module({
  controllers: [ReportController],
  providers: [ReportService, ReportRenderer],
  exports: [ReportService, ReportRenderer],
})
export class ReportModule {}
