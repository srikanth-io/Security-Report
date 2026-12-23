import { BadRequestException, Body, Controller, Get, Inject, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { zBody } from '../../common/zod-validation.pipe';
import { Access } from '../auth/access';
import { BackupScheduleService } from './backup-schedule.service';
import { folderPickerSupported, pickFolder } from './folder-picker';

const Passphrase = z.object({
  passphrase: z.string().min(12, 'BACKUP_WEAK_PASSPHRASE').max(1024),
});
const CreateBackup = Passphrase.extend({
  // Absolute folder to write the archive to; omitted = the last one used.
  directory: z.string().max(500).optional(),
});
const PickFolder = z.object({ start: z.string().max(500).optional() });
const Schedule = z.object({
  frequency: z.enum(['off', 'daily', 'weekly']),
  hour: z.number().int().min(0).max(23),
  retain: z.number().int().min(0).max(365),
});

// An archive holds every company's data.
@Controller()
@Access('hostOwner')
export class BackupController {
  constructor(@Inject(BackupScheduleService) private readonly schedule: BackupScheduleService) {}

  @Post('backup/createBackup')
  async create(@Body(zBody(CreateBackup)) input: z.infer<typeof CreateBackup>) {
    try {
      return await this.schedule.runNow(input.passphrase, input.directory);
    } catch (err: any) {
      if (err?.message === 'BACKUP_WEAK_PASSPHRASE') throw new BadRequestException('BACKUP_WEAK_PASSPHRASE');
      throw err;
    }
  }

  /** Opens the native folder dialog on this machine; { path: null } when cancelled. */
  @Post('backup/pickBackupFolder')
  async pick(@Body(zBody(PickFolder)) input: z.infer<typeof PickFolder>) {
    if (!folderPickerSupported) throw new BadRequestException('BACKUP_PICKER_UNSUPPORTED');
    try {
      return { path: await pickFolder(input.start) };
    } catch {
      throw new BadRequestException('BACKUP_PICKER_FAILED');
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
