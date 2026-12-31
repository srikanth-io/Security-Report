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
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CLIENT_LOGO_MAX_BYTES, CreateClient, UpdateClient } from '@security-report/shared';
import type { Response } from 'express';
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

  // The company logo: shown in the app and on the client's report covers.
  @Post('uploadClientLogo/:id')
  // One byte over the limit still arrives, so the service can name the error.
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: CLIENT_LOGO_MAX_BYTES + 1 } }))
  uploadLogo(@Param('id') id: string, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.svc.uploadLogo(id, file);
  }

  @Get('getClientLogo/:id')
  @Header('Content-Security-Policy', "default-src 'none'; img-src 'self' data:;")
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'private, max-age=0, must-revalidate')
  async getLogo(@Param('id') id: string, @Res() res: Response) {
    const logo = await this.svc.readLogo(id);
    if (!logo) throw new NotFoundException('LOGO_NOT_FOUND');
    res.setHeader('Content-Type', logo.mime);
    res.setHeader('Content-Disposition', 'inline');
    res.send(logo.buffer);
  }

  @Delete('deleteClientLogo/:id')
  @HttpCode(200)
  deleteLogo(@Param('id') id: string) {
    return this.svc.deleteLogo(id);
  }
}
