import { Module, forwardRef } from '@nestjs/common';
import { ReportModule } from '../report/report.module';
import { RoundsController } from './rounds.controller';
import { RoundsService } from './rounds.service';
import { ValidationService } from './validation.service';
import { IssueService } from './issue.service';

@Module({
  imports: [forwardRef(() => ReportModule)],
  controllers: [RoundsController],
  providers: [RoundsService, ValidationService, IssueService],
  exports: [RoundsService, ValidationService],
})
export class RoundsModule {}
