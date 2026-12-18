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
} from '@nestjs/common';
import {
  CreateIncident,
  CreatePhase,
  CreateScopeAsset,
  CreateScopeNote,
  CreateTestAccount,
  CreateTestCase,
  CreateTool,
  UpdateIncident,
  UpdatePhase,
  UpdateScopeAsset,
  UpdateScopeNote,
  UpdateTestAccount,
  UpdateTestCase,
  UpdateTool,
} from '@vapt/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { EngagementDetailService } from './engagement-detail.service';

/**
 * All seven nested sub-resources share one controller so the routing
 * discipline — parent engagement always in the path, sub-row always
 * validated against the parent — lives in one place. The URL shape is
 * /engagements/:engagementId/<resource>[/:id].
 */
@Controller('engagements/:engagementId')
export class EngagementDetailController {
  constructor(
    @Inject(EngagementDetailService) private readonly svc: EngagementDetailService,
  ) {}

  // ---------------------------------------------------------- assets

  @Get('assets')
  listAssets(@Param('engagementId') eid: string) {
    return this.svc.listAssets(eid);
  }

  @Post('assets')
  @HttpCode(201)
  createAsset(
    @Param('engagementId') eid: string,
    @Body(zBody(CreateScopeAsset)) input: CreateScopeAsset,
  ) {
    return this.svc.createAsset(eid, input);
  }

  @Patch('assets/:id')
  updateAsset(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdateScopeAsset)) input: UpdateScopeAsset,
  ) {
    return this.svc.updateAsset(eid, id, input);
  }

  @Delete('assets/:id')
  @HttpCode(204)
  async removeAsset(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removeAsset(eid, id);
  }

  // ------------------------------------------------------ scope notes

  @Get('scope-notes')
  listScopeNotes(@Param('engagementId') eid: string) {
    return this.svc.listScopeNotes(eid);
  }

  @Post('scope-notes')
  @HttpCode(201)
  createScopeNote(
    @Param('engagementId') eid: string,
    @Body(zBody(CreateScopeNote)) input: CreateScopeNote,
  ) {
    return this.svc.createScopeNote(eid, input);
  }

  @Patch('scope-notes/:id')
  updateScopeNote(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdateScopeNote)) input: UpdateScopeNote,
  ) {
    return this.svc.updateScopeNote(eid, id, input);
  }

  @Delete('scope-notes/:id')
  @HttpCode(204)
  async removeScopeNote(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removeScopeNote(eid, id);
  }

  // ------------------------------------------------------------ tools

  @Get('tools')
  listTools(@Param('engagementId') eid: string) {
    return this.svc.listTools(eid);
  }

  @Post('tools')
  @HttpCode(201)
  createTool(
    @Param('engagementId') eid: string,
    @Body(zBody(CreateTool)) input: CreateTool,
  ) {
    return this.svc.createTool(eid, input);
  }

  @Patch('tools/:id')
  updateTool(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdateTool)) input: UpdateTool,
  ) {
    return this.svc.updateTool(eid, id, input);
  }

  @Delete('tools/:id')
  @HttpCode(204)
  async removeTool(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removeTool(eid, id);
  }

  // ----------------------------------------------------------- phases

  @Get('phases')
  listPhases(@Param('engagementId') eid: string) {
    return this.svc.listPhases(eid);
  }

  @Post('phases')
  @HttpCode(201)
  createPhase(
    @Param('engagementId') eid: string,
    @Body(zBody(CreatePhase)) input: CreatePhase,
  ) {
    return this.svc.createPhase(eid, input);
  }

  @Patch('phases/:id')
  updatePhase(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdatePhase)) input: UpdatePhase,
  ) {
    return this.svc.updatePhase(eid, id, input);
  }

  @Delete('phases/:id')
  @HttpCode(204)
  async removePhase(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removePhase(eid, id);
  }

  // ------------------------------------------------------- test-cases

  @Get('test-cases')
  listTestCases(@Param('engagementId') eid: string) {
    return this.svc.listTestCases(eid);
  }

  @Post('test-cases')
  @HttpCode(201)
  createTestCase(
    @Param('engagementId') eid: string,
    @Body(zBody(CreateTestCase)) input: CreateTestCase,
  ) {
    return this.svc.createTestCase(eid, input);
  }

  @Patch('test-cases/:id')
  updateTestCase(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdateTestCase)) input: UpdateTestCase,
  ) {
    return this.svc.updateTestCase(eid, id, input);
  }

  @Delete('test-cases/:id')
  @HttpCode(204)
  async removeTestCase(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removeTestCase(eid, id);
  }

  // ---------------------------------------------------- test-accounts

  @Get('test-accounts')
  listTestAccounts(@Param('engagementId') eid: string) {
    return this.svc.listTestAccounts(eid);
  }

  @Post('test-accounts')
  @HttpCode(201)
  createTestAccount(
    @Param('engagementId') eid: string,
    @Body(zBody(CreateTestAccount)) input: CreateTestAccount,
  ) {
    return this.svc.createTestAccount(eid, input);
  }

  @Patch('test-accounts/:id')
  updateTestAccount(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdateTestAccount)) input: UpdateTestAccount,
  ) {
    return this.svc.updateTestAccount(eid, id, input);
  }

  @Delete('test-accounts/:id')
  @HttpCode(204)
  async removeTestAccount(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removeTestAccount(eid, id);
  }

  // --------------------------------------------------------- incidents

  @Get('incidents')
  listIncidents(@Param('engagementId') eid: string) {
    return this.svc.listIncidents(eid);
  }

  @Post('incidents')
  @HttpCode(201)
  createIncident(
    @Param('engagementId') eid: string,
    @Body(zBody(CreateIncident)) input: CreateIncident,
  ) {
    return this.svc.createIncident(eid, input);
  }

  @Patch('incidents/:id')
  updateIncident(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdateIncident)) input: UpdateIncident,
  ) {
    return this.svc.updateIncident(eid, id, input);
  }

  @Delete('incidents/:id')
  @HttpCode(204)
  async removeIncident(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removeIncident(eid, id);
  }
}
