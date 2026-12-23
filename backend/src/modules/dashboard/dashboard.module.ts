import { Module } from '@nestjs/common';
import { EngagementsModule } from '../engagements/engagements.module';
import { RoundsModule } from '../rounds/rounds.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [EngagementsModule, RoundsModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
