import { Module } from '@nestjs/common';
import { CorrectionController } from './correction.controller';
import { CorrectionService } from './correction.service';

/** Correction-round change notes: derived diff + the tester's per-finding note. */
@Module({ controllers: [CorrectionController], providers: [CorrectionService], exports: [CorrectionService] })
export class CorrectionModule {}
