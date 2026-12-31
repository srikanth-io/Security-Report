import { Body, Controller, Get, Inject, Param, Post } from '@nestjs/common';
import { ImportFindings, ImportTestCases } from '@security-report/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { TransferService } from './transfer.service';

@Controller()
export class TransferController {
  constructor(@Inject(TransferService) private readonly svc: TransferService) {}

  @Get('engagements/:engagementId/exportFindings')
  exportFindings(@Param('engagementId') eid: string) {
    return this.svc.exportFindings(eid);
  }

  @Post('rounds/:roundId/importFindings')
  importFindings(@Param('roundId') roundId: string, @Body(zBody(ImportFindings)) input: ImportFindings) {
    return this.svc.importFindings(roundId, input);
  }

  @Post('engagements/:engagementId/importTestCases')
  importTestCases(@Param('engagementId') eid: string, @Body(zBody(ImportTestCases)) input: ImportTestCases) {
    return this.svc.importTestCases(eid, input);
  }
}
