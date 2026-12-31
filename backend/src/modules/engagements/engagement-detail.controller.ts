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
} from '@security-report/shared';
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

  @Get('listAssets')
  listAssets(@Param('engagementId') eid: string) {
    return this.svc.listAssets(eid);
  }

  @Post('createAsset')
  @HttpCode(201)
  createAsset(
    @Param('engagementId') eid: string,
    @Body(zBody(CreateScopeAsset)) input: CreateScopeAsset,
  ) {
    return this.svc.createAsset(eid, input);
  }

  @Patch('updateAsset/:id')
  updateAsset(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdateScopeAsset)) input: UpdateScopeAsset,
  ) {
    return this.svc.updateAsset(eid, id, input);
  }

  @Delete('deleteAsset/:id')
  @HttpCode(204)
  async removeAsset(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removeAsset(eid, id);
  }

  // ------------------------------------------------------ scope notes

  @Get('listScopeNotes')
  listScopeNotes(@Param('engagementId') eid: string) {
    return this.svc.listScopeNotes(eid);
  }

  @Post('createScopeNote')
  @HttpCode(201)
  createScopeNote(
    @Param('engagementId') eid: string,
    @Body(zBody(CreateScopeNote)) input: CreateScopeNote,
  ) {
    return this.svc.createScopeNote(eid, input);
  }

  @Patch('updateScopeNote/:id')
  updateScopeNote(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdateScopeNote)) input: UpdateScopeNote,
  ) {
    return this.svc.updateScopeNote(eid, id, input);
  }

  @Delete('deleteScopeNote/:id')
  @HttpCode(204)
  async removeScopeNote(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removeScopeNote(eid, id);
  }

  // ------------------------------------------------------------ tools

  @Get('listTools')
  listTools(@Param('engagementId') eid: string) {
    return this.svc.listTools(eid);
  }

  @Post('createTool')
  @HttpCode(201)
  createTool(
    @Param('engagementId') eid: string,
    @Body(zBody(CreateTool)) input: CreateTool,
  ) {
    return this.svc.createTool(eid, input);
  }

  @Patch('updateTool/:id')
  updateTool(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdateTool)) input: UpdateTool,
  ) {
    return this.svc.updateTool(eid, id, input);
  }

  @Delete('deleteTool/:id')
  @HttpCode(204)
  async removeTool(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removeTool(eid, id);
  }

  // ----------------------------------------------------------- phases

  @Get('listPhases')
  listPhases(@Param('engagementId') eid: string) {
    return this.svc.listPhases(eid);
  }

  @Post('createPhase')
  @HttpCode(201)
  createPhase(
    @Param('engagementId') eid: string,
    @Body(zBody(CreatePhase)) input: CreatePhase,
  ) {
    return this.svc.createPhase(eid, input);
  }

  @Patch('updatePhase/:id')
  updatePhase(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdatePhase)) input: UpdatePhase,
  ) {
    return this.svc.updatePhase(eid, id, input);
  }

  @Delete('deletePhase/:id')
  @HttpCode(204)
  async removePhase(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removePhase(eid, id);
  }

  // ------------------------------------------------------- test-cases

  @Get('listTestCases')
  listTestCases(@Param('engagementId') eid: string) {
    return this.svc.listTestCases(eid);
  }

  @Post('createTestCase')
  @HttpCode(201)
  createTestCase(
    @Param('engagementId') eid: string,
    @Body(zBody(CreateTestCase)) input: CreateTestCase,
  ) {
    return this.svc.createTestCase(eid, input);
  }

  @Patch('updateTestCase/:id')
  updateTestCase(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdateTestCase)) input: UpdateTestCase,
  ) {
    return this.svc.updateTestCase(eid, id, input);
  }

  @Delete('deleteTestCase/:id')
  @HttpCode(204)
  async removeTestCase(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removeTestCase(eid, id);
  }

  // ---------------------------------------------------- test-accounts

  @Get('listTestAccounts')
  listTestAccounts(@Param('engagementId') eid: string) {
    return this.svc.listTestAccounts(eid);
  }

  @Post('createTestAccount')
  @HttpCode(201)
  createTestAccount(
    @Param('engagementId') eid: string,
    @Body(zBody(CreateTestAccount)) input: CreateTestAccount,
  ) {
    return this.svc.createTestAccount(eid, input);
  }

  @Patch('updateTestAccount/:id')
  updateTestAccount(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdateTestAccount)) input: UpdateTestAccount,
  ) {
    return this.svc.updateTestAccount(eid, id, input);
  }

  @Delete('deleteTestAccount/:id')
  @HttpCode(204)
  async removeTestAccount(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removeTestAccount(eid, id);
  }

  // --------------------------------------------------------- incidents

  @Get('listIncidents')
  listIncidents(@Param('engagementId') eid: string) {
    return this.svc.listIncidents(eid);
  }

  @Post('createIncident')
  @HttpCode(201)
  createIncident(
    @Param('engagementId') eid: string,
    @Body(zBody(CreateIncident)) input: CreateIncident,
  ) {
    return this.svc.createIncident(eid, input);
  }

  @Patch('updateIncident/:id')
  updateIncident(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
    @Body(zBody(UpdateIncident)) input: UpdateIncident,
  ) {
    return this.svc.updateIncident(eid, id, input);
  }

  @Delete('deleteIncident/:id')
  @HttpCode(204)
  async removeIncident(
    @Param('engagementId') eid: string,
    @Param('id') id: string,
  ) {
    await this.svc.removeIncident(eid, id);
  }
}
