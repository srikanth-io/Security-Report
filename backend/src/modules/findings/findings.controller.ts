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
  CreateFinding,
  PutFindingSnapshot,
  SetRelatedFindings,
  UpdateFinding,
} from '@security-report/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { FindingsService } from './findings.service';
import { SnapshotsService } from './snapshots.service';

@Controller()
export class FindingsController {
  constructor(
    @Inject(FindingsService) private readonly findings: FindingsService,
    @Inject(SnapshotsService) private readonly snapshots: SnapshotsService,
  ) {}

  // Findings — identity-level

  @Get('engagements/:engagementId/listFindings')
  list(@Param('engagementId') engagementId: string) {
    return this.findings.list(engagementId);
  }

  @Post('engagements/:engagementId/createFinding')
  @HttpCode(201)
  create(
    @Param('engagementId') engagementId: string,
    @Body(zBody(CreateFinding)) input: CreateFinding,
  ) {
    return this.findings.create(engagementId, input);
  }

  @Get('findings/getFinding/:id')
  get(@Param('id') id: string) {
    return this.findings.get(id);
  }

  @Patch('findings/updateFinding/:id')
  update(
    @Param('id') id: string,
    @Body(zBody(UpdateFinding)) input: UpdateFinding,
  ) {
    return this.findings.update(id, input);
  }

  @Put('findings/setRelatedFindings/:id')
  setRelated(
    @Param('id') id: string,
    @Body(zBody(SetRelatedFindings)) input: SetRelatedFindings,
  ) {
    return this.findings.setRelated(id, input.findingIds);
  }

  @Get('findings/getFindingHistory/:id')
  history(@Param('id') id: string) {
    return this.findings.history(id);
  }

  @Delete('findings/deleteFinding/:id')
  remove(@Param('id') id: string) {
    return this.findings.remove(id);
  }

  // Snapshots — per-round state

  @Get('rounds/:roundId/listSnapshots')
  listSnapshots(@Param('roundId') roundId: string) {
    return this.snapshots.listForRound(roundId);
  }

  @Get('rounds/:roundId/getRoundFinding/:findingId')
  getSnapshot(
    @Param('roundId') roundId: string,
    @Param('findingId') findingId: string,
  ) {
    return this.snapshots.getOne(roundId, findingId);
  }

  @Put('rounds/:roundId/updateRoundFinding/:findingId')
  putSnapshot(
    @Param('roundId') roundId: string,
    @Param('findingId') findingId: string,
    @Body(zBody(PutFindingSnapshot)) input: PutFindingSnapshot,
  ) {
    return this.snapshots.putOne(roundId, findingId, input);
  }
}
