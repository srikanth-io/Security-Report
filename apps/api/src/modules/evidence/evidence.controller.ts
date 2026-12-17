import type { Response } from 'express';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UpdateEvidence, UploadEvidence, EVIDENCE_MAX_BYTES } from '@vapt/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { EvidenceService } from './evidence.service';

@Controller()
export class EvidenceController {
  constructor(@Inject(EvidenceService) private readonly svc: EvidenceService) {}

  /**
   * Multipart upload. Multer limits the buffer before it reaches the
   * handler; the service runs its own MIME + size checks so a direct
   * service call stays safe. The non-file fields are validated via
   * UploadEvidence Zod.
   */
  @Post('snapshots/:snapshotId/evidence')
  @HttpCode(201)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: EVIDENCE_MAX_BYTES },
    }),
  )
  async upload(
    @Param('snapshotId') snapshotId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() rawBody: Record<string, unknown>,
  ) {
    if (!file) throw new BadRequestException('EVIDENCE_NO_FILE');
    // Multer streams multipart text fields as strings; parse with Zod so the
    // phase enum is still enforced.
    const meta = UploadEvidence.parse({
      caption: rawBody.caption,
      phase: rawBody.phase,
      capturedAt: rawBody.capturedAt,
    });
    return this.svc.upload(snapshotId, file, meta);
  }

  @Patch('evidence/:id')
  update(
    @Param('id') id: string,
    @Body(zBody(UpdateEvidence)) input: UpdateEvidence,
  ) {
    return this.svc.patch(id, input);
  }

  @Delete('evidence/:id')
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    await this.svc.remove(id);
  }

  /**
   * Stream the stored evidence file. Session-guarded by the global
   * SessionGuard — no token, no bytes.
   */
  @Get('evidence/:id/file')
  async file(@Param('id') id: string, @Res() res: Response) {
    const { stream, size, mime, sha256 } = await this.svc.openFile(id);
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', size);
    res.setHeader('X-SHA256', sha256);
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    stream.pipe(res);
  }
}
