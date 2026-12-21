import { Module } from '@nestjs/common';
import { TransferController } from './transfer.controller';
import { TransferService } from './transfer.service';

/** Finding bundle export/import and coverage (test case) import. */
@Module({ controllers: [TransferController], providers: [TransferService] })
export class TransferModule {}
