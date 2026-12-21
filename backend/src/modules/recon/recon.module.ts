import { Module } from '@nestjs/common';
import { ChecklistController, ReconController } from './recon.controller';
import { ReconService } from './recon.service';
import { ChecklistService } from './checklist.service';

/** Enumeration (record, import, run tools against scope) and the checklist builder. */
@Module({
  controllers: [ReconController, ChecklistController],
  providers: [ReconService, ChecklistService],
})
export class ReconModule {}
