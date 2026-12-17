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
  UpdateFinding,
} from '@vapt/shared';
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

  @Get('engagements/:engagementId/findings')
  list(@Param('engagementId') engagementId: string) {
    return this.findings.list(engagementId);
  }

  @Post('engagements/:engagementId/findings')
  @HttpCode(201)
  create(
    @Param('engagementId') engagementId: string,
    @Body(zBody(CreateFinding)) input: CreateFinding,
  ) {
    return this.findings.create(engagementId, input);
  }

  @Get('findings/:id')
  get(@Param('id') id: string) {
    return this.findings.get(id);
  }

  @Patch('findings/:id')
  update(
    @Param('id') id: string,
    @Body(zBody(UpdateFinding)) input: UpdateFinding,
  ) {
    return this.findings.update(id, input);
  }

  @Get('findings/:id/history')
  history(@Param('id') id: string) {
    return this.findings.history(id);
  }

  @Delete('findings/:id')
  remove(@Param('id') id: string) {
    return this.findings.remove(id);
  }

  // Snapshots — per-round state

  @Get('rounds/:roundId/snapshots')
  listSnapshots(@Param('roundId') roundId: string) {
    return this.snapshots.listForRound(roundId);
  }

  @Get('rounds/:roundId/findings/:findingId')
  getSnapshot(
    @Param('roundId') roundId: string,
    @Param('findingId') findingId: string,
  ) {
    return this.snapshots.getOne(roundId, findingId);
  }

  @Put('rounds/:roundId/findings/:findingId')
  putSnapshot(
    @Param('roundId') roundId: string,
    @Param('findingId') findingId: string,
    @Body(zBody(PutFindingSnapshot)) input: PutFindingSnapshot,
  ) {
    return this.snapshots.putOne(roundId, findingId, input);
  }
}
