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
} from '@vapt/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { LibraryService } from './library.service';

@Controller()
export class LibraryController {
  constructor(@Inject(LibraryService) private readonly svc: LibraryService) {}

  @Get('library/findings')
  list() { return this.svc.list(); }

  @Get('library/findings/:id')
  get(@Param('id') id: string) { return this.svc.get(id); }

  @Post('library/findings')
  create(@Body(zBody(CreateLibraryFinding)) input: CreateLibraryFinding) {
    return this.svc.create(input);
  }

  @Patch('library/findings/:id')
  update(
    @Param('id') id: string,
    @Body(zBody(UpdateLibraryFinding)) input: UpdateLibraryFinding,
  ) { return this.svc.update(id, input); }

  @Delete('library/findings/:id')
  remove(@Param('id') id: string) { return this.svc.remove(id); }

  @Post('engagements/:engagementId/findings/from-library/:libraryId')
  instantiate(
    @Param('engagementId') engagementId: string,
    @Param('libraryId') libraryId: string,
  ) { return this.svc.instantiate(engagementId, libraryId); }
}
