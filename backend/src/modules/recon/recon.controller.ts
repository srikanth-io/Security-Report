import {
  BadRequestException,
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
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import {
  ApplyChecklist,
  CreateEnumItem,
  ENUM_KINDS,
  ImportEnum,
  SaveChecklistTemplate,
  StartEnumRun,
  UpdateEnumItem,
} from '@security-report/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { ReconService } from './recon.service';
import { ChecklistService } from './checklist.service';

function validation(issues: z.ZodIssue[]) {
  return new BadRequestException({
    message: 'VALIDATION_FAILED',
    issues: issues.map((i) => ({ path: i.path.join('.'), code: i.code, message: i.message })),
  });
}

/** Enumeration routes, nested under the engagement like the other detail resources. */
@Controller('engagements/:engagementId')
export class ReconController {
  constructor(
    @Inject(ReconService) private readonly svc: ReconService,
    @Inject(ChecklistService) private readonly checklists: ChecklistService,
  ) {}

  @Get('listEnumItems')
  listItems(@Param('engagementId') eid: string) {
    return this.svc.listItems(eid);
  }

  @Post('createEnumItem')
  createItem(@Param('engagementId') eid: string, @Body(zBody(CreateEnumItem)) input: CreateEnumItem) {
    return this.svc.createItem(eid, input);
  }

  @Patch('updateEnumItem/:id')
  updateItem(@Param('engagementId') eid: string, @Param('id') id: string, @Body(zBody(UpdateEnumItem)) input: UpdateEnumItem) {
    return this.svc.updateItem(eid, id, input);
  }

  @Delete('deleteEnumItem/:id')
  @HttpCode(204)
  async removeItem(@Param('engagementId') eid: string, @Param('id') id: string) {
    await this.svc.removeItem(eid, id);
  }

  @Delete('clearEnumItems')
  clearItems(@Param('engagementId') eid: string, @Query('kind') kind?: string) {
    const k = kind ? z.enum(ENUM_KINDS).safeParse(kind) : null;
    if (k && !k.success) throw validation(k.error.issues);
    return this.svc.clearItems(eid, k?.success ? k.data : undefined);
  }

  @Post('importEnum')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024 } }))
  importEnum(
    @Param('engagementId') eid: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() raw: Record<string, unknown>,
  ) {
    if (!file) throw new BadRequestException('RECON_IMPORT_NO_FILE');
    const meta = ImportEnum.safeParse({ format: raw.format, kind: raw.kind || undefined });
    if (!meta.success) throw validation(meta.error.issues);
    return this.svc.importFile(eid, file, meta.data);
  }

  @Get('listEnumTargets')
  targets(@Param('engagementId') eid: string) {
    return this.svc.targets(eid);
  }

  @Get('listEnumRuns')
  listRuns(@Param('engagementId') eid: string) {
    return this.svc.listRuns(eid);
  }

  @Get('getEnumRun/:id')
  getRun(@Param('engagementId') eid: string, @Param('id') id: string) {
    return this.svc.getRun(eid, id);
  }

  @Post('startEnumRun')
  startRun(@Param('engagementId') eid: string, @Body(zBody(StartEnumRun)) input: StartEnumRun) {
    return this.svc.startRun(eid, input);
  }

  @Post('cancelEnumRun/:id')
  cancelRun(@Param('engagementId') eid: string, @Param('id') id: string) {
    return this.svc.cancelRun(eid, id);
  }

  @Delete('deleteEnumRun/:id')
  @HttpCode(204)
  async removeRun(@Param('engagementId') eid: string, @Param('id') id: string) {
    await this.svc.removeRun(eid, id);
  }

  // Checklist applied to this engagement's coverage.
  @Post('previewChecklist')
  preview(@Param('engagementId') eid: string, @Body(zBody(ApplyChecklist)) input: ApplyChecklist) {
    return this.checklists.preview(eid, input);
  }

  @Post('applyChecklist')
  apply(@Param('engagementId') eid: string, @Body(zBody(ApplyChecklist)) input: ApplyChecklist) {
    return this.checklists.apply(eid, input);
  }
}

const DuplicateBody = z.object({ name: z.string().trim().min(1).max(120) });

/** Global checklist templates and the tool list. */
@Controller()
export class ChecklistController {
  constructor(
    @Inject(ChecklistService) private readonly svc: ChecklistService,
    @Inject(ReconService) private readonly recon: ReconService,
  ) {}

  @Get('recon/listTools')
  tools() {
    return this.recon.tools();
  }

  @Get('checklists/listChecklists')
  list() {
    return this.svc.list();
  }

  @Get('checklists/getChecklist/:id')
  get(@Param('id') id: string) {
    return this.svc.get(id);
  }

  @Post('checklists/createChecklist')
  create(@Body(zBody(SaveChecklistTemplate)) input: SaveChecklistTemplate) {
    return this.svc.create(input);
  }

  @Put('checklists/updateChecklist/:id')
  update(@Param('id') id: string, @Body(zBody(SaveChecklistTemplate)) input: SaveChecklistTemplate) {
    return this.svc.update(id, input);
  }

  @Post('checklists/duplicateChecklist/:id')
  duplicate(@Param('id') id: string, @Body(zBody(DuplicateBody)) input: z.infer<typeof DuplicateBody>) {
    return this.svc.duplicate(id, input.name);
  }

  @Delete('checklists/deleteChecklist/:id')
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    await this.svc.remove(id);
  }
}
