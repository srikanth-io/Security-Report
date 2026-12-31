import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  NotFoundException,
  Patch,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AVATAR_MAX_BYTES, UpdateProfile } from '@security-report/shared';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { zBody } from '../../common/zod-validation.pipe';
import { ProfileService } from './profile.service';

@Controller('profile')
export class ProfileController {
  constructor(@Inject(ProfileService) private readonly svc: ProfileService) {}

  @Get('getProfile')
  get(@Req() req: AuthenticatedRequest) {
    return this.svc.get(req.session!.userId);
  }

  @Patch('updateProfile')
  update(
    @Req() req: AuthenticatedRequest,
    @Body(zBody(UpdateProfile)) input: UpdateProfile,
  ) {
    return this.svc.update(req.session!.userId, input);
  }

  @Post('uploadAvatar')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: AVATAR_MAX_BYTES } }))
  uploadAvatar(
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.svc.uploadAvatar(req.session!.userId, file!);
  }

  @Get('getAvatar')
  @Header('Content-Security-Policy', "default-src 'none'; img-src 'self' data:;")
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Cache-Control', 'private, max-age=0, must-revalidate')
  async getAvatar(@Req() req: AuthenticatedRequest, @Res() res: Response) {
    const av = await this.svc.readAvatar(req.session!.userId);
    if (!av) throw new NotFoundException('AVATAR_NOT_FOUND');
    res.setHeader('Content-Type', av.mime);
    res.setHeader('Content-Disposition', 'inline');
    res.send(av.buffer);
  }

  @Delete('deleteAvatar')
  deleteAvatar(@Req() req: AuthenticatedRequest) {
    return this.svc.deleteAvatar(req.session!.userId);
  }
}
