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
import { CreateClient, UpdateClient } from '@vapt/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { ClientsService } from './clients.service';

@Controller('clients')
export class ClientsController {
  constructor(@Inject(ClientsService) private readonly svc: ClientsService) {}

  @Get('listClients')
  list() {
    return this.svc.list();
  }

  @Get('getClient/:id')
  get(@Param('id') id: string) {
    return this.svc.get(id);
  }

  @Post('createClient')
  @HttpCode(201)
  create(@Body(zBody(CreateClient)) input: CreateClient) {
    return this.svc.create(input);
  }

  @Patch('updateClient/:id')
  update(@Param('id') id: string, @Body(zBody(UpdateClient)) input: UpdateClient) {
    return this.svc.update(id, input);
  }

  @Delete('deleteClient/:id')
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    await this.svc.remove(id);
  }
}
