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
import { CreateEngagement, UpdateEngagement } from '@vapt/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { EngagementsService } from './engagements.service';

@Controller('engagements')
export class EngagementsController {
  constructor(@Inject(EngagementsService) private readonly svc: EngagementsService) {}

  @Get()
  list() {
    return this.svc.list();
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.svc.get(id);
  }

  @Post()
  @HttpCode(201)
  create(@Body(zBody(CreateEngagement)) input: CreateEngagement) {
    return this.svc.create(input);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body(zBody(UpdateEngagement)) input: UpdateEngagement,
  ) {
    return this.svc.update(id, input);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.svc.remove(id);
  }
}
