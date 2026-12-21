import { Module } from '@nestjs/common';
import { ReportController } from './report.controller';
import { ReportService } from './report.service';
import { ReportRenderer } from './report.renderer';
import { ViewModelLoader } from './view-model.loader';
import { RoundLockedInterceptor } from './round-locked.interceptor';
import { CorrectionModule } from '../correction/correction.module';

@Module({
  imports: [CorrectionModule],
  controllers: [ReportController],
  providers: [ReportService, ReportRenderer, ViewModelLoader, RoundLockedInterceptor],
  exports: [ReportService, ReportRenderer, ViewModelLoader, RoundLockedInterceptor],
})
export class ReportModule {}
