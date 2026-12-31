import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  CreateGlossaryTerm,
  CreateReference,
  UpdateGlossaryTerm,
  UpdateReference,
} from '@security-report/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { ReferenceDataService } from './reference-data.service';

@Controller()
export class ReferenceDataController {
  constructor(
    @Inject(ReferenceDataService) private readonly svc: ReferenceDataService,
  ) {}

  @Get('glossary/listGlossary')
  listGlossary() { return this.svc.listGlossary(); }

  @Post('glossary/createGlossaryTerm')
  createGlossary(@Body(zBody(CreateGlossaryTerm)) input: CreateGlossaryTerm) {
    return this.svc.createGlossary(input);
  }

  @Patch('glossary/updateGlossaryTerm/:id')
  updateGlossary(
    @Param('id') id: string,
    @Body(zBody(UpdateGlossaryTerm)) input: UpdateGlossaryTerm,
  ) { return this.svc.updateGlossary(id, input); }

  @Delete('glossary/deleteGlossaryTerm/:id')
  removeGlossary(@Param('id') id: string) { return this.svc.removeGlossary(id); }

  @Get('references/listReferences')
  listReferences() { return this.svc.listReferences(); }

  @Post('references/createReference')
  createReference(@Body(zBody(CreateReference)) input: CreateReference) {
    return this.svc.createReference(input);
  }

  @Patch('references/updateReference/:id')
  updateReference(
    @Param('id') id: string,
    @Body(zBody(UpdateReference)) input: UpdateReference,
  ) { return this.svc.updateReference(id, input); }

  @Delete('references/deleteReference/:id')
  removeReference(@Param('id') id: string) { return this.svc.removeReference(id); }
}
