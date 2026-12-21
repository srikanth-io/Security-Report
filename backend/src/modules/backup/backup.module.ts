import { Module } from '@nestjs/common';
import { BackupController } from './backup.controller';
import { BackupService } from './backup.service';
import { BackupScheduleService } from './backup-schedule.service';

@Module({
  controllers: [BackupController],
  providers: [BackupService, BackupScheduleService],
})
export class BackupModule {}
