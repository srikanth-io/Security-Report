import {
  BadRequestException,
  Body,
  Controller,
  Inject,
  Post,
} from '@nestjs/common';
import { z } from 'zod';
import { zBody } from '../../common/zod-validation.pipe';
import { BackupService } from './backup.service';

const CreateBackup = z.object({
  passphrase: z.string().min(12, 'BACKUP_WEAK_PASSPHRASE').max(1024),
});

@Controller()
export class BackupController {
  constructor(@Inject(BackupService) private readonly svc: BackupService) {}

  @Post('backup/createBackup')
  async create(@Body(zBody(CreateBackup)) input: z.infer<typeof CreateBackup>) {
    try {
      return await this.svc.create(input.passphrase);
    } catch (err: any) {
      if (err?.message === 'BACKUP_WEAK_PASSPHRASE') {
        throw new BadRequestException('BACKUP_WEAK_PASSPHRASE');
      }
      throw err;
    }
  }
}
