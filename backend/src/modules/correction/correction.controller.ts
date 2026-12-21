import { Body, Controller, Get, Inject, Param, Put } from '@nestjs/common';
import { z } from 'zod';
import { zBody } from '../../common/zod-validation.pipe';
import { CorrectionService } from './correction.service';

const Note = z.object({ note: z.string().max(400) });

@Controller('rounds/:roundId')
export class CorrectionController {
  constructor(@Inject(CorrectionService) private readonly svc: CorrectionService) {}

  /** Derived change list for a correction round (null for other kinds). */
  @Get('getCorrectionChanges')
  changes(@Param('roundId') roundId: string) {
    return this.svc.changes(roundId);
  }

  @Put('setChangeNote/:findingId')
  setNote(@Param('roundId') roundId: string, @Param('findingId') findingId: string, @Body(zBody(Note)) input: z.infer<typeof Note>) {
    return this.svc.setNote(roundId, findingId, input.note);
  }
}
