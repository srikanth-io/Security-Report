import { Module } from '@nestjs/common';
import { EngagementsController } from './engagements.controller';
import { EngagementsService } from './engagements.service';
import { EngagementDetailController } from './engagement-detail.controller';
import { EngagementDetailService } from './engagement-detail.service';
import { WorkspaceController } from './workspace.controller';
import { WorkspaceService } from './workspace.service';

@Module({
  controllers: [EngagementsController, EngagementDetailController, WorkspaceController],
  providers: [EngagementsService, EngagementDetailService, WorkspaceService],
  exports: [EngagementsService, EngagementDetailService],
})
export class EngagementsModule {}
