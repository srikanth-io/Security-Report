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
  CreateLibraryFinding,
  UpdateLibraryFinding,
} from '@security-report/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { LibraryService } from './library.service';

@Controller()
export class LibraryController {
  constructor(@Inject(LibraryService) private readonly svc: LibraryService) {}

  @Get('library/listLibraryFindings')
  list() { return this.svc.list(); }

  @Get('library/getLibraryFinding/:id')
  get(@Param('id') id: string) { return this.svc.get(id); }

  @Post('library/createLibraryFinding')
  create(@Body(zBody(CreateLibraryFinding)) input: CreateLibraryFinding) {
    return this.svc.create(input);
  }

  @Patch('library/updateLibraryFinding/:id')
  update(
    @Param('id') id: string,
    @Body(zBody(UpdateLibraryFinding)) input: UpdateLibraryFinding,
  ) { return this.svc.update(id, input); }

  @Delete('library/deleteLibraryFinding/:id')
  remove(@Param('id') id: string) { return this.svc.remove(id); }

  @Post('engagements/:engagementId/createFindingFromLibrary/:libraryId')
  instantiate(
    @Param('engagementId') engagementId: string,
    @Param('libraryId') libraryId: string,
  ) { return this.svc.instantiate(engagementId, libraryId); }
}
