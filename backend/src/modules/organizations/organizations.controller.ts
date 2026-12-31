import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CLIENT_LOGO_MAX_BYTES } from '@security-report/shared';
import type { Response } from 'express';
import { z } from 'zod';
import { zBody } from '../../common/zod-validation.pipe';
import { Access } from '../auth/access';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { ISSUER_IDS } from '../report/issuers';
import { OrganizationsService } from './organizations.service';

const Name = z.string().trim().min(1).max(120);
const Role = z.object({ role: z.enum(['owner', 'member']) });
const InviteBody = Role.extend({ email: z.string().email().max(254).optional() });
const Rename = z.object({ name: Name });
const SetIssuer = z.object({ issuer: z.enum(ISSUER_IDS) });

/**
 * Your own company: its name and report logo, its people and their
 * invitations. Inviting outside companies was removed (user decision
 * 2026-12-28): this is one organisation's internal tool.
 */
@Controller('organization')
export class OrganizationsController {
  constructor(@Inject(OrganizationsService) private readonly svc: OrganizationsService) {}

  @Get('listMembers')
  @Access('owner')
  people(@Req() req: AuthenticatedRequest) {
    return this.svc.people(req.session!.organizationId);
  }

  @Patch('updateOrganization')
  @Access('owner')
  rename(@Req() req: AuthenticatedRequest, @Body(zBody(Rename)) input: z.infer<typeof Rename>) {
    return this.svc.rename(req.session!.organizationId, input.name);
  }

  @Post('inviteMember')
  @Access('owner')
  invite(@Req() req: AuthenticatedRequest, @Body(zBody(InviteBody)) input: z.infer<typeof InviteBody>) {
    return this.svc.invite({ organizationId: req.session!.organizationId, role: input.role, email: input.email });
  }

  @Delete('cancelInvite/:id')
  @Access('owner')
  @HttpCode(200)
  cancelInvite(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.svc.cancelInvite(req.session!.organizationId, id);
  }

  @Post('approveRequest/:id')
  @Access('owner')
  @HttpCode(200)
  approveRequest(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body(zBody(Role)) input: z.infer<typeof Role>) {
    return this.svc.approveRequest(req.session!.organizationId, id, input.role);
  }

  @Delete('declineRequest/:id')
  @Access('owner')
  @HttpCode(200)
  declineRequest(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.svc.declineRequest(req.session!.organizationId, id);
  }

  @Patch('updateMember/:id')
  @Access('owner')
  setRole(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body(zBody(Role)) input: z.infer<typeof Role>) {
    return this.svc.setRole(req.session!.organizationId, id, input.role);
  }

  @Delete('removeMember/:id')
  @Access('owner')
  @HttpCode(200)
  remove(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.svc.removeMember(req.session!.organizationId, id);
  }

  // ------------------------------------------------- report logo (issuer)
  @Get('getOrganization')
  organization(@Req() req: AuthenticatedRequest) {
    return this.svc.organization(req.session!.organizationId);
  }

  @Patch('setReportIssuer')
  @Access('owner')
  setIssuer(@Req() req: AuthenticatedRequest, @Body(zBody(SetIssuer)) input: z.infer<typeof SetIssuer>) {
    return this.svc.setIssuer(req.session!.organizationId, input.issuer);
  }

  @Post('restoreOrganizationLogo')
  @Access('owner')
  @HttpCode(200)
  restoreLogo(@Req() req: AuthenticatedRequest) {
    return this.svc.restoreLogo(req.session!.organizationId);
  }

  @Post('uploadOrganizationLogo')
  @Access('owner')
  // One byte over the limit still arrives, so the service can name the error.
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: CLIENT_LOGO_MAX_BYTES + 1 } }))
  uploadLogo(@Req() req: AuthenticatedRequest, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.svc.uploadLogo(req.session!.organizationId, file);
  }

  @Get('getOrganizationLogo')
  @Header('Content-Security-Policy', "default-src 'none'; img-src 'self' data:;")
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'private, max-age=0, must-revalidate')
  async getLogo(@Req() req: AuthenticatedRequest, @Res() res: Response) {
    const logo = await this.svc.readLogo(req.session!.organizationId);
    if (!logo) throw new NotFoundException('LOGO_NOT_FOUND');
    res.setHeader('Content-Type', logo.mime);
    res.setHeader('Content-Disposition', 'inline');
    res.send(logo.buffer);
  }

  @Delete('deleteOrganizationLogo')
  @Access('owner')
  @HttpCode(200)
  deleteLogo(@Req() req: AuthenticatedRequest) {
    return this.svc.deleteLogo(req.session!.organizationId);
  }
}
