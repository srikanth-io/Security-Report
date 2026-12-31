import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  CreateRound,
  PutNarrative,
  PutRoadmap,
  UpdateRound,
} from '@security-report/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { RoundsService } from './rounds.service';
import { ValidationService } from './validation.service';
import { IssueService } from './issue.service';

/**
 * Rounds live under their engagement for listing and creation, and under
 * /rounds/:id for everything that modifies one. That matches CLAUDE.md §9
 * and keeps the URLs short once the UI drills into a specific round.
 */
@Controller()
export class RoundsController {
  constructor(
    @Inject(RoundsService) private readonly svc: RoundsService,
    @Inject(ValidationService) private readonly validator: ValidationService,
    @Inject(IssueService) private readonly issuer: IssueService,
  ) {}

  @Get('engagements/:engagementId/listRounds')
  list(@Param('engagementId') engagementId: string) {
    return this.svc.list(engagementId);
  }

  @Post('engagements/:engagementId/createRound')
  @HttpCode(201)
  create(
    @Param('engagementId') engagementId: string,
    @Body(zBody(CreateRound)) input: CreateRound,
  ) {
    return this.svc.create(engagementId, input);
  }

  @Get('rounds/getRound/:id')
  get(@Param('id') id: string) {
    return this.svc.get(id);
  }

  @Patch('rounds/updateRound/:id')
  update(@Param('id') id: string, @Body(zBody(UpdateRound)) input: UpdateRound) {
    return this.svc.update(id, input);
  }

  @Put('rounds/:id/updateNarrative')
  putNarrative(
    @Param('id') id: string,
    @Body(zBody(PutNarrative)) input: PutNarrative,
  ) {
    return this.svc.putNarrative(id, input);
  }

  @Put('rounds/:id/updateRoadmap')
  putRoadmap(
    @Param('id') id: string,
    @Body(zBody(PutRoadmap)) input: PutRoadmap,
  ) {
    return this.svc.putRoadmap(id, input);
  }

  /**
   * Pre-issue check. Returns { blocking: [...], warnings: [...] } so the
   * "Preview and issue" screen can list every missing field without the
   * frontend reimplementing the rules.
   */
  @HttpCode(200)
  @Post('rounds/:id/validateRound')
  validate(@Param('id') id: string) {
    return this.validator.validate(id);
  }

  /**
   * Issue the round. Runs validate, refuses if there are blocking items,
   * then renders + writes + hashes + locks in that order. The response
   * is the locked Round row.
   */
  @HttpCode(200)
  @Delete('rounds/deleteRound/:id')
  remove(@Param('id') id: string) {
    return this.svc.remove(id);
  }

  @Post('rounds/:id/issueRound')
  issue(@Param('id') id: string) {
    return this.issuer.issue(id);
  }
}
