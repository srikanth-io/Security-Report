import { Module } from '@nestjs/common';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';
import { ReportRenderer } from './report.renderer';
import { ViewModelLoader } from './view-model.loader';
import { ReportTemplateService } from './report-template.service';
import { ReportTextService } from './report-text.service';
import { RoundLockedInterceptor } from './round-locked.interceptor';
import { CorrectionModule } from '../correction/correction.module';
import { OrganizationsModule } from '../organizations/organizations.module';

@Module({
  imports: [CorrectionModule, OrganizationsModule],
  controllers: [ReportController],
  providers: [ReportService, ReportRenderer, ViewModelLoader, RoundLockedInterceptor, ReportTemplateService, ReportTextService],
  exports: [ReportService, ReportRenderer, ViewModelLoader, RoundLockedInterceptor],
})
export class ReportModule {}
