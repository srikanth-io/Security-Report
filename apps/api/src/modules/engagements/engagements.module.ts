import { Module } from '@nestjs/common';
import { EngagementsController } from './engagements.controller';
import { EngagementsService } from './engagements.service';
import { EngagementDetailController } from './engagement-detail.controller';
import { EngagementDetailService } from './engagement-detail.service';

@Module({
  controllers: [EngagementsController, EngagementDetailController],
  providers: [EngagementsService, EngagementDetailService],
  exports: [EngagementsService, EngagementDetailService],
})
export class EngagementsModule {}
