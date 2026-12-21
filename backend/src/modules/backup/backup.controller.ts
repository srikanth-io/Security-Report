import { BadRequestException, Body, Controller, Get, Inject, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { zBody } from '../../common/zod-validation.pipe';
import { BackupScheduleService } from './backup-schedule.service';

const Passphrase = z.object({
  passphrase: z.string().min(12, 'BACKUP_WEAK_PASSPHRASE').max(1024),
});
const Schedule = z.object({
  frequency: z.enum(['off', 'daily', 'weekly']),
  hour: z.number().int().min(0).max(23),
  retain: z.number().int().min(0).max(365),
});

@Controller()
export class BackupController {
  constructor(@Inject(BackupScheduleService) private readonly schedule: BackupScheduleService) {}

  @Post('backup/createBackup')
  async create(@Body(zBody(Passphrase)) input: z.infer<typeof Passphrase>) {
    try {
      return await this.schedule.runNow(input.passphrase);
    } catch (err: any) {
      if (err?.message === 'BACKUP_WEAK_PASSPHRASE') throw new BadRequestException('BACKUP_WEAK_PASSPHRASE');
      throw err;
    }
  }

  @Get('backup/getBackupSchedule')
  get() {
    return this.schedule.get();
  }

  @Put('backup/updateBackupSchedule')
  update(@Body(zBody(Schedule)) input: z.infer<typeof Schedule>) {
    return this.schedule.update(input);
  }

  @Post('backup/enableAutoBackup')
  enable(@Body(zBody(Passphrase)) input: z.infer<typeof Passphrase>) {
    return this.schedule.enableAuto(input.passphrase);
  }

  @Post('backup/disableAutoBackup')
  disable() {
    return this.schedule.disableAuto();
  }

  @Get('backup/listBackups')
  list() {
    return this.schedule.list();
  }
}
