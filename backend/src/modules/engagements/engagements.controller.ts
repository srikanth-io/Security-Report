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
import { CreateEngagement, UpdateEngagement } from '@security-report/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { EngagementsService } from './engagements.service';

@Controller('engagements')
export class EngagementsController {
  constructor(@Inject(EngagementsService) private readonly svc: EngagementsService) {}

  @Get('listEngagements')
  list() {
    return this.svc.list();
  }

  @Get('getEngagement/:id')
  get(@Param('id') id: string) {
    return this.svc.get(id);
  }

  @Post('createEngagement')
  @HttpCode(201)
  create(@Body(zBody(CreateEngagement)) input: CreateEngagement) {
    return this.svc.create(input);
  }

  @Patch('updateEngagement/:id')
  update(
    @Param('id') id: string,
    @Body(zBody(UpdateEngagement)) input: UpdateEngagement,
  ) {
    return this.svc.update(id, input);
  }

  @Delete('deleteEngagement/:id')
  remove(@Param('id') id: string) {
    return this.svc.remove(id);
  }
}
