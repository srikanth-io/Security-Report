import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  Param,
  Query,
} from '@nestjs/common';
import { CompareService } from './compare.service';

@Controller()
export class CompareController {
  constructor(@Inject(CompareService) private readonly svc: CompareService) {}

  @Get('engagements/:engagementId/getFindingsMatrix')
  matrix(@Param('engagementId') engagementId: string) {
    return this.svc.matrix(engagementId);
  }

  @Get('engagements/:engagementId/compareRounds')
  compare(
    @Param('engagementId') engagementId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    if (!from || !to) {
      throw new BadRequestException({
        message: 'VALIDATION_FAILED',
        issues: [
          { path: 'from', code: 'required', message: 'from is required' },
          { path: 'to', code: 'required', message: 'to is required' },
        ].filter((i) => (i.path === 'from' ? !from : !to)),
      });
    }
    return this.svc.compare(engagementId, from, to);
  }
}
