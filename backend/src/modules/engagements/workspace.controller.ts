import type { Response } from 'express';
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
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  CreateAuthorization,
  CreateEngagementContact,
  CreateIntakeItem,
  DOCUMENT_MAX_BYTES,
  SetEngagementStage,
  UpdateAuthorization,
  UpdateEngagementContact,
  UpdateIntakeItem,
  UploadDocument,
} from '@security-report/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { WorkspaceService } from './workspace.service';

@Controller('engagements/:engagementId')
export class WorkspaceController {
  constructor(@Inject(WorkspaceService) private readonly svc: WorkspaceService) {}

  @Patch('setStage')
  setStage(@Param('engagementId') eid: string, @Body(zBody(SetEngagementStage)) input: SetEngagementStage) {
    return this.svc.setStage(eid, input.stage);
  }

  // -------------------------------------------------------------- intake

  @Get('listIntakeItems')
  listIntake(@Param('engagementId') eid: string) {
    return this.svc.listIntake(eid);
  }

  @Post('createIntakeItem')
  createIntake(@Param('engagementId') eid: string, @Body(zBody(CreateIntakeItem)) input: CreateIntakeItem) {
    return this.svc.createIntake(eid, input);
  }

  @Post('addStandardIntake')
  addStandardIntake(@Param('engagementId') eid: string) {
    return this.svc.addStandardIntake(eid);
  }

  @Patch('updateIntakeItem/:id')
  updateIntake(@Param('engagementId') eid: string, @Param('id') id: string, @Body(zBody(UpdateIntakeItem)) input: UpdateIntakeItem) {
    return this.svc.updateIntake(eid, id, input);
  }

  @Delete('deleteIntakeItem/:id')
  @HttpCode(204)
  async removeIntake(@Param('engagementId') eid: string, @Param('id') id: string) {
    await this.svc.removeIntake(eid, id);
  }

  // ------------------------------------------------------ authorizations

  @Get('listAuthorizations')
  listAuthorizations(@Param('engagementId') eid: string) {
    return this.svc.listAuthorizations(eid);
  }

  @Post('createAuthorization')
  createAuthorization(@Param('engagementId') eid: string, @Body(zBody(CreateAuthorization)) input: CreateAuthorization) {
    return this.svc.createAuthorization(eid, input);
  }

  @Patch('updateAuthorization/:id')
  updateAuthorization(@Param('engagementId') eid: string, @Param('id') id: string, @Body(zBody(UpdateAuthorization)) input: UpdateAuthorization) {
    return this.svc.updateAuthorization(eid, id, input);
  }

  @Delete('deleteAuthorization/:id')
  @HttpCode(204)
  async removeAuthorization(@Param('engagementId') eid: string, @Param('id') id: string) {
    await this.svc.removeAuthorization(eid, id);
  }

  // ------------------------------------------------------------ contacts

  @Get('listContacts')
  listContacts(@Param('engagementId') eid: string) {
    return this.svc.listContacts(eid);
  }

  @Post('createContact')
  createContact(@Param('engagementId') eid: string, @Body(zBody(CreateEngagementContact)) input: CreateEngagementContact) {
    return this.svc.createContact(eid, input);
  }

  @Patch('updateContact/:id')
  updateContact(@Param('engagementId') eid: string, @Param('id') id: string, @Body(zBody(UpdateEngagementContact)) input: UpdateEngagementContact) {
    return this.svc.updateContact(eid, id, input);
  }

  @Delete('deleteContact/:id')
  @HttpCode(204)
  async removeContact(@Param('engagementId') eid: string, @Param('id') id: string) {
    await this.svc.removeContact(eid, id);
  }

  // ----------------------------------------------------------- documents

  @Get('listDocuments')
  listDocuments(@Param('engagementId') eid: string) {
    return this.svc.listDocuments(eid);
  }

  @Post('uploadDocument')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: DOCUMENT_MAX_BYTES } }))
  uploadDocument(@Param('engagementId') eid: string, @UploadedFile() file: Express.Multer.File | undefined, @Body() body: Record<string, unknown>) {
    const meta = UploadDocument.safeParse({ kind: body?.kind });
    if (!meta.success) throw new BadRequestException('VALIDATION_FAILED');
    return this.svc.uploadDocument(eid, file, meta.data.kind);
  }

  /** Always a download: a received file is never opened inside the app. */
  @Get('getDocumentFile/:id')
  async documentFile(@Param('engagementId') eid: string, @Param('id') id: string, @Res() res: Response) {
    const { name, mime, buffer } = await this.svc.openDocument(eid, id);
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`);
    res.end(buffer);
  }

  @Delete('deleteDocument/:id')
  @HttpCode(204)
  async removeDocument(@Param('engagementId') eid: string, @Param('id') id: string) {
    await this.svc.removeDocument(eid, id);
  }
}
