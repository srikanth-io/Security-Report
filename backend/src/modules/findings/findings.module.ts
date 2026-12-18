import { Module } from '@nestjs/common';
import { RoundsModule } from '../rounds/rounds.module';
import { FindingsController } from './findings.controller';
import { FindingsService } from './findings.service';
import { SnapshotsService } from './snapshots.service';

@Module({
  imports: [RoundsModule],
  controllers: [FindingsController],
  providers: [FindingsService, SnapshotsService],
  exports: [FindingsService, SnapshotsService],
})
export class FindingsModule {}
