import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Patch, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import { zBody } from '../../common/zod-validation.pipe';
import { Access } from '../auth/access';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { OrganizationsService } from './organizations.service';

const Name = z.string().trim().min(1).max(120);
const Role = z.object({ role: z.enum(['owner', 'member']) });
const Rename = z.object({ name: Name });
const NewCompany = z.object({ companyName: Name });

@Controller('organization')
export class OrganizationsController {
  constructor(@Inject(OrganizationsService) private readonly svc: OrganizationsService) {}

  // ------------------------------------------------------- own company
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
  invite(@Req() req: AuthenticatedRequest, @Body(zBody(Role)) input: z.infer<typeof Role>) {
    return this.svc.invite({ organizationId: req.session!.organizationId, role: input.role });
  }

  @Delete('cancelInvite/:id')
  @Access('owner')
  @HttpCode(200)
  cancelInvite(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.svc.cancelInvite(req.session!.organizationId, id);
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

  // ---------------------------------------- every company on this instance
  @Get('listCompanies')
  @Access('hostOwner')
  companies() {
    return this.svc.companies();
  }

  @Post('inviteCompany')
  @Access('hostOwner')
  inviteCompany(@Body(zBody(NewCompany)) input: z.infer<typeof NewCompany>) {
    return this.svc.invite({ companyName: input.companyName });
  }

  @Delete('cancelCompanyInvite/:id')
  @Access('hostOwner')
  @HttpCode(200)
  cancelCompanyInvite(@Param('id') id: string) {
    return this.svc.cancelInvite(null, id);
  }
}
