import { Module } from '@nestjs/common';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';
import { ReportRenderer } from './report.renderer';
import { ViewModelLoader } from './view-model.loader';

@Module({
  controllers: [ReportController],
  providers: [ReportService, ReportRenderer, ViewModelLoader],
  exports: [ReportService, ReportRenderer, ViewModelLoader],
})
export class ReportModule {}
